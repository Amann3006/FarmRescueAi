from datetime import date
from decimal import Decimal
import json
import logging
from typing import Any

from django.conf import settings
from django.utils import timezone

from apps.ai_engine.models import StockAnalysis
from apps.ai_engine.services.market_provider import (
    fetch_weather_context,
    get_market_reference,
)
from apps.buyers.models import BuyerProfile, BuyerRequirement
from apps.stock.models import StockListing

logger = logging.getLogger(__name__)

HIGH_PERISHABLE_KEYWORDS = {
    "tomato",
    "spinach",
    "leafy",
    "coriander",
    "banana",
    "strawberry",
    "grapes",
    "okra",
    "bhindi",
    "cucumber",
    "chili",
    "chilli",
}
MEDIUM_PERISHABLE_KEYWORDS = {
    "mango",
    "capsicum",
    "cauliflower",
    "cabbage",
    "pomegranate",
    "papaya",
    "brinjal",
}

ACTION_LABELS = {
    StockAnalysis.RecommendedAction.DIRECT_BUYER_MATCH: "Direct Buyer Matching (High Fit Buyers Available)",
    StockAnalysis.RecommendedAction.URGENT_AUCTION: "Launch Urgent Rescue Auction (4–12h Window)",
    StockAnalysis.RecommendedAction.SCHEDULED_AUCTION: "Schedule Competitive Bulk Auction",
    StockAnalysis.RecommendedAction.FOOD_PROCESSOR_MATCH: "Match with Food Processing Companies",
    StockAnalysis.RecommendedAction.STORAGE_HOLD: "Hold in Verified Storage Facility & Monitor Mandi",
}


def _score_to_level(score: int) -> str:
    if score >= 80:
        return StockAnalysis.UrgencyLevel.CRITICAL
    if score >= 60:
        return StockAnalysis.UrgencyLevel.HIGH
    if score >= 38:
        return StockAnalysis.UrgencyLevel.MODERATE
    return StockAnalysis.UrgencyLevel.LOW


def _gather_buyer_demand_context(
    *,
    crop_name: str,
    quantity_kg: Decimal,
    district: str,
    state: str,
    minimum_price_per_kg: Decimal | None = None,
) -> dict[str, Any]:
    """Inspect real BuyerProfile and BuyerRequirement records for marketplace demand."""
    crop_lower = (crop_name or "").strip().lower()
    district_lower = (district or "").strip().lower()
    state_lower = (state or "").strip().lower()

    buyers = (
        BuyerProfile.objects.select_related("user")
        .prefetch_related("requirements")
        .filter(user__is_active=True, user__is_suspended=False)
    )

    relevant_buyers = 0
    local_buyers = 0
    processor_buyers = 0
    active_requirement_matches = 0
    capacity_fit_buyers = 0
    price_fit_requirements = 0
    total_matching_capacity_kg = Decimal("0.00")

    for buyer in buyers:
        reqs = [
            r
            for r in buyer.requirements.all()
            if r.is_active
            and (
                crop_lower in r.crop_name.lower()
                or r.crop_name.lower() in crop_lower
            )
        ]
        pref_match = any(
            crop_lower in str(c).lower() or str(c).lower() in crop_lower
            for c in (buyer.preferred_crops or [])
        )
        if not reqs and not pref_match:
            continue

        relevant_buyers += 1
        if buyer.district.lower() == district_lower or buyer.state.lower() == state_lower:
            local_buyers += 1
        if buyer.buyer_type == BuyerProfile.BuyerType.FOOD_PROCESSOR:
            processor_buyers += 1

        if reqs:
            active_requirement_matches += len(reqs)
            for req in reqs:
                total_matching_capacity_kg += Decimal(req.max_quantity_kg)
                if req.min_quantity_kg <= quantity_kg <= req.max_quantity_kg:
                    capacity_fit_buyers += 1
                if (
                    minimum_price_per_kg is not None
                    and req.max_price_per_kg is not None
                    and minimum_price_per_kg <= req.max_price_per_kg
                ):
                    price_fit_requirements += 1
        elif buyer.min_order_kg <= quantity_kg <= buyer.max_order_kg:
            capacity_fit_buyers += 1
            total_matching_capacity_kg += Decimal(buyer.max_order_kg)

    return {
        "relevant_buyers_count": relevant_buyers,
        "local_buyers_count": local_buyers,
        "food_processor_count": processor_buyers,
        "active_requirement_matches": active_requirement_matches,
        "capacity_fit_buyers": capacity_fit_buyers,
        "price_fit_requirements": price_fit_requirements,
        "total_matching_capacity_kg": float(total_matching_capacity_kg),
    }


