from datetime import date, datetime
from decimal import Decimal, InvalidOperation
import hashlib
import logging
from typing import Any

import requests
from django.conf import settings
from django.core.cache import cache
from django.db.models import Q
from django.utils import timezone

from apps.ai_engine.models import MarketPrice

logger = logging.getLogger(__name__)

DATA_GOV_BASE_URL = "https://api.data.gov.in/resource"
DEFAULT_DAILY_RESOURCE_ID = "9ef84268-d588-465a-a308-a864a43d0070"
DEFAULT_HISTORICAL_RESOURCE_ID = "35985678-0d79-46b4-9ed6-6f13308a1d24"

CROP_ALIASES: dict[str, list[str]] = {
    "green chili": ["Green Chilli", "Chili Red"],
    "chili": ["Green Chilli", "Chili Red"],
    "spinach / leafy greens": ["Spinach", "Amaranthus"],
    "okra": ["Bhindi(Ladies Finger)", "Bhindi"],
    "lady finger": ["Bhindi(Ladies Finger)"],
    "pomegranate": ["Pomegranate"],
    "capsicum": ["Capsicum"],
    "grapes": ["Grapes"],
}

# Baseline sample Indian mandi reference prices (₹/kg) used ONLY when AGMARKNET_API_KEY is not configured.
SAMPLE_MANDI_BASELINE: list[dict[str, Any]] = [
    {
        "crop_name": "Tomato",
        "mandi_name": "Lasalgaon / Pimpalgaon APMC",
        "district": "Nashik",
        "state": "Maharashtra",
        "min_price_per_kg": Decimal("14.00"),
        "modal_price_per_kg": Decimal("19.00"),
        "max_price_per_kg": Decimal("24.00"),
    },
    {
        "crop_name": "Onion",
        "mandi_name": "Lasalgaon APMC",
        "district": "Nashik",
        "state": "Maharashtra",
        "min_price_per_kg": Decimal("18.00"),
        "modal_price_per_kg": Decimal("23.50"),
        "max_price_per_kg": Decimal("29.00"),
    },
    {
        "crop_name": "Potato",
        "mandi_name": "Pune Gultekdi Market Yard",
        "district": "Pune",
        "state": "Maharashtra",
        "min_price_per_kg": Decimal("16.00"),
        "modal_price_per_kg": Decimal("20.00"),
        "max_price_per_kg": Decimal("25.00"),
    },
    {
        "crop_name": "Banana",
        "mandi_name": "Jalgaon Fruit Mandi",
        "district": "Jalgaon",
        "state": "Maharashtra",
        "min_price_per_kg": Decimal("15.00"),
        "modal_price_per_kg": Decimal("21.00"),
        "max_price_per_kg": Decimal("27.00"),
    },
    {
        "crop_name": "Mango",
        "mandi_name": "Vashi APMC Fruit Market",
        "district": "Thane",
        "state": "Maharashtra",
        "min_price_per_kg": Decimal("45.00"),
        "modal_price_per_kg": Decimal("62.00"),
        "max_price_per_kg": Decimal("85.00"),
    },
    {
        "crop_name": "Pomegranate",
        "mandi_name": "Solapur APMC",
        "district": "Solapur",
        "state": "Maharashtra",
        "min_price_per_kg": Decimal("55.00"),
        "modal_price_per_kg": Decimal("74.00"),
        "max_price_per_kg": Decimal("95.00"),
    },
    {
        "crop_name": "Green Chili",
        "mandi_name": "Guntur / Sangli Spice Mandi",
        "district": "Sangli",
        "state": "Maharashtra",
        "min_price_per_kg": Decimal("28.00"),
        "modal_price_per_kg": Decimal("36.00"),
        "max_price_per_kg": Decimal("46.00"),
    },
    {
        "crop_name": "Grapes",
        "mandi_name": "Nashik Grape Export Yard",
        "district": "Nashik",
        "state": "Maharashtra",
        "min_price_per_kg": Decimal("38.00"),
        "modal_price_per_kg": Decimal("52.00"),
        "max_price_per_kg": Decimal("68.00"),
    },
    {
        "crop_name": "Spinach / Leafy Greens",
        "mandi_name": "Pune Local Veg Yard",
        "district": "Pune",
        "state": "Maharashtra",
        "min_price_per_kg": Decimal("12.00"),
        "modal_price_per_kg": Decimal("18.00"),
        "max_price_per_kg": Decimal("24.00"),
    },
    {
        "crop_name": "Capsicum",
        "mandi_name": "Satara Veg APMC",
        "district": "Satara",
        "state": "Maharashtra",
        "min_price_per_kg": Decimal("26.00"),
        "modal_price_per_kg": Decimal("34.00"),
        "max_price_per_kg": Decimal("44.00"),
    },
]


class AgmarknetAPIError(Exception):
    """Raised when the upstream data.gov.in AGMARKNET API fails or rate-limits."""

    def __init__(self, message: str, status_code: str = "api_unavailable"):
        super().__init__(message)
        self.status_code = status_code


def _cache_key(prefix: str, parts: dict[str, Any]) -> str:
    raw = "|".join(f"{k}={parts[k]}" for k in sorted(parts))
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]
    return f"agmarknet:{prefix}:{digest}"


def _clean_str(val: Any) -> str:
    return " ".join(str(val or "").split()).strip()


