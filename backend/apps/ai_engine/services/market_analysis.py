from decimal import Decimal
import json
import logging
from statistics import median
from typing import Any

from django.conf import settings
from django.utils import timezone

from apps.ai_engine.services.market_provider import (
    fetch_mandi_prices,
    fetch_market_trends,
    get_market_reference,
)

logger = logging.getLogger(__name__)


def _try_gemini_market_narrative(analysis_context: dict[str, Any]) -> list[str] | None:
    """Optional Gemini AI narrative insights strictly grounded in verified government data."""
    api_key = getattr(settings, "GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        model_name = getattr(settings, "GEMINI_MODEL", "gemini-2.5-flash")
        prompt = (
            "You are an agricultural market advisor for Indian farmers.\n"
            "Given ONLY the verified market data and computed benchmarks below, return ONLY a JSON object "
            'with key "insights" containing 3 concise, practical bullet strings (max 28 words each).\n'
            "RULES:\n"
            "- Never invent mandi names, dates, or prices not present in the JSON.\n"
            "- Never claim mandi price data alone predicts whether a crop will remain unsold.\n"
            "- Note clearly if data is sample/cached or if historical trends are unavailable.\n\n"
            f"Context: {json.dumps(analysis_context, default=str)}"
        )
        resp = client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.2,
            ),
        )
        parsed = json.loads(resp.text)
        insights = parsed.get("insights")
        if isinstance(insights, list) and all(isinstance(x, str) and x.strip() for x in insights):
            return [x.strip() for x in insights[:4]]
    except Exception as exc:
        logger.warning("Gemini market insight call failed; using deterministic insights: %s", exc)
    return None