def _select_recommended_action(
    *,
    urgency_level: str,
    unsold_risk_score: int,
    quality_grade: str,
    demand_ctx: dict[str, Any],
    has_verified_storage: bool,
    asking_vs_mandi_pct: float | None,
) -> tuple[str, str]:
    processors = demand_ctx.get("food_processor_count", 0)
    relevant = demand_ctx.get("relevant_buyers_count", 0)
    active_reqs = demand_ctx.get("active_requirement_matches", 0)
    price_fits = demand_ctx.get("price_fit_requirements", 0)

    if quality_grade == "processing" and processors > 0:
        code = StockAnalysis.RecommendedAction.FOOD_PROCESSOR_MATCH
    elif (
        has_verified_storage
        and urgency_level in (StockAnalysis.UrgencyLevel.LOW, StockAnalysis.UrgencyLevel.MODERATE)
        and (unsold_risk_score >= 58 or (asking_vs_mandi_pct is not None and asking_vs_mandi_pct > 20))
    ):
        code = StockAnalysis.RecommendedAction.STORAGE_HOLD
    elif urgency_level in (StockAnalysis.UrgencyLevel.CRITICAL, StockAnalysis.UrgencyLevel.HIGH):
        if processors > 0 and relevant <= 2:
            code = StockAnalysis.RecommendedAction.FOOD_PROCESSOR_MATCH
        else:
            code = StockAnalysis.RecommendedAction.URGENT_AUCTION
    elif unsold_risk_score >= 62:
        code = StockAnalysis.RecommendedAction.URGENT_AUCTION
    elif (active_reqs > 0 and price_fits > 0) or (relevant > 0 and unsold_risk_score < 42):
        code = StockAnalysis.RecommendedAction.DIRECT_BUYER_MATCH
    else:
        code = StockAnalysis.RecommendedAction.SCHEDULED_AUCTION

    return code, ACTION_LABELS[code]