def _parse_decimal(val: Any) -> Decimal | None:
    if val is None or val == "":
        return None
    try:
        dec = Decimal(str(val).strip())
        if dec.is_nan() or dec.is_infinite():
            return None
        return dec
    except (InvalidOperation, ValueError):
        return None


def parse_arrival_date(raw_value: Any) -> date | None:
    text = _clean_str(raw_value)
    if not text:
        return None
    for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    return None


def format_agmarknet_date(raw_date: str | date | None) -> str:
    """Convert YYYY-MM-DD or DD/MM/YYYY into data.gov.in DD/MM/YYYY filter format."""
    if not raw_date:
        return ""
    if isinstance(raw_date, date):
        return raw_date.strftime("%d/%m/%Y")
    parsed = parse_arrival_date(raw_date)
    return parsed.strftime("%d/%m/%Y") if parsed else ""


def _candidate_commodities(crop_name: str) -> list[str]:
    cleaned = _clean_str(crop_name)
    if not cleaned:
        return [""]
    lower = cleaned.lower()
    candidates = []
    if "/" in cleaned:
        first_part = _clean_str(cleaned.split("/")[0])
        if first_part:
            candidates.append(first_part)
    if lower in CROP_ALIASES:
        candidates.extend(CROP_ALIASES[lower])
    if cleaned not in candidates:
        candidates.append(cleaned)
    # Preserve order while deduplicating case-insensitively
    seen: set[str] = set()
    unique: list[str] = []
    for item in candidates:
        key = item.lower()
        if key not in seen:
            seen.add(key)
            unique.append(item)
    return unique


def _normalize_agmarknet_record(
    raw: dict[str, Any],
    *,
    source_name: str,
    resource_id: str,
    fetched_at: str,
) -> dict[str, Any] | None:
    """
    Normalize records from both data.gov.in AGMARKNET schemas:
    - 9ef84268-d588-465a-a308-a864a43d0070 (lowercase keys)
    - 35985678-0d79-46b4-9ed6-6f13308a1d24 (Title_Case keys)
    """
    commodity = _clean_str(raw.get("commodity") or raw.get("Commodity"))
    market = _clean_str(raw.get("market") or raw.get("Market"))
    district = _clean_str(raw.get("district") or raw.get("District"))
    state = _clean_str(raw.get("state") or raw.get("State"))
    variety = _clean_str(raw.get("variety") or raw.get("Variety"))
    grade = _clean_str(raw.get("grade") or raw.get("Grade"))
    arrival_raw = raw.get("arrival_date") or raw.get("Arrival_Date")
    arrival_dt = parse_arrival_date(arrival_raw)

    modal_q = _parse_decimal(raw.get("modal_price") if "modal_price" in raw else raw.get("Modal_Price"))
    min_q = _parse_decimal(raw.get("min_price") if "min_price" in raw else raw.get("Min_Price"))
    max_q = _parse_decimal(raw.get("max_price") if "max_price" in raw else raw.get("Max_Price"))

    if modal_q is None or modal_q <= 0:
        return None
    if min_q is None or min_q <= 0:
        min_q = modal_q
    if max_q is None or max_q <= 0:
        max_q = modal_q
    if min_q > max_q:
        min_q, max_q = min(min_q, modal_q), max(max_q, modal_q)

    min_kg = (min_q / Decimal("100")).quantize(Decimal("0.01"))
    modal_kg = (modal_q / Decimal("100")).quantize(Decimal("0.01"))
    max_kg = (max_q / Decimal("100")).quantize(Decimal("0.01"))

    return {
        "crop_name": commodity or "Commodity",
        "commodity": commodity or "Commodity",
        "variety": variety,
        "grade": grade,
        "mandi_name": market or "AGMARKNET Mandi",
        "market": market or "AGMARKNET Mandi",
        "district": district,
        "state": state,
        "arrival_date": arrival_dt.isoformat() if arrival_dt else _clean_str(arrival_raw),
        "arrival_date_display": arrival_dt.strftime("%d/%m/%Y") if arrival_dt else _clean_str(arrival_raw),
        "min_price_per_quintal": str(min_q.quantize(Decimal("0.01"))),
        "modal_price_per_quintal": str(modal_q.quantize(Decimal("0.01"))),
        "max_price_per_quintal": str(max_q.quantize(Decimal("0.01"))),
        "min_price_per_kg": str(min_kg),
        "modal_price_per_kg": str(modal_kg),
        "max_price_per_kg": str(max_kg),
        "source_name": source_name,
        "resource_id": resource_id,
        "is_sample_data": False,
        "is_cached": False,
        "recorded_at": fetched_at,
    }


