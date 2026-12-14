from decimal import Decimal
import logging
from typing import Any

import requests
from django.conf import settings
from django.utils import timezone

from apps.ai_engine.models import MarketPrice

logger = logging.getLogger(__name__)

# Baseline sample Indian mandi reference prices (₹/kg) used ONLY when live Agmarknet/e-NAM APIs are unavailable.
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


def ensure_sample_market_prices():
    """Populate clearly labelled sample mandi reference data if table is empty."""
    if MarketPrice.objects.exists():
        return
    now = timezone.now()
    objs = [
        MarketPrice(
            crop_name=item["crop_name"],
            mandi_name=item["mandi_name"],
            district=item["district"],
            state=item["state"],
            min_price_per_kg=item["min_price_per_kg"],
            modal_price_per_kg=item["modal_price_per_kg"],
            max_price_per_kg=item["max_price_per_kg"],
            source_name="Sample Reference Mandi Dataset (Demo — Not Live Feed)",
            is_sample_data=True,
            recorded_at=now,
        )
        for item in SAMPLE_MANDI_BASELINE
    ]
    MarketPrice.objects.bulk_create(objs)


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


def get_market_reference(crop_name: str, district: str = "") -> dict[str, Any]:
    """
    Market data provider abstraction.
    Checks Agmarknet data.gov.in API if AGMARKNET_API_KEY is configured,
    otherwise returns clearly labelled sample mandi reference data.
    """
    ensure_sample_market_prices()
    agmarknet_key = getattr(settings, "AGMARKNET_API_KEY", "")
    if agmarknet_key:
        try:
            resp = requests.get(
                "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070",
                params={
                    "api-key": agmarknet_key,
                    "format": "json",
                    "limit": 5,
                    "filters[commodity]": crop_name,
                },
                timeout=5,
            )
            if resp.status_code == 200:
                records = resp.json().get("records") or []
                if records:
                    rec = records[0]
                    # Agmarknet returns ₹/Quintal (100 kg)
                    modal_q = Decimal(str(rec.get("modal_price") or 0))
                    min_q = Decimal(str(rec.get("min_price") or modal_q))
                    max_q = Decimal(str(rec.get("max_price") or modal_q))
                    if modal_q > 0:
                        return {
                            "crop_name": crop_name,
                            "mandi_name": rec.get("market", "Agmarknet Mandi"),
                            "district": rec.get("district", district),
                            "state": rec.get("state", "India"),
                            "min_price_per_kg": (min_q / 100).quantize(Decimal("0.01")),
                            "modal_price_per_kg": (modal_q / 100).quantize(Decimal("0.01")),
                            "max_price_per_kg": (max_q / 100).quantize(Decimal("0.01")),
                            "source_name": "Agmarknet / data.gov.in Live Feed",
                            "is_sample_data": False,
                            "recorded_at": timezone.now().isoformat(),
                        }
        except Exception as exc:
            logger.warning("Agmarknet lookup failed, falling back to sample dataset: %s", exc)

    qs = MarketPrice.objects.filter(crop_name__icontains=crop_name.strip())
    if district:
        district_match = qs.filter(district__icontains=district.strip()).first()
        if district_match:
            qs_pick = district_match
        else:
            qs_pick = qs.first()
    else:
        qs_pick = qs.first()

    if qs_pick:
        return {
            "crop_name": qs_pick.crop_name,
            "mandi_name": qs_pick.mandi_name,
            "district": qs_pick.district,
            "state": qs_pick.state,
            "min_price_per_kg": qs_pick.min_price_per_kg,
            "modal_price_per_kg": qs_pick.modal_price_per_kg,
            "max_price_per_kg": qs_pick.max_price_per_kg,
            "source_name": qs_pick.source_name,
            "is_sample_data": qs_pick.is_sample_data,
            "recorded_at": qs_pick.recorded_at.isoformat(),
        }

    return {
        "crop_name": crop_name,
        "mandi_name": "Regional Reference Estimate",
        "district": district or "Statewide",
        "state": "India",
        "min_price_per_kg": Decimal("18.00"),
        "modal_price_per_kg": Decimal("24.00"),
        "max_price_per_kg": Decimal("32.00"),
        "source_name": "Sample Reference Benchmark (No crop-specific mandi feed available)",
        "is_sample_data": True,
        "recorded_at": timezone.now().isoformat(),
    }
