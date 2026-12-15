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
    perishability_tier: str | None = None,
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
    if effective_temp is None and weather_ctx.get("available"):
        val = weather_ctx.get("temp_c")
        if val is not None:
            effective_temp = Decimal(str(val))

    if effective_temp is not None and effective_temp >= Decimal("32"):
        score += 12
    if humidity_pct is not None and humidity_pct >= Decimal("85"):
        score += 8

    score = max(10, min(98, int(score)))

    if score >= 80:
        urgency_level = StockAnalysis.UrgencyLevel.CRITICAL
        priority = "Immediate Rescue Auction (Target 4-12 hour buyer dispatch)"
    elif score >= 60:
        urgency_level = StockAnalysis.UrgencyLevel.HIGH
        priority = "High-Priority Auction (Recommended dispatch within 24 hours)"
    elif score >= 38:
        urgency_level = StockAnalysis.UrgencyLevel.MODERATE
        priority = "Active Marketplace & Competitive 24-48h Auction"
    else:
        urgency_level = StockAnalysis.UrgencyLevel.LOW
        priority = "Standard Auction Window (Focus on best price realization)"

    modal_raw = market_ref.get("modal_price_per_kg")
    min_raw = market_ref.get("min_price_per_kg")
    max_raw = market_ref.get("max_price_per_kg")

    if modal_raw is not None:
        modal_price = Decimal(str(modal_raw))
        min_price = Decimal(str(min_raw if min_raw is not None else modal_raw))
        max_price = Decimal(str(max_raw if max_raw is not None else modal_raw))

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
        f" Reported temperature: {effective_temp}°C."
        if effective_temp is not None
        else " Storage temperature was not measured directly."
    )
    spoilage_risk_summary = (
        f"Estimated {urgency_level.upper()} spoilage-risk tier based on {perish_label} "
        f"harvested {days_since_harvest} day(s) ago under '{storage_conditions}'.{temp_note} "
        "This is an operational priority estimate, not a laboratory shelf-life measurement."
    )
    explanation = (
        f"[Rule-Based Fallback] Evaluated {quantity_kg} kg of {crop_name} ({quality_grade}). "
        f"{price_sentence}"
    )
    confidence_note = (
        "Generated by FarmRescue's deterministic Rule-Based Fallback (Gemini AI credentials not active or bypassed). "
        "Exact remaining shelf-life hours cannot be determined without physical inspection and continuous cold-chain telemetry."
    )

    return {
        "urgency_level": urgency_level,
        "urgency_score": score,
        "spoilage_risk_summary": spoilage_risk_summary,
        "recommended_selling_priority": priority,
        "suggested_price_min": sug_min,
        "suggested_price_max": sug_max,
        "suggested_buyer_categories": buyer_cats,
        "explanation": explanation,
        "confidence_note": confidence_note,
        "analysis_source": StockAnalysis.AnalysisSource.RULE_BASED_FALLBACK,
        "is_ai_generated": False,
    }


def _try_gemini_assessment(
    payload: dict[str, Any], market_ref: dict[str, Any], weather_ctx: dict[str, Any]
) -> dict[str, Any] | None:
    api_key = getattr(settings, "GEMINI_API_KEY", "")
    if not api_key:
        return None
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        model_name = getattr(settings, "GEMINI_MODEL", "gemini-2.5-flash")

        prompt = (
            "You are an agricultural post-harvest triage assistant for Indian farmers.\n"
            "Analyze the stock batch below and return ONLY valid JSON with keys:\n"
            "urgency_level ('low'|'moderate'|'high'|'critical'), urgency_score (integer 10-98),\n"
            "spoilage_risk_summary (string), recommended_selling_priority (string),\n"
            "suggested_price_min (number in INR/kg), suggested_price_max (number in INR/kg),\n"
            "suggested_buyer_categories (array of strings), explanation (string), confidence_note (string).\n\n"
            "STRICT RULES:\n"
            "- Never claim exact remaining shelf-life hours from incomplete data.\n"
            "- Clearly distinguish estimates from verified facts and state uncertainty.\n"
            "- Reference the provided mandi benchmark honestly (note if sample data).\n\n"
            f"Stock Input: {json.dumps(payload, default=str)}\n"
            f"Mandi Reference: {json.dumps(market_ref, default=str)}\n"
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
        urgency = str(parsed.get("urgency_level", "moderate")).lower()
        if urgency not in {"low", "moderate", "high", "critical"}:
            urgency = "moderate"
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
            "urgency_score": max(10, min(98, int(parsed.get("urgency_score", 55)))),
            "spoilage_risk_summary": str(parsed.get("spoilage_risk_summary", "")),
            "recommended_selling_priority": str(
                parsed.get("recommended_selling_priority", "List for bulk auction")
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
                    "AI-generated operational estimate; verify physical produce quality at dispatch.",
                )
            ),
            "analysis_source": StockAnalysis.AnalysisSource.GEMINI_AI,
            "is_ai_generated": True,
        }
    except Exception as exc:
        logger.warning("Gemini API call failed; falling back to rule-based engine: %s", exc)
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
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    market_ref = get_market_reference(crop_name=crop_name, district=district, state=state)
    weather_ctx = fetch_weather_context(district=district, state=state)

    input_summary = {
        "crop_name": crop_name,
        "harvest_date": harvest_date.isoformat(),
        "storage_conditions": storage_conditions,
        "quality_grade": quality_grade,
        "quantity_kg": float(quantity_kg),
        "district": district,
        "state": state,
        "temperature_c": float(temperature_c) if temperature_c is not None else None,
        "humidity_pct": float(humidity_pct) if humidity_pct is not None else None,
    }

    result = _try_gemini_assessment(input_summary, market_ref, weather_ctx)
    if result is None:
        result = _compute_rule_based_assessment(
            crop_name=crop_name,
            harvest_date=harvest_date,
            storage_conditions=storage_conditions,
            quality_grade=quality_grade,
            quantity_kg=quantity_kg,
            temperature_c=temperature_c,
            humidity_pct=humidity_pct,
            market_ref=market_ref,
            weather_ctx=weather_ctx,
            perishability_tier=perishability_tier,
        )
    return result, market_ref, weather_ctx


def analyze_and_save_stock(listing: StockListing) -> StockAnalysis:
    tier = listing.category.perishability_tier if listing.category else None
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
    )
    return StockAnalysis.objects.create(
        stock_listing=listing,
        urgency_level=result["urgency_level"],
        urgency_score=result["urgency_score"],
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
    )