def _request_data_gov(resource_id: str, params: dict[str, Any]) -> dict[str, Any]:
    api_key = getattr(settings, "AGMARKNET_API_KEY", "").strip()
    if not api_key:
        raise AgmarknetAPIError("AGMARKNET_API_KEY is not configured.", status_code="unconfigured")

    timeout = int(getattr(settings, "AGMARKNET_TIMEOUT_SECONDS", 15))
    url = f"{DATA_GOV_BASE_URL}/{resource_id}"
    query_params = {
        "api-key": api_key,
        "format": "json",
        **params,
    }
    headers = {
        "User-Agent": "FarmRescueAI/1.0",
        "Accept": "application/json",
    }

    try:
        resp = requests.get(url, params=query_params, headers=headers, timeout=timeout)
    except requests.Timeout as exc:
        raise AgmarknetAPIError(
            "Government market API (data.gov.in) timed out.", status_code="api_unavailable"
        ) from exc
    except requests.RequestException as exc:
        raise AgmarknetAPIError(
            f"Could not reach government market API ({type(exc).__name__}).",
            status_code="api_unavailable",
        ) from exc

    if resp.status_code in (401, 403):
        raise AgmarknetAPIError(
            "AGMARKNET API key was rejected by data.gov.in.", status_code="auth_error"
        )
    if resp.status_code == 429:
        raise AgmarknetAPIError(
            "Government market API rate limit exceeded. Please retry shortly.",
            status_code="rate_limited",
        )
    if resp.status_code >= 500:
        raise AgmarknetAPIError(
            f"Government market API returned server error ({resp.status_code}).",
            status_code="api_unavailable",
        )
    if resp.status_code != 200:
        raise AgmarknetAPIError(
            f"Unexpected response ({resp.status_code}) from data.gov.in.",
            status_code="api_unavailable",
        )

    try:
        payload = resp.json()
    except ValueError as exc:
        raise AgmarknetAPIError(
            "Invalid JSON received from government market API.", status_code="api_unavailable"
        ) from exc

    if isinstance(payload, dict) and payload.get("error"):
        raise AgmarknetAPIError(str(payload["error"]), status_code="api_unavailable")

    return payload


def _persist_live_snapshots(records: list[dict[str, Any]], resource_id: str) -> None:
    """Persist a bounded batch of verified live records for outage/rate-limit fallback."""
    if not records:
        return
    now = timezone.now()
    for rec in records[:50]:
        arrival_dt = parse_arrival_date(rec.get("arrival_date"))
        defaults = {
            "min_price_per_kg": Decimal(rec["min_price_per_kg"]),
            "modal_price_per_kg": Decimal(rec["modal_price_per_kg"]),
            "max_price_per_kg": Decimal(rec["max_price_per_kg"]),
            "min_price_per_quintal": Decimal(rec["min_price_per_quintal"]),
            "modal_price_per_quintal": Decimal(rec["modal_price_per_quintal"]),
            "max_price_per_quintal": Decimal(rec["max_price_per_quintal"]),
            "source_name": rec["source_name"],
            "resource_id": resource_id,
            "is_sample_data": False,
            "recorded_at": now,
        }
        try:
            MarketPrice.objects.update_or_create(
                crop_name=rec["crop_name"][:120],
                variety=rec.get("variety", "")[:120],
                grade=rec.get("grade", "")[:60],
                mandi_name=rec["mandi_name"][:150],
                district=rec["district"][:120],
                state=rec["state"][:120] or "India",
                arrival_date=arrival_dt,
                is_sample_data=False,
                defaults=defaults,
            )
        except Exception as exc:
            logger.debug("Skipping MarketPrice snapshot save: %s", exc)


def _db_record_to_dict(obj: MarketPrice, *, is_cached: bool = True) -> dict[str, Any]:
    arrival_iso = obj.arrival_date.isoformat() if obj.arrival_date else obj.recorded_at.date().isoformat()
    arrival_disp = obj.arrival_date.strftime("%d/%m/%Y") if obj.arrival_date else obj.recorded_at.strftime("%d/%m/%Y")
    min_q = obj.min_price_per_quintal or (obj.min_price_per_kg * Decimal("100"))
    modal_q = obj.modal_price_per_quintal or (obj.modal_price_per_kg * Decimal("100"))
    max_q = obj.max_price_per_quintal or (obj.max_price_per_kg * Decimal("100"))
    return {
        "id": obj.id,
        "crop_name": obj.crop_name,
        "commodity": obj.crop_name,
        "variety": obj.variety,
        "grade": obj.grade,
        "mandi_name": obj.mandi_name,
        "market": obj.mandi_name,
        "district": obj.district,
        "state": obj.state,
        "arrival_date": arrival_iso,
        "arrival_date_display": arrival_disp,
        "min_price_per_quintal": str(min_q.quantize(Decimal("0.01"))),
        "modal_price_per_quintal": str(modal_q.quantize(Decimal("0.01"))),
        "max_price_per_quintal": str(max_q.quantize(Decimal("0.01"))),
        "min_price_per_kg": str(obj.min_price_per_kg.quantize(Decimal("0.01"))),
        "modal_price_per_kg": str(obj.modal_price_per_kg.quantize(Decimal("0.01"))),
        "max_price_per_kg": str(obj.max_price_per_kg.quantize(Decimal("0.01"))),
        "source_name": obj.source_name,
        "resource_id": obj.resource_id,
        "is_sample_data": obj.is_sample_data,
        "is_cached": is_cached,
        "recorded_at": obj.recorded_at.isoformat(),
    }


def ensure_sample_market_prices():
    """Populate clearly labelled sample mandi reference data if sample rows are absent."""
    if MarketPrice.objects.filter(is_sample_data=True).exists():
        return
    now = timezone.now()
    today = timezone.localdate()
    objs = [
        MarketPrice(
            crop_name=item["crop_name"],
            variety="FAQ",
            grade="FAQ",
            mandi_name=item["mandi_name"],
            district=item["district"],
            state=item["state"],
            arrival_date=today,
            min_price_per_kg=item["min_price_per_kg"],
            modal_price_per_kg=item["modal_price_per_kg"],
            max_price_per_kg=item["max_price_per_kg"],
            min_price_per_quintal=item["min_price_per_kg"] * Decimal("100"),
            modal_price_per_quintal=item["modal_price_per_kg"] * Decimal("100"),
            max_price_per_quintal=item["max_price_per_kg"] * Decimal("100"),
            source_name="Sample Reference Mandi Dataset (Demo — Not Live Feed)",
            is_sample_data=True,
            recorded_at=now,
        )
        for item in SAMPLE_MANDI_BASELINE
    ]
    MarketPrice.objects.bulk_create(objs)