def _compute_rule_based_assessment(
    crop_name: str,
    harvest_date: date,
    storage_conditions: str,
    quality_grade: str,
    quantity_kg: Decimal,
    temperature_c: Decimal | None,
    humidity_pct: Decimal | None,
    market_ref: dict[str, Any],
    weather_ctx: dict[str, Any],
    demand_ctx: dict[str, Any],
    perishability_tier: str | None = None,
    expected_price_per_kg: Decimal | None = None,
    has_verified_storage: bool = False,
) -> dict[str, Any]:
    today = timezone.localdate()
    days_since_harvest = max(0, (today - harvest_date).days)
    crop_lower = crop_name.lower()
    storage_lower = (storage_conditions or "").lower()

    is_cold_stored = "cold" in storage_lower or "chiller" in storage_lower or "refrigerat" in storage_lower
    is_open = "open" in storage_lower or "field" in storage_lower or "sun" in storage_lower

    if perishability_tier == "high" or any(k in crop_lower for k in HIGH_PERISHABLE_KEYWORDS):
        base_score = 45
        perish_label = "high-perishability produce"
    elif perishability_tier == "medium" or any(k in crop_lower for k in MEDIUM_PERISHABLE_KEYWORDS):
        base_score = 30
        perish_label = "moderately perishable produce"
    else:
        base_score = 18
        perish_label = "semi-durable produce"

    score = base_score + (days_since_harvest * 11)
    if is_cold_stored:
        score -= 22
    elif is_open:
        score += 18

    effective_temp = temperature_c
    effective_humidity = humidity_pct
    if effective_temp is None and weather_ctx.get("available"):
        val = weather_ctx.get("temp_c")
        if val is not None:
            effective_temp = Decimal(str(val))
    if effective_humidity is None and weather_ctx.get("available"):
        val = weather_ctx.get("humidity_pct")
        if val is not None:
            effective_humidity = Decimal(str(val))

    if effective_temp is not None and effective_temp >= Decimal("32"):
        score += 12
    if effective_humidity is not None and effective_humidity >= Decimal("85"):
        score += 8

    score = max(10, min(98, int(score)))
    urgency_level = _score_to_level(score)

    if urgency_level == StockAnalysis.UrgencyLevel.CRITICAL:
        priority = "Immediate Rescue Auction (Target 4-12 hour buyer dispatch)"
    elif urgency_level == StockAnalysis.UrgencyLevel.HIGH:
        priority = "High-Priority Auction (Recommended dispatch within 24 hours)"
    elif urgency_level == StockAnalysis.UrgencyLevel.MODERATE:
        priority = "Active Marketplace & Competitive 24-48h Auction"
    else:
        priority = "Standard Auction Window (Focus on best price realization)"

    modal_raw = market_ref.get("modal_price_per_kg")
    min_raw = market_ref.get("min_price_per_kg")
    max_raw = market_ref.get("max_price_per_kg")
    asking_vs_mandi_pct: float | None = None

    if modal_raw is not None:
        modal_price = Decimal(str(modal_raw))
        min_price = Decimal(str(min_raw if min_raw is not None else modal_raw))
        max_price = Decimal(str(max_raw if max_raw is not None else modal_raw))

        if expected_price_per_kg is not None and modal_price > 0:
            asking_vs_mandi_pct = float(
                (((Decimal(expected_price_per_kg) - modal_price) / modal_price) * Decimal("100")).quantize(
                    Decimal("0.1")
                )
            )

        grade_mult = Decimal("1.00")
        if quality_grade == "grade_a":
            grade_mult = Decimal("1.08")
        elif quality_grade == "processing":
            grade_mult = Decimal("0.78")

        urgency_discount = Decimal("1.00")
        if urgency_level == StockAnalysis.UrgencyLevel.CRITICAL:
            urgency_discount = Decimal("0.85")
        elif urgency_level == StockAnalysis.UrgencyLevel.HIGH:
            urgency_discount = Decimal("0.92")

        sug_min = (min_price * grade_mult * urgency_discount).quantize(Decimal("0.01"))
        sug_max = (max_price * grade_mult * urgency_discount).quantize(Decimal("0.01"))
        if sug_min > sug_max:
            sug_min, sug_max = sug_max, sug_min
        price_sentence = (
            f"Reference modal price is ₹{modal_price}/kg ({market_ref['source_name']}). "
            f"Applying quality and urgency adjustments yields a suggested listing range of ₹{sug_min}–₹{sug_max}/kg."
        )
    else:
        sug_min = Decimal("0.00")
        sug_max = Decimal("0.00")
        price_sentence = (
            f"Live mandi reference price was unavailable ({market_ref.get('error') or 'no matching AGMARKNET record'}); "
            "no synthetic price range was generated."
        )

    # Heuristic Unsold-Crop Risk Score (explicitly NOT a trained ML model)
    unsold_score = int(round(score * 0.45))

    if asking_vs_mandi_pct is not None:
        if asking_vs_mandi_pct > 25:
            unsold_score += 22
        elif asking_vs_mandi_pct > 10:
            unsold_score += 12
        elif asking_vs_mandi_pct <= 0:
            unsold_score -= 6
    else:
        unsold_score += 8

    relevant_buyers = demand_ctx["relevant_buyers_count"]
    active_reqs = demand_ctx["active_requirement_matches"]
    capacity_fit = demand_ctx["capacity_fit_buyers"]
    local_buyers = demand_ctx["local_buyers_count"]

    if relevant_buyers == 0:
        unsold_score += 26
    elif relevant_buyers == 1 and active_reqs == 0:
        unsold_score += 14
    elif relevant_buyers >= 3:
        unsold_score -= 8

    if active_reqs > 0 and capacity_fit > 0:
        unsold_score -= 10
    elif Decimal(quantity_kg) >= Decimal("5000") and capacity_fit == 0:
        unsold_score += 8

    if local_buyers > 0:
        unsold_score -= 5
    if weather_ctx.get("available") and (
        (weather_ctx.get("temp_c") or 0) >= 34 or (weather_ctx.get("humidity_pct") or 0) >= 85
    ):
        unsold_score += 6
    if quality_grade == "processing" and demand_ctx["food_processor_count"] == 0:
        unsold_score += 8

    unsold_score = max(8, min(96, int(unsold_score)))
    unsold_level = _score_to_level(unsold_score)

    rec_action, rec_action_label = _select_recommended_action(
        urgency_level=urgency_level,
        unsold_risk_score=unsold_score,
        quality_grade=quality_grade,
        demand_ctx=demand_ctx,
        has_verified_storage=has_verified_storage,
        asking_vs_mandi_pct=asking_vs_mandi_pct,
    )

    if urgency_level in (StockAnalysis.UrgencyLevel.CRITICAL, StockAnalysis.UrgencyLevel.HIGH) or quality_grade == "processing":
        buyer_cats = [
            "Food Processing Company",
            "Wholesale Trader",
            "FPO / Bulk Purchaser",
        ]
    else:
        buyer_cats = [
            "Retailer / Supermarket",
            "Agricultural Exporter",
            "Wholesale Trader",
            "Hotel / Restaurant / HoReCa",
        ]

    temp_note = (
        f" Temperature: {effective_temp}°C."
        if effective_temp is not None
        else " Storage temperature was not measured directly."
    )
    demand_note = (
        f" Marketplace demand check found {relevant_buyers} relevant buyer(s) "
        f"({active_reqs} active crop requirement(s), {local_buyers} in same district/state)."
    )
    price_gap_note = (
        f" Asking price is {asking_vs_mandi_pct:+.1f}% vs. mandi modal."
        if asking_vs_mandi_pct is not None
        else ""
    )

    spoilage_risk_summary = (
        f"Estimated {urgency_level.upper()} spoilage urgency and {unsold_level.upper()} heuristic unsold-crop risk "
        f"({unsold_score}/100) for {perish_label} harvested {days_since_harvest} day(s) ago under '{storage_conditions}'."
        f"{temp_note}{demand_note}{price_gap_note}"
    )
    explanation = (
        f"[Heuristic Risk & Rescue Engine] Evaluated {quantity_kg} kg of {crop_name} ({quality_grade}). "
        f"{price_sentence} Recommended strategy: {rec_action_label}."
    )
    confidence_note = (
        "Generated by FarmRescue's deterministic Rule-Based Fallback heuristic combining perishability, harvest age, "
        "AGMARKNET price comparison, and live marketplace buyer demand. This is NOT a trained ML prediction; "
        "exact shelf-life hours cannot be measured without physical inspection and cold-chain sensors."
    )

    enriched_demand_ctx = {
        **demand_ctx,
        "mandi_modal_price_per_kg": str(modal_raw) if modal_raw is not None else None,
        "asking_vs_mandi_pct": asking_vs_mandi_pct,
        "has_verified_storage": has_verified_storage,
        "weather_available": bool(weather_ctx.get("available")),
    }

    return {
        "urgency_level": urgency_level,
        "urgency_score": score,
        "unsold_risk_score": unsold_score,
        "unsold_risk_level": unsold_level,
        "recommended_action": rec_action,
        "recommended_action_label": rec_action_label,
        "spoilage_risk_summary": spoilage_risk_summary,
        "recommended_selling_priority": priority,
        "suggested_price_min": sug_min,
        "suggested_price_max": sug_max,
        "suggested_buyer_categories": buyer_cats,
        "explanation": explanation,
        "confidence_note": confidence_note,
        "analysis_source": StockAnalysis.AnalysisSource.RULE_BASED_FALLBACK,
        "is_ai_generated": False,
        "market_demand_context": enriched_demand_ctx,
    }