def analyze_market_prices(
    *,
    crop_name: str,
    state: str = "",
    district: str = "",
    market: str = "",
    quality_grade: str = "grade_b",
    quantity_kg: Decimal = Decimal("500"),
    expected_price_per_kg: Decimal | None = None,
    include_trends: bool = True,
) -> dict[str, Any]:
    """
    Combine government AGMARKNET daily & historical records with transparent algorithmic
    price guidance and market-level risk signals.
    Clearly separates verified government market prices from AI/algorithmic estimates.
    """
    crop_clean = " ".join((crop_name or "").split()).strip()
    state_clean = " ".join((state or "").split()).strip()
    district_clean = " ".join((district or "").split()).strip()
    market_clean = " ".join((market or "").split()).strip()

    primary_ref = get_market_reference(
        crop_name=crop_clean, district=district_clean, state=state_clean
    )

    # Gather nearby mandis: try district -> state -> all-India to assemble rich comparison
    nearby_records: list[dict[str, Any]] = []
    seen_keys: set[tuple[str, str, str, str]] = set()

    def _add_records(rows: list[dict[str, Any]], proximity: str) -> None:
        for r in rows:
            key = (
                r.get("mandi_name", ""),
                r.get("district", ""),
                r.get("variety", ""),
                r.get("arrival_date", ""),
            )
            if key not in seen_keys:
                seen_keys.add(key)
                nearby_records.append({**r, "proximity_tier": proximity})

    upstream_failed = primary_ref.get("data_status") in (
        "api_unavailable",
        "rate_limited",
        "auth_error",
    )

    if primary_ref.get("nearby_mandis"):
        _add_records(primary_ref["nearby_mandis"], "matched")

    if not upstream_failed and state_clean and len(nearby_records) < 8:
        state_res = fetch_mandi_prices(
            crop=crop_clean,
            state=state_clean,
            market=market_clean,
            limit=12,
            allow_sample_fallback=primary_ref.get("is_sample_data", False),
        )
        _add_records(state_res.get("results") or [], "same_state")

    if not upstream_failed and len(nearby_records) < 6:
        national_res = fetch_mandi_prices(
            crop=crop_clean,
            limit=12,
            allow_sample_fallback=primary_ref.get("is_sample_data", False),
        )
        _add_records(national_res.get("results") or [], "other_regions")

    nearby_mandis = nearby_records[:12]

    trend_data = (
        fetch_market_trends(
            crop=crop_clean,
            state=state_clean,
            district=district_clean,
            market=market_clean,
            days=30,
        )
        if (include_trends and not upstream_failed)
        else {
            "crop_name": crop_clean,
            "has_historical_data": False,
            "data_status": primary_ref.get("data_status", "skipped") if upstream_failed else "skipped",
            "is_sample_data": False,
            "source_name": "AGMARKNET / data.gov.in (Historical Variety-wise)",
            "last_updated": None,
            "trend": {
                "direction": "insufficient_data",
                "pct_change": None,
                "data_points": 0,
                "start_date": None,
                "end_date": None,
                "start_modal_per_kg": None,
                "end_modal_per_kg": None,
                "volatility_pct": None,
            },
            "series": [],
            "notice": (
                "Historical trend skipped because upstream government API is unavailable."
                if upstream_failed
                else "Historical trend lookup was skipped."
            ),
            "error": primary_ref.get("error") if upstream_failed else None,
        }
    )

    has_benchmark = primary_ref.get("modal_price_per_kg") is not None
    is_sample = bool(primary_ref.get("is_sample_data", False))
    data_status = primary_ref.get("data_status", "empty")

    if has_benchmark:
        modals = [
            Decimal(str(r["modal_price_per_kg"])) for r in nearby_mandis if r.get("modal_price_per_kg")
        ] or [Decimal(str(primary_ref["modal_price_per_kg"]))]
        mins = [
            Decimal(str(r["min_price_per_kg"])) for r in nearby_mandis if r.get("min_price_per_kg")
        ] or [Decimal(str(primary_ref["min_price_per_kg"]))]
        maxs = [
            Decimal(str(r["max_price_per_kg"])) for r in nearby_mandis if r.get("max_price_per_kg")
        ] or [Decimal(str(primary_ref["max_price_per_kg"]))]

        ref_min = min(mins).quantize(Decimal("0.01"))
        ref_max = max(maxs).quantize(Decimal("0.01"))
        ref_modal = Decimal(str(median([float(x) for x in modals]))).quantize(Decimal("0.01"))
        primary_modal = Decimal(str(primary_ref["modal_price_per_kg"])).quantize(Decimal("0.01"))
        primary_min = Decimal(str(primary_ref["min_price_per_kg"])).quantize(Decimal("0.01"))
        primary_max = Decimal(str(primary_ref["max_price_per_kg"])).quantize(Decimal("0.01"))

        grade_factor = Decimal("1.00")
        grade_note = "Standard Grade B mandi baseline"
        if quality_grade == "grade_a":
            grade_factor = Decimal("1.08")
            grade_note = "+8% Grade A fresh quality premium"
        elif quality_grade == "processing":
            grade_factor = Decimal("0.80")
            grade_note = "-20% bulk processing-grade discount"

        qty = Decimal(str(quantity_kg or 500))
        bulk_factor = Decimal("0.96") if qty >= Decimal("2000") else Decimal("1.00")
        bulk_note = (
            "-4% wholesale bulk-lot factor (>= 2,000 kg)"
            if qty >= Decimal("2000")
            else "standard lot volume"
        )

        trend_dir = trend_data["trend"]["direction"]
        trend_pct = trend_data["trend"].get("pct_change")
        trend_factor = Decimal("1.00")
        trend_note = "no historical trend adjustment"
        if trend_dir == "rising" and trend_pct is not None and trend_pct >= 5:
            trend_factor = Decimal("1.02")
            trend_note = f"+2% upward trend momentum (+{trend_pct}%)"
        elif trend_dir == "falling" and trend_pct is not None and trend_pct <= -5:
            trend_factor = Decimal("0.98")
            trend_note = f"-2% softening market adjustment ({trend_pct}%)"

        combined = grade_factor * bulk_factor * trend_factor
        sug_min = (primary_min * combined).quantize(Decimal("0.01"))
        sug_modal = (ref_modal * combined).quantize(Decimal("0.01"))
        sug_max = (primary_max * combined).quantize(Decimal("0.01"))
        if sug_min > sug_modal:
            sug_min = sug_modal
        if sug_max < sug_modal:
            sug_max = sug_modal

        # Optional suggested starting auction price: ~94% of suggested modal, floored at suggested min
        sug_start_auction = max(
            sug_min, (sug_modal * Decimal("0.94")).quantize(Decimal("0.01"))
        )

        # Farmer expected price comparison
        if expected_price_per_kg is not None and expected_price_per_kg > 0:
            exp = Decimal(str(expected_price_per_kg)).quantize(Decimal("0.01"))
            pct_diff = (
                ((exp - ref_modal) / ref_modal) * Decimal("100")
                if ref_modal > 0
                else Decimal("0.0")
            ).quantize(Decimal("0.1"))
            if exp > sug_max:
                comp_status = "above_market"
                comp_text = (
                    f"Your asking price (₹{exp}/kg) is {abs(pct_diff)}% above the reference modal "
                    f"(₹{ref_modal}/kg) and exceeds the suggested ceiling (₹{sug_max}/kg); "
                    "this may slow urgent buyer bids."
                )
                price_risk = "elevated"
            elif exp < sug_min:
                comp_status = "below_market"
                comp_text = (
                    f"Your asking price (₹{exp}/kg) is below the suggested floor (₹{sug_min}/kg) "
                    f"and {abs(pct_diff)}% under the reference modal (₹{ref_modal}/kg); "
                    "likely to attract rapid bids, though verify you are not underpricing."
                )
                price_risk = "low"
            else:
                comp_status = "competitive"
                direction_word = "above" if pct_diff >= 0 else "below"
                comp_text = (
                    f"Your asking price (₹{exp}/kg) is well aligned with nearby mandis "
                    f"({abs(pct_diff)}% {direction_word} the ₹{ref_modal}/kg modal benchmark)."
                )
                price_risk = "low"
        else:
            exp = None
            pct_diff = None
            comp_status = "not_provided"
            comp_text = (
                f"Enter an expected selling price to compare it against the ₹{ref_modal}/kg "
                "nearby mandi modal reference."
            )
            price_risk = "unknown"

        spread_pct = (
            ((ref_max - ref_min) / ref_modal) * Decimal("100")
            if ref_modal > 0
            else Decimal("0.0")
        ).quantize(Decimal("0.1"))
        volatility_label = (
            "high" if spread_pct >= Decimal("40") else "moderate" if spread_pct >= Decimal("20") else "low"
        )
        trend_signal = (
            "favorable"
            if trend_dir == "rising"
            else "softening"
            if trend_dir == "falling"
            else "neutral"
            if trend_dir == "stable"
            else "unknown"
        )

        explanation = (
            f"Based on {primary_ref['mandi_name']} ({primary_ref['district']}, {primary_ref['state']}) "
            f"modal price ₹{primary_modal}/kg and median ₹{ref_modal}/kg across {len(nearby_mandis)} "
            f"market record(s), adjusted for {grade_note}, {bulk_note}, and {trend_note}."
        )

        default_insights = [
            (
                f"Nearby mandi modal prices range around ₹{ref_modal}/kg "
                f"(spread ₹{ref_min}–₹{ref_max}/kg across {len(nearby_mandis)} records)."
            ),
            (
                f"Suggested starting auction price is ₹{sug_start_auction}/kg (optional) to encourage "
                "early bidding while keeping your reserve price independent."
            ),
            (
                f"Recent historical trend is {trend_dir} ({trend_pct:+.1f}% over {trend_data['trend']['data_points']} arrival dates)."
                if trend_data.get("has_historical_data") and trend_pct is not None
                else "Insufficient multi-day historical data for this filter to confirm a directional trend."
            ),
        ]
        if is_sample:
            default_insights.append(
                "Note: Currently showing clearly labelled demonstration sample data because AGMARKNET_API_KEY is not configured."
            )

        gemini_insights = _try_gemini_market_narrative(
            {
                "crop": crop_clean,
                "district": district_clean,
                "state": state_clean,
                "is_sample_data": is_sample,
                "ref_modal_per_kg": str(ref_modal),
                "ref_min_per_kg": str(ref_min),
                "ref_max_per_kg": str(ref_max),
                "sug_start_auction_per_kg": str(sug_start_auction),
                "trend": trend_data["trend"],
                "farmer_comparison": comp_text,
            }
        )
        insights = gemini_insights or default_insights
        analysis_source = "gemini_ai" if gemini_insights else "algorithmic_rule_based"

        gov_market_data = {
            "available": True,
            "matched_mandi": {
                "crop_name": primary_ref["crop_name"],
                "variety": primary_ref.get("variety", ""),
                "grade": primary_ref.get("grade", ""),
                "mandi_name": primary_ref["mandi_name"],
                "district": primary_ref["district"],
                "state": primary_ref["state"],
                "arrival_date": primary_ref.get("arrival_date", ""),
                "min_price_per_kg": str(primary_min),
                "modal_price_per_kg": str(primary_modal),
                "max_price_per_kg": str(primary_max),
            },
            "nearby_mandis": nearby_mandis,
            "reference_min_price_per_kg": str(ref_min),
            "reference_modal_price_per_kg": str(ref_modal),
            "reference_max_price_per_kg": str(ref_max),
            "mandis_compared": len(nearby_mandis),
            "source_name": primary_ref["source_name"],
            "data_status": data_status,
            "is_sample_data": is_sample,
            "is_cached": bool(primary_ref.get("is_cached", False)),
            "last_updated": primary_ref["recorded_at"],
            "error": primary_ref.get("error"),
        }

        ai_rec = {
            "is_estimate": True,
            "analysis_source": analysis_source,
            "reference_price_per_kg": str(ref_modal),
            "suggested_min_price_per_kg": str(sug_min),
            "suggested_modal_price_per_kg": str(sug_modal),
            "suggested_max_price_per_kg": str(sug_max),
            "suggested_starting_auction_price_per_kg": str(sug_start_auction),
            "explanation": explanation,
        }
        comparison_block = {
            "expected_price_per_kg": str(exp) if exp is not None else None,
            "pct_diff_vs_mandi_modal": float(pct_diff) if pct_diff is not None else None,
            "status": comp_status,
            "summary": comp_text,
        }
        risk_signals = {
            "price_competitiveness_risk": price_risk,
            "market_volatility": volatility_label,
            "price_spread_pct": float(spread_pct),
            "trend_signal": trend_signal,
            "mandi_coverage_count": len(nearby_mandis),
            "prediction_scope_note": (
                "Mandi price levels and trends alone do NOT predict whether a crop lot will remain unsold. "
                "Future unsold-risk prediction combines these price signals with crop perishability, harvest age, "
                "storage conditions, quality grade, and regional buyer demand."
            ),
        }
    else:
        gov_market_data = {
            "available": False,
            "matched_mandi": None,
            "nearby_mandis": [],
            "reference_min_price_per_kg": None,
            "reference_modal_price_per_kg": None,
            "reference_max_price_per_kg": None,
            "mandis_compared": 0,
            "source_name": primary_ref["source_name"],
            "data_status": data_status,
            "is_sample_data": False,
            "is_cached": False,
            "last_updated": primary_ref.get("recorded_at"),
            "error": primary_ref.get("error"),
        }
        ai_rec = {
            "is_estimate": True,
            "analysis_source": "unavailable",
            "reference_price_per_kg": None,
            "suggested_min_price_per_kg": None,
            "suggested_modal_price_per_kg": None,
            "suggested_max_price_per_kg": None,
            "suggested_starting_auction_price_per_kg": None,
            "explanation": (
                primary_ref.get("error")
                or "No live government mandi benchmark was available for this crop; no synthetic prices were generated."
            ),
        }
        comparison_block = {
            "expected_price_per_kg": str(expected_price_per_kg) if expected_price_per_kg else None,
            "pct_diff_vs_mandi_modal": None,
            "status": "no_benchmark",
            "summary": "Cannot compare asking price because live government mandi records are unavailable or returned no matches.",
        }
        risk_signals = {
            "price_competitiveness_risk": "unknown",
            "market_volatility": "unknown",
            "price_spread_pct": None,
            "trend_signal": "unknown",
            "mandi_coverage_count": 0,
            "prediction_scope_note": (
                "Mandi price levels and trends alone do NOT predict whether a crop lot will remain unsold. "
                "No market price benchmark was available for this query."
            ),
        }
        insights = [
            primary_ref.get("error")
            or f"No live AGMARKNET mandi records matched '{crop_clean}'. Try broadening the district/state filter or check the exact AGMARKNET commodity name.",
        ]

    return {
        "crop_name": crop_clean,
        "location": {"district": district_clean, "state": state_clean, "market": market_clean},
        "government_market_data": gov_market_data,
        "price_trend": trend_data,
        "ai_recommendation": ai_rec,
        "farmer_price_comparison": comparison_block,
        "unsold_risk_signals": risk_signals,
        "insights": insights,
        "disclaimer": (
            "Actual mandi prices come directly from AGMARKNET (data.gov.in) when available (or clearly labelled "
            "sample reference records when unconfigured). Suggested prices and market signals are algorithmic/AI estimates "
            "and never automatically alter your listing price or launch an auction."
        ),
        "analyzed_at": timezone.now().isoformat(),
    }