def _build_summary(records: list[dict[str, Any]]) -> dict[str, Any]:
    if not records:
        return {
            "count": 0,
            "markets_count": 0,
            "states_count": 0,
            "avg_min_price_per_kg": None,
            "avg_modal_price_per_kg": None,
            "avg_max_price_per_kg": None,
            "lowest_modal_price_per_kg": None,
            "highest_modal_price_per_kg": None,
        }
    mins = [Decimal(str(r["min_price_per_kg"])) for r in records]
    modals = [Decimal(str(r["modal_price_per_kg"])) for r in records]
    maxs = [Decimal(str(r["max_price_per_kg"])) for r in records]
    n = Decimal(len(records))
    return {
        "count": len(records),
        "markets_count": len({(r["mandi_name"], r["district"]) for r in records}),
        "states_count": len({r["state"] for r in records if r.get("state")}),
        "avg_min_price_per_kg": str((sum(mins) / n).quantize(Decimal("0.01"))),
        "avg_modal_price_per_kg": str((sum(modals) / n).quantize(Decimal("0.01"))),
        "avg_max_price_per_kg": str((sum(maxs) / n).quantize(Decimal("0.01"))),
        "lowest_modal_price_per_kg": str(min(modals).quantize(Decimal("0.01"))),
        "highest_modal_price_per_kg": str(max(modals).quantize(Decimal("0.01"))),
    }


def _extract_filter_options(records: list[dict[str, Any]]) -> dict[str, list[str]]:
    return {
        "commodities": sorted({r["crop_name"] for r in records if r.get("crop_name")}),
        "states": sorted({r["state"] for r in records if r.get("state")}),
        "districts": sorted({r["district"] for r in records if r.get("district")}),
        "markets": sorted({r["mandi_name"] for r in records if r.get("mandi_name")}),
    }