def _try_gemini_assessment(
    payload: dict[str, Any],
    market_ref: dict[str, Any],
    weather_ctx: dict[str, Any],
    demand_ctx: dict[str, Any],
    heuristic_baseline: dict[str, Any],
) -> dict[str, Any] | None:
    api_key = getattr(settings, "GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        model_name = getattr(settings, "GEMINI_MODEL", "gemini-2.5-flash")

        prompt = (
            "You are an agricultural post-harvest triage assistant for Indian farmers.\n"
            "Analyze the stock batch, mandi reference, and real buyer demand below and return ONLY valid JSON with keys:\n"
            "urgency_level ('low'|'moderate'|'high'|'critical'), urgency_score (integer 10-98),\n"
            "unsold_risk_score (integer 8-96), unsold_risk_level ('low'|'moderate'|'high'|'critical'),\n"
            "spoilage_risk_summary (string), recommended_selling_priority (string),\n"
            "suggested_price_min (number in INR/kg), suggested_price_max (number in INR/kg),\n"
            "suggested_buyer_categories (array of strings), explanation (string), confidence_note (string).\n\n"
            "STRICT RULES:\n"
            "- Never claim exact remaining shelf-life hours from incomplete data.\n"
            "- Never claim this is a trained ML prediction; label risk estimates clearly.\n"
            "- Reference the provided mandi benchmark and real buyer demand honestly.\n\n"
            f"Stock Input: {json.dumps(payload, default=str)}\n"
            f"Mandi Reference: {json.dumps(market_ref, default=str)}\n"
            f"Marketplace Buyer Demand: {json.dumps(demand_ctx, default=str)}\n"
            f"Weather Context: {json.dumps(weather_ctx, default=str)}\n"
        )

        response = client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.2,
            ),
        )
        parsed = json.loads(response.text)
        urgency = str(parsed.get("urgency_level", heuristic_baseline["urgency_level"])).lower()
        if urgency not in {"low", "moderate", "high", "critical"}:
            urgency = heuristic_baseline["urgency_level"]
        unsold_score = max(8, min(96, int(parsed.get("unsold_risk_score", heuristic_baseline["unsold_risk_score"]))))
        unsold_level = str(parsed.get("unsold_risk_level", _score_to_level(unsold_score))).lower()
        if unsold_level not in {"low", "moderate", "high", "critical"}:
            unsold_level = _score_to_level(unsold_score)

        s_min_raw = parsed.get("suggested_price_min")
        s_max_raw = parsed.get("suggested_price_max")
        fallback_min = market_ref.get("min_price_per_kg") or 0
        fallback_max = market_ref.get("max_price_per_kg") or 0
        s_min = Decimal(str(s_min_raw if s_min_raw is not None else fallback_min)).quantize(Decimal("0.01"))
        s_max = Decimal(str(s_max_raw if s_max_raw is not None else fallback_max)).quantize(Decimal("0.01"))
        if s_min > s_max:
            s_min, s_max = s_max, s_min
        return {
            "urgency_level": urgency,
            "urgency_score": max(10, min(98, int(parsed.get("urgency_score", heuristic_baseline["urgency_score"])))),
            "unsold_risk_score": unsold_score,
            "unsold_risk_level": unsold_level,
            "recommended_action": heuristic_baseline["recommended_action"],
            "recommended_action_label": heuristic_baseline["recommended_action_label"],
            "spoilage_risk_summary": str(parsed.get("spoilage_risk_summary", "")),
            "recommended_selling_priority": str(
                parsed.get("recommended_selling_priority", heuristic_baseline["recommended_selling_priority"])
            ),
            "suggested_price_min": s_min,
            "suggested_price_max": s_max,
            "suggested_buyer_categories": list(
                parsed.get("suggested_buyer_categories") or ["Wholesale Trader"]
            ),
            "explanation": str(parsed.get("explanation", "")),
            "confidence_note": str(
                parsed.get(
                    "confidence_note",
                    "AI-assisted heuristic operational estimate; not a trained ML prediction.",
                )
            ),
            "analysis_source": StockAnalysis.AnalysisSource.GEMINI_AI,
            "is_ai_generated": True,
            "market_demand_context": heuristic_baseline["market_demand_context"],
        }
    except Exception as exc:
        logger.warning("Gemini API call failed; falling back to heuristic engine: %s", exc)
        return None