def fetch_mandi_prices(
    *,
    crop: str = "",
    state: str = "",
    district: str = "",
    market: str = "",
    arrival_date: str = "",
    limit: int = 30,
    offset: int = 0,
    allow_sample_fallback: bool = True,
) -> dict[str, Any]:
    """
    Fetch normalized Indian agricultural market prices from data.gov.in AGMARKNET.
    - Uses Daily dataset by default; switches to Historical Variety-wise dataset if a non-today date is requested.
    - Respects rate limits with Django cache + persisted DB live snapshot fallback.
    - Never disguises sample demo data as live government prices.
    """
    crop_clean = _clean_str(crop)
    state_clean = _clean_str(state)
    district_clean = _clean_str(district)
    market_clean = _clean_str(market)
    date_filter = format_agmarknet_date(arrival_date)
    limit = max(1, min(int(limit or 30), 100))
    offset = max(0, int(offset or 0))

    api_key = getattr(settings, "AGMARKNET_API_KEY", "").strip()
    daily_res_id = getattr(settings, "AGMARKNET_DAILY_RESOURCE_ID", DEFAULT_DAILY_RESOURCE_ID)
    hist_res_id = getattr(settings, "AGMARKNET_HISTORICAL_RESOURCE_ID", DEFAULT_HISTORICAL_RESOURCE_ID)
    cache_ttl = int(getattr(settings, "MARKET_CACHE_TTL_SECONDS", 900))

    if not api_key:
        if not allow_sample_fallback:
            return {
                "results": [],
                "total": 0,
                "data_status": "unconfigured",
                "is_sample_data": False,
                "is_cached": False,
                "source_name": "AGMARKNET / data.gov.in (Not Configured)",
                "last_updated": None,
                "checked_at": timezone.now().isoformat(),
                "summary": _build_summary([]),
                "available_filters": _extract_filter_options([]),
                "notice": "AGMARKNET_API_KEY is not configured on the backend.",
                "error": None,
            }
        ensure_sample_market_prices()
        qs = MarketPrice.objects.filter(is_sample_data=True)
        if crop_clean:
            qs = qs.filter(crop_name__icontains=crop_clean)
        if state_clean:
            qs = qs.filter(state__icontains=state_clean)
        if district_clean:
            qs = qs.filter(district__icontains=district_clean)
        if market_clean:
            qs = qs.filter(mandi_name__icontains=market_clean)
        records = [_db_record_to_dict(obj, is_cached=False) for obj in qs[offset : offset + limit]]
        last_upd = records[0]["recorded_at"] if records else timezone.now().isoformat()
        return {
            "results": records,
            "total": qs.count(),
            "data_status": "sample_demo",
            "is_sample_data": True,
            "is_cached": False,
            "source_name": "Sample Reference Mandi Dataset (Demo — Not Live Feed)",
            "last_updated": last_upd,
            "checked_at": timezone.now().isoformat(),
            "summary": _build_summary(records),
            "available_filters": _extract_filter_options(records),
            "notice": (
                "Reference prices marked is_sample_data=true are demonstration benchmarks. "
                "Configure AGMARKNET_API_KEY in backend/.env for live data.gov.in mandi prices."
            ),
            "error": None,
        }

    # Decide whether to query Daily or Historical endpoint based on explicit date filter
    parsed_req_date = parse_arrival_date(arrival_date)
    use_historical = bool(parsed_req_date and parsed_req_date < timezone.localdate())
    resource_id = hist_res_id if use_historical else daily_res_id

    ck_params = {
        "resource_id": resource_id,
        "crop": crop_clean.lower(),
        "state": state_clean.lower(),
        "district": district_clean.lower(),
        "market": market_clean.lower(),
        "date": date_filter,
        "limit": limit,
        "offset": offset,
    }
    fresh_key = _cache_key("prices_fresh", ck_params)
    stale_key = _cache_key("prices_stale", ck_params)

    cached_payload = cache.get(fresh_key)
    if cached_payload is not None:
        return {
            **cached_payload,
            "is_cached": True,
            "data_status": "live_cached",
            "checked_at": timezone.now().isoformat(),
        }

    try:
        candidates = _candidate_commodities(crop_clean) if crop_clean else [""]
        raw_payload: dict[str, Any] = {}
        raw_records: list[dict[str, Any]] = []
        for candidate in candidates:
            api_params: dict[str, Any] = {"limit": limit, "offset": offset}
            if use_historical:
                if candidate:
                    api_params["filters[Commodity]"] = candidate
                if state_clean:
                    api_params["filters[State]"] = state_clean
                if district_clean:
                    api_params["filters[District]"] = district_clean
                if market_clean:
                    api_params["filters[Market]"] = market_clean
                if date_filter:
                    api_params["filters[Arrival_Date]"] = date_filter
            else:
                if candidate:
                    api_params["filters[commodity]"] = candidate
                if state_clean:
                    api_params["filters[state]"] = state_clean
                if district_clean:
                    api_params["filters[district]"] = district_clean
                if market_clean:
                    api_params["filters[market]"] = market_clean
                if date_filter:
                    api_params["filters[arrival_date]"] = date_filter

            raw_payload = _request_data_gov(resource_id, api_params)
            raw_records = raw_payload.get("records") or []
            if raw_records:
                break

        # If a date was requested for today and daily feed had nothing, try historical for that date
        if not raw_records and date_filter and not use_historical:
            hist_params: dict[str, Any] = {
                "limit": limit,
                "offset": offset,
                "filters[Arrival_Date]": date_filter,
            }
            if crop_clean:
                hist_params["filters[Commodity]"] = candidates[0]
            if state_clean:
                hist_params["filters[State]"] = state_clean
            if district_clean:
                hist_params["filters[District]"] = district_clean
            if market_clean:
                hist_params["filters[Market]"] = market_clean
            raw_payload = _request_data_gov(hist_res_id, hist_params)
            raw_records = raw_payload.get("records") or []
            if raw_records:
                resource_id = hist_res_id

        source_label = (
            "AGMARKNET / data.gov.in (Historical Variety-wise)"
            if resource_id == hist_res_id
            else "AGMARKNET / data.gov.in (Daily Mandi Feed)"
        )
        fetched_at = raw_payload.get("updated_date") or timezone.now().isoformat()
        normalized = [
            rec
            for raw in raw_records
            if (
                rec := _normalize_agmarknet_record(
                    raw,
                    source_name=source_label,
                    resource_id=resource_id,
                    fetched_at=fetched_at,
                )
            )
            is not None
        ]

        _persist_live_snapshots(normalized, resource_id)

        result = {
            "results": normalized,
            "total": int(raw_payload.get("total") or len(normalized)),
            "data_status": "live",
            "is_sample_data": False,
            "is_cached": False,
            "source_name": source_label,
            "last_updated": fetched_at,
            "checked_at": timezone.now().isoformat(),
            "summary": _build_summary(normalized),
            "available_filters": _extract_filter_options(normalized),
            "notice": (
                "Live official mandi prices from AGMARKNET (data.gov.in). "
                "Prices converted from ₹/Quintal (100 kg) to ₹/kg."
            ),
            "error": None,
        }
        cache.set(fresh_key, result, timeout=cache_ttl)
        cache.set(stale_key, result, timeout=86400)
        return result

    except AgmarknetAPIError as exc:
        logger.warning("AGMARKNET API error (%s): %s", exc.status_code, exc)

        # 1. Check stale cache from recent live response
        stale_payload = cache.get(stale_key)
        if stale_payload and stale_payload.get("results"):
            stale_results = [{**r, "is_cached": True} for r in stale_payload["results"]]
            return {
                **stale_payload,
                "results": stale_results,
                "data_status": "cached_stale",
                "is_sample_data": False,
                "is_cached": True,
                "checked_at": timezone.now().isoformat(),
                "notice": (
                    f"Showing last verified AGMARKNET cache because live API returned: {exc}"
                ),
                "error": str(exc),
            }

        # 2. Check persisted live MarketPrice snapshots in database (is_sample_data=False)
        db_qs = MarketPrice.objects.filter(is_sample_data=False)
        if crop_clean:
            crop_q = Q()
            for cand in _candidate_commodities(crop_clean):
                crop_q |= Q(crop_name__icontains=cand)
            db_qs = db_qs.filter(crop_q)
        if state_clean:
            db_qs = db_qs.filter(state__icontains=state_clean)
        if district_clean:
            db_qs = db_qs.filter(district__icontains=district_clean)
        if market_clean:
            db_qs = db_qs.filter(mandi_name__icontains=market_clean)
        if parsed_req_date:
            db_qs = db_qs.filter(arrival_date=parsed_req_date)

        db_rows = [_db_record_to_dict(obj, is_cached=True) for obj in db_qs[:limit]]
        if db_rows:
            return {
                "results": db_rows,
                "total": db_qs.count(),
                "data_status": "cached_stale",
                "is_sample_data": False,
                "is_cached": True,
                "source_name": db_rows[0]["source_name"],
                "last_updated": db_rows[0]["recorded_at"],
                "checked_at": timezone.now().isoformat(),
                "summary": _build_summary(db_rows),
                "available_filters": _extract_filter_options(db_rows),
                "notice": (
                    f"Showing previously synced AGMARKNET records because live API is temporarily unavailable: {exc}"
                ),
                "error": str(exc),
            }

        # 3. No fake live prices! Return empty results with clear error status.
        return {
            "results": [],
            "total": 0,
            "data_status": exc.status_code,
            "is_sample_data": False,
            "is_cached": False,
            "source_name": "AGMARKNET / data.gov.in (Unavailable)",
            "last_updated": None,
            "checked_at": timezone.now().isoformat(),
            "summary": _build_summary([]),
            "available_filters": _extract_filter_options([]),
            "notice": "Live government market prices are temporarily unavailable. No synthetic prices are shown.",
            "error": str(exc),
        }