def analyze_stock_payload(
    *,
    crop_name: str,
    harvest_date: date,
    storage_conditions: str,
    quality_grade: str,
    quantity_kg: Decimal,
    district: str,
    state: str,
    temperature_c: Decimal | None = None,
    humidity_pct: Decimal | None = None,
    perishability_tier: str | None = None,
    expected_price_per_kg: Decimal | None = None,
    minimum_price_per_kg: Decimal | None = None,
    has_verified_storage: bool = False,
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    market_ref = get_market_reference(crop_name=crop_name, district=district, state=state)
    weather_ctx = fetch_weather_context(district=district, state=state)
    demand_ctx = _gather_buyer_demand_context(
        crop_name=crop_name,
        quantity_kg=Decimal(quantity_kg),
        district=district,
        state=state,
        minimum_price_per_kg=minimum_price_per_kg,
    )

    heuristic_result = _compute_rule_based_assessment(
        crop_name=crop_name,
        harvest_date=harvest_date,
        storage_conditions=storage_conditions,
        quality_grade=quality_grade,
        quantity_kg=Decimal(quantity_kg),
        temperature_c=temperature_c,
        humidity_pct=humidity_pct,
        market_ref=market_ref,
        weather_ctx=weather_ctx,
        demand_ctx=demand_ctx,
        perishability_tier=perishability_tier,
        expected_price_per_kg=expected_price_per_kg,
        has_verified_storage=has_verified_storage,
    )

    input_summary = {
        "crop_name": crop_name,
        "harvest_date": harvest_date.isoformat(),
        "storage_conditions": storage_conditions,
        "quality_grade": quality_grade,
        "quantity_kg": float(quantity_kg),
        "district": district,
        "state": state,
        "expected_price_per_kg": float(expected_price_per_kg)
        if expected_price_per_kg is not None
        else None,
        "temperature_c": float(temperature_c) if temperature_c is not None else None,
        "humidity_pct": float(humidity_pct) if humidity_pct is not None else None,
    }

    gemini_result = _try_gemini_assessment(
        input_summary, market_ref, weather_ctx, demand_ctx, heuristic_result
    )
    return (gemini_result or heuristic_result), market_ref, weather_ctx


def analyze_and_save_stock(listing: StockListing) -> StockAnalysis:
    tier = listing.category.perishability_tier if listing.category else None
    has_verified_storage = bool(
        listing.farm
        and listing.farm.storage_facility in ("cold_storage", "ventilated_godown")
    ) or ("cold" in (listing.storage_conditions or "").lower())

    result, _, weather_ctx = analyze_stock_payload(
        crop_name=listing.crop_name,
        harvest_date=listing.harvest_date,
        storage_conditions=listing.storage_conditions,
        quality_grade=listing.quality_grade,
        quantity_kg=listing.quantity_in_kg,
        district=listing.district,
        state=listing.state,
        temperature_c=listing.storage_temperature_c,
        humidity_pct=listing.storage_humidity_pct,
        perishability_tier=tier,
        expected_price_per_kg=listing.expected_price_per_kg,
        minimum_price_per_kg=listing.minimum_acceptable_price,
        has_verified_storage=has_verified_storage,
    )
    return StockAnalysis.objects.create(
        stock_listing=listing,
        urgency_level=result["urgency_level"],
        urgency_score=result["urgency_score"],
        unsold_risk_score=result["unsold_risk_score"],
        unsold_risk_level=result["unsold_risk_level"],
        recommended_action=result["recommended_action"],
        recommended_action_label=result["recommended_action_label"],
        spoilage_risk_summary=result["spoilage_risk_summary"],
        recommended_selling_priority=result["recommended_selling_priority"],
        suggested_price_min=result["suggested_price_min"],
        suggested_price_max=result["suggested_price_max"],
        suggested_buyer_categories=result["suggested_buyer_categories"],
        explanation=result["explanation"],
        confidence_note=result["confidence_note"],
        analysis_source=result["analysis_source"],
        is_ai_generated=result["is_ai_generated"],
        weather_context=weather_ctx,
        market_demand_context=result.get("market_demand_context", {}),
    )