def fetch_market_trends(
    *,
    crop: str,
    state: str = "",
    district: str = "",
    market: str = "",
    days: int = 30,
) -> dict[str, Any]:
    """
    Fetch historical daily mandi prices from data.gov.in Variety-wise resource (35985678-...)
    and aggregate them into a chronological daily price trend series.
    """
    crop_clean = _clean_str(crop)
    state_clean = _clean_str(state)
    district_clean = _clean_str(district)
    market_clean = _clean_str(market)
    days = max(7, min(int(days or 30), 90))

    if not crop_clean:
        return {
            "crop_name": "",
            "has_historical_data": False,
            "data_status": "invalid_query",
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
            "notice": "Provide a crop/commodity name to inspect historical market trends.",
            "error": None,
        }

    api_key = getattr(settings, "AGMARKNET_API_KEY", "").strip()
    hist_res_id = getattr(settings, "AGMARKNET_HISTORICAL_RESOURCE_ID", DEFAULT_HISTORICAL_RESOURCE_ID)
    cache_ttl = max(int(getattr(settings, "MARKET_CACHE_TTL_SECONDS", 900)), 1800)

    if not api_key:
        return {
            "crop_name": crop_clean,
            "has_historical_data": False,
            "data_status": "unconfigured",
            "is_sample_data": False,
            "source_name": "AGMARKNET / data.gov.in (Not Configured)",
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
            "notice": "Historical price trends require AGMARKNET_API_KEY to be configured; synthetic trend curves are never generated.",
            "error": None,
        }

    ck_params = {
        "crop": crop_clean.lower(),
        "state": state_clean.lower(),
        "district": district_clean.lower(),
        "market": market_clean.lower(),
        "days": days,
    }
    fresh_key = _cache_key("trends_fresh", ck_params)
    stale_key = _cache_key("trends_stale", ck_params)

    cached = cache.get(fresh_key)
    if cached is not None:
        return {**cached, "is_cached": True}

    try:
        candidates = _candidate_commodities(crop_clean)
        raw_records: list[dict[str, Any]] = []
        matched_commodity = candidates[0]
        fetched_at = timezone.now().isoformat()

        for candidate in candidates:
            base_filters: dict[str, Any] = {"filters[Commodity]": candidate}
            if state_clean:
                base_filters["filters[State]"] = state_clean
            if district_clean:
                base_filters["filters[District]"] = district_clean
            if market_clean:
                base_filters["filters[Market]"] = market_clean

            probe = _request_data_gov(hist_res_id, {**base_filters, "limit": 100, "offset": 0})
            total = int(probe.get("total") or 0)
            fetched_at = probe.get("updated_date") or fetched_at
            if total == 0:
                continue

            matched_commodity = candidate
            if total <= 100:
                raw_records = probe.get("records") or []
            else:
                tail_offset = max(0, total - 150)
                tail_resp = _request_data_gov(
                    hist_res_id, {**base_filters, "limit": 150, "offset": tail_offset}
                )
                raw_records = tail_resp.get("records") or []
                fetched_at = tail_resp.get("updated_date") or fetched_at
            if raw_records:
                break

        normalized_hist = [
            rec
            for raw in raw_records
            if (
                rec := _normalize_agmarknet_record(
                    raw,
                    source_name="AGMARKNET / data.gov.in (Historical Variety-wise)",
                    resource_id=hist_res_id,
                    fetched_at=fetched_at,
                )
            )
            is not None
        ]

        # Also merge latest daily records so today's arrival is reflected in the chart
        daily_res = fetch_mandi_prices(
            crop=matched_commodity,
            state=state_clean,
            district=district_clean,
            market=market_clean,
            limit=50,
            allow_sample_fallback=False,
        )
        if daily_res.get("results"):
            normalized_hist.extend(daily_res["results"])

        # Group by ISO date
        buckets: dict[str, dict[str, Any]] = {}
        for rec in normalized_hist:
            dt_iso = rec.get("arrival_date", "")
            if not parse_arrival_date(dt_iso):
                continue
            bucket = buckets.setdefault(
                dt_iso,
                {"mins": [], "modals": [], "maxs": [], "markets": set()},
            )
            bucket["mins"].append(Decimal(rec["min_price_per_kg"]))
            bucket["modals"].append(Decimal(rec["modal_price_per_kg"]))
            bucket["maxs"].append(Decimal(rec["max_price_per_kg"]))
            bucket["markets"].add((rec["mandi_name"], rec["district"]))

        sorted_dates = sorted(buckets.keys())[-days:]
        series: list[dict[str, Any]] = []
        for dt_iso in sorted_dates:
            b = buckets[dt_iso]
            n = Decimal(len(b["modals"]))
            dt_obj = parse_arrival_date(dt_iso)
            series.append(
                {
                    "date": dt_iso,
                    "label": dt_obj.strftime("%d %b") if dt_obj else dt_iso,
                    "min_price_per_kg": float((sum(b["mins"]) / n).quantize(Decimal("0.01"))),
                    "modal_price_per_kg": float((sum(b["modals"]) / n).quantize(Decimal("0.01"))),
                    "max_price_per_kg": float((sum(b["maxs"]) / n).quantize(Decimal("0.01"))),
                    "markets_reporting": len(b["markets"]),
                    "records_count": len(b["modals"]),
                }
            )

        if len(series) >= 2:
            start_val = Decimal(str(series[0]["modal_price_per_kg"]))
            end_val = Decimal(str(series[-1]["modal_price_per_kg"]))
            pct_change = (
                ((end_val - start_val) / start_val) * Decimal("100")
                if start_val > 0
                else Decimal("0.00")
            ).quantize(Decimal("0.1"))
            if pct_change >= Decimal("3.0"):
                direction = "rising"
            elif pct_change <= Decimal("-3.0"):
                direction = "falling"
            else:
                direction = "stable"

            modal_vals = [Decimal(str(pt["modal_price_per_kg"])) for pt in series]
            avg_modal = sum(modal_vals) / Decimal(len(modal_vals))
            spread_pct = (
                ((max(modal_vals) - min(modal_vals)) / avg_modal) * Decimal("100")
                if avg_modal > 0
                else Decimal("0.0")
            ).quantize(Decimal("0.1"))

            trend_meta = {
                "direction": direction,
                "pct_change": float(pct_change),
                "data_points": len(series),
                "start_date": series[0]["date"],
                "end_date": series[-1]["date"],
                "start_modal_per_kg": float(start_val),
                "end_modal_per_kg": float(end_val),
                "volatility_pct": float(spread_pct),
            }
        else:
            trend_meta = {
                "direction": "insufficient_data",
                "pct_change": None,
                "data_points": len(series),
                "start_date": series[0]["date"] if series else None,
                "end_date": series[-1]["date"] if series else None,
                "start_modal_per_kg": series[0]["modal_price_per_kg"] if series else None,
                "end_modal_per_kg": series[-1]["modal_price_per_kg"] if series else None,
                "volatility_pct": None,
            }

        payload = {
            "crop_name": matched_commodity,
            "has_historical_data": len(series) >= 2,
            "data_status": "live" if series else "empty",
            "is_sample_data": False,
            "is_cached": False,
            "source_name": "AGMARKNET / data.gov.in (Historical Variety-wise & Daily Feed)",
            "last_updated": fetched_at,
            "trend": trend_meta,
            "series": series,
            "notice": (
                f"Aggregated {len(series)} arrival date(s) from official AGMARKNET records."
                if series
                else "No historical AGMARKNET records matched the selected crop and location filters."
            ),
            "error": None,
        }
        cache.set(fresh_key, payload, timeout=cache_ttl)
        cache.set(stale_key, payload, timeout=86400)
        return payload

    except AgmarknetAPIError as exc:
        logger.warning("AGMARKNET historical lookup failed (%s): %s", exc.status_code, exc)
        stale = cache.get(stale_key)
        if stale:
            return {
                **stale,
                "data_status": "cached_stale",
                "is_cached": True,
                "notice": f"Showing cached historical trend because live API returned: {exc}",
                "error": str(exc),
            }
        return {
            "crop_name": crop_clean,
            "has_historical_data": False,
            "data_status": exc.status_code,
            "is_sample_data": False,
            "is_cached": False,
            "source_name": "AGMARKNET / data.gov.in (Unavailable)",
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
            "notice": "Historical government market trend is currently unavailable.",
            "error": str(exc),
        }


def fetch_weather_context(district: str, state: str) -> dict[str, Any]:
    """Optional weather adapter; gracefully degrades without API key."""
    api_key = getattr(settings, "OPENWEATHER_API_KEY", "")
    if not api_key:
        return {
            "available": False,
            "source": "none",
            "note": "Live weather API not configured; using user-supplied storage conditions only.",
        }
    try:
        resp = requests.get(
            "https://api.openweathermap.org/data/2.5/weather",
            params={"q": f"{district},{state},IN", "appid": api_key, "units": "metric"},
            timeout=4,
        )
        if resp.status_code == 200:
            payload = resp.json()
            return {
                "available": True,
                "source": "OpenWeatherMap",
                "temp_c": payload.get("main", {}).get("temp"),
                "humidity_pct": payload.get("main", {}).get("humidity"),
                "condition": (payload.get("weather") or [{}])[0].get("description", ""),
            }
    except Exception as exc:
        logger.warning("Weather API lookup failed: %s", exc)
    return {
        "available": False,
        "source": "OpenWeatherMap (unreachable)",
        "note": "Weather service unreachable; relying on farm storage inputs.",
    }


def get_market_reference(
    crop_name: str, district: str = "", state: str = ""
) -> dict[str, Any]:
    """
    Market data provider abstraction used by AI Rescue Engine and Price Recommendation.
    Tries District -> State -> All-India live AGMARKNET feed when AGMARKNET_API_KEY is set;
    falls back cleanly to cached live records on API failure, or clearly labelled sample data when unconfigured.
    """
    crop_clean = _clean_str(crop_name)
    district_clean = _clean_str(district)
    state_clean = _clean_str(state)
    api_key = getattr(settings, "AGMARKNET_API_KEY", "").strip()

    if api_key and crop_clean:
        # Cascade: district+state -> state -> nationwide for the crop
        search_tiers = []
        if district_clean:
            search_tiers.append({"crop": crop_clean, "state": state_clean, "district": district_clean})
        if state_clean:
            search_tiers.append({"crop": crop_clean, "state": state_clean, "district": ""})
        search_tiers.append({"crop": crop_clean, "state": "", "district": ""})

        last_response: dict[str, Any] | None = None
        for tier in search_tiers:
            res = fetch_mandi_prices(
                crop=tier["crop"],
                state=tier["state"],
                district=tier["district"],
                limit=15,
                allow_sample_fallback=False,
            )
            last_response = res
            if res.get("results"):
                records = res["results"]
                primary = records[0]
                return {
                    "crop_name": primary["crop_name"],
                    "variety": primary.get("variety", ""),
                    "grade": primary.get("grade", ""),
                    "mandi_name": primary["mandi_name"],
                    "district": primary["district"] or district_clean,
                    "state": primary["state"] or state_clean or "India",
                    "arrival_date": primary.get("arrival_date", ""),
                    "min_price_per_kg": Decimal(primary["min_price_per_kg"]),
                    "modal_price_per_kg": Decimal(primary["modal_price_per_kg"]),
                    "max_price_per_kg": Decimal(primary["max_price_per_kg"]),
                    "min_price_per_quintal": Decimal(primary["min_price_per_quintal"]),
                    "modal_price_per_quintal": Decimal(primary["modal_price_per_quintal"]),
                    "max_price_per_quintal": Decimal(primary["max_price_per_quintal"]),
                    "source_name": res["source_name"],
                    "data_status": res["data_status"],
                    "is_sample_data": False,
                    "is_cached": res["is_cached"],
                    "recorded_at": primary["recorded_at"],
                    "nearby_mandis": records[:8],
                    "summary": res["summary"],
                    "error": res.get("error"),
                }
            if res.get("data_status") in ("api_unavailable", "rate_limited", "auth_error"):
                break

        # Key configured, but upstream had 0 records or was unavailable
        return {
            "crop_name": crop_clean,
            "variety": "",
            "grade": "",
            "mandi_name": "No Matching Live Mandi Record",
            "district": district_clean or "All Districts",
            "state": state_clean or "India",
            "arrival_date": "",
            "min_price_per_kg": None,
            "modal_price_per_kg": None,
            "max_price_per_kg": None,
            "source_name": (last_response or {}).get("source_name", "AGMARKNET / data.gov.in"),
            "data_status": (last_response or {}).get("data_status", "empty"),
            "is_sample_data": False,
            "is_cached": False,
            "recorded_at": (last_response or {}).get("checked_at") or timezone.now().isoformat(),
            "nearby_mandis": [],
            "summary": _build_summary([]),
            "error": (last_response or {}).get("error")
            or f"No live AGMARKNET price records found for '{crop_clean}'.",
        }

    # Unconfigured key -> clearly labelled Sample Reference Dataset
    ensure_sample_market_prices()
    qs = MarketPrice.objects.filter(is_sample_data=True, crop_name__icontains=crop_clean)
    if district_clean:
        district_match = qs.filter(district__icontains=district_clean).first()
        qs_pick = district_match or qs.first()
    else:
        qs_pick = qs.first()

    if qs_pick:
        nearby = [_db_record_to_dict(row, is_cached=False) for row in qs[:5]]
        return {
            "crop_name": qs_pick.crop_name,
            "variety": qs_pick.variety,
            "grade": qs_pick.grade,
            "mandi_name": qs_pick.mandi_name,
            "district": qs_pick.district,
            "state": qs_pick.state,
            "arrival_date": qs_pick.arrival_date.isoformat() if qs_pick.arrival_date else "",
            "min_price_per_kg": qs_pick.min_price_per_kg,
            "modal_price_per_kg": qs_pick.modal_price_per_kg,
            "max_price_per_kg": qs_pick.max_price_per_kg,
            "source_name": qs_pick.source_name,
            "data_status": "sample_demo",
            "is_sample_data": True,
            "is_cached": False,
            "recorded_at": qs_pick.recorded_at.isoformat(),
            "nearby_mandis": nearby,
            "summary": _build_summary(nearby),
            "error": None,
        }

    return {
        "crop_name": crop_clean,
        "variety": "",
        "grade": "",
        "mandi_name": "Regional Reference Estimate (Sample)",
        "district": district_clean or "Statewide",
        "state": state_clean or "India",
        "arrival_date": "",
        "min_price_per_kg": Decimal("18.00"),
        "modal_price_per_kg": Decimal("24.00"),
        "max_price_per_kg": Decimal("32.00"),
        "source_name": "Sample Reference Benchmark (No crop-specific mandi feed available)",
        "data_status": "sample_demo",
        "is_sample_data": True,
        "is_cached": False,
        "recorded_at": timezone.now().isoformat(),
        "nearby_mandis": [],
        "summary": _build_summary([]),
        "error": None,
    }
