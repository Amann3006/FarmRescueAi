import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { MandiMarketDashboard } from "./MandiMarketDashboard";
import { api } from "@/services/api";

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = globalThis.ResizeObserver || ResizeObserverStub;

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({
    user: {
      id: 1,
      email: "farmer@farmrescue.demo",
      full_name: "Ramesh Patil",
      phone: "+91 9823011223",
      role: "farmer",
      is_verified: true,
      is_suspended: false,
      created_at: "2026-12-01T00:00:00Z",
      farmer_profile: {
        id: 1,
        village: "Niphad",
        taluka: "Niphad",
        district: "Nashik",
        state: "Maharashtra",
        pincode: "422303",
        kisan_id: "",
        preferred_language: "en",
        bio: "",
        payout_upi_or_bank: "",
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      },
    },
  }),
}));

vi.mock("@/services/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("MandiMarketDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders live AGMARKNET mandi prices, comparison table, and unsold-risk scope disclaimer", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        results: [
          {
            crop_name: "Onion",
            variety: "Red",
            grade: "FAQ",
            mandi_name: "Lasalgaon APMC",
            district: "Nashik",
            state: "Maharashtra",
            arrival_date: "2026-12-15",
            min_price_per_kg: "18.00",
            modal_price_per_kg: "24.00",
            max_price_per_kg: "30.00",
            min_price_per_quintal: "1800.00",
            modal_price_per_quintal: "2400.00",
            max_price_per_quintal: "3000.00",
            source_name: "AGMARKNET / data.gov.in (Daily Mandi Feed)",
            is_sample_data: false,
            is_cached: false,
            recorded_at: "2026-12-15T07:00:56Z",
          },
        ],
        total: 1,
        data_status: "live",
        is_sample_data: false,
        is_cached: false,
        source_name: "AGMARKNET / data.gov.in (Daily Mandi Feed)",
        last_updated: "2026-12-15T07:00:56Z",
        checked_at: "2026-12-15T07:01:00Z",
        summary: {
          count: 1,
          markets_count: 1,
          states_count: 1,
          avg_min_price_per_kg: "18.00",
          avg_modal_price_per_kg: "24.00",
          avg_max_price_per_kg: "30.00",
          lowest_modal_price_per_kg: "24.00",
          highest_modal_price_per_kg: "24.00",
        },
        available_filters: {
          commodities: ["Onion"],
          states: ["Maharashtra"],
          districts: ["Nashik"],
          markets: ["Lasalgaon APMC"],
        },
        notice: "Live official mandi prices from AGMARKNET (data.gov.in).",
        error: null,
      },
    });

    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        crop_name: "Onion",
        location: { district: "Nashik", state: "Maharashtra", market: "" },
        government_market_data: {
          available: true,
          matched_mandi: { modal_price_per_kg: "24.00" },
          nearby_mandis: [],
          reference_min_price_per_kg: "18.00",
          reference_modal_price_per_kg: "24.00",
          reference_max_price_per_kg: "30.00",
          mandis_compared: 1,
          source_name: "AGMARKNET / data.gov.in (Daily Mandi Feed)",
          data_status: "live",
          is_sample_data: false,
          is_cached: false,
          last_updated: "2026-12-15T07:00:56Z",
          error: null,
        },
        price_trend: {
          crop_name: "Onion",
          has_historical_data: true,
          data_status: "live",
          is_sample_data: false,
          source_name: "AGMARKNET",
          last_updated: "2026-12-15T07:00:56Z",
          trend: {
            direction: "rising",
            pct_change: 12.5,
            data_points: 2,
            start_date: "2026-12-10",
            end_date: "2026-12-15",
            start_modal_per_kg: 21.33,
            end_modal_per_kg: 24.0,
            volatility_pct: 11.8,
          },
          series: [
            {
              date: "2026-12-10",
              label: "10 Dec",
              min_price_per_kg: 16,
              modal_price_per_kg: 21.33,
              max_price_per_kg: 26,
              markets_reporting: 1,
              records_count: 1,
            },
            {
              date: "2026-12-15",
              label: "15 Dec",
              min_price_per_kg: 18,
              modal_price_per_kg: 24,
              max_price_per_kg: 30,
              markets_reporting: 1,
              records_count: 1,
            },
          ],
          notice: "Aggregated 2 arrival dates.",
          error: null,
        },
        ai_recommendation: {
          is_estimate: true,
          analysis_source: "algorithmic_rule_based",
          reference_price_per_kg: "24.00",
          suggested_min_price_per_kg: "18.00",
          suggested_modal_price_per_kg: "24.00",
          suggested_max_price_per_kg: "30.00",
          suggested_starting_auction_price_per_kg: "22.56",
          explanation: "Based on Lasalgaon APMC.",
        },
        farmer_price_comparison: {
          expected_price_per_kg: null,
          pct_diff_vs_mandi_modal: null,
          status: "not_provided",
          summary: "Enter an expected selling price to compare.",
        },
        unsold_risk_signals: {
          price_competitiveness_risk: "unknown",
          market_volatility: "low",
          price_spread_pct: 50,
          trend_signal: "favorable",
          mandi_coverage_count: 1,
          prediction_scope_note:
            "Mandi price levels and trends alone do NOT predict whether a crop lot will remain unsold.",
        },
        insights: ["Nearby mandi modal prices range around ₹24.00/kg."],
        disclaimer: "Actual mandi prices come from AGMARKNET.",
        analyzed_at: "2026-12-15T07:01:00Z",
      },
    });

    renderWithQuery(<MandiMarketDashboard initialCrop="Onion" />);

    await waitFor(() => {
      expect(screen.getByText("Lasalgaon APMC")).toBeInTheDocument();
    });
    expect(screen.getByText(/Live AGMARKNET Feed/i)).toBeInTheDocument();
    expect(screen.getByText(/Mandi price levels and trends alone do NOT predict/i)).toBeInTheDocument();
  });

  it("displays honest API unavailable error state without fake prices", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        results: [],
        total: 0,
        data_status: "api_unavailable",
        is_sample_data: false,
        is_cached: false,
        source_name: "AGMARKNET / data.gov.in (Unavailable)",
        last_updated: null,
        checked_at: "2026-12-15T07:01:00Z",
        summary: {
          count: 0,
          markets_count: 0,
          states_count: 0,
          avg_min_price_per_kg: null,
          avg_modal_price_per_kg: null,
          avg_max_price_per_kg: null,
          lowest_modal_price_per_kg: null,
          highest_modal_price_per_kg: null,
        },
        available_filters: { commodities: [], states: [], districts: [], markets: [] },
        notice: "Live government market prices are temporarily unavailable.",
        error: "Government market API rate limit exceeded.",
      },
    });

    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        crop_name: "Tomato",
        location: { district: "Nashik", state: "Maharashtra", market: "" },
        government_market_data: {
          available: false,
          matched_mandi: null,
          nearby_mandis: [],
          reference_min_price_per_kg: null,
          reference_modal_price_per_kg: null,
          reference_max_price_per_kg: null,
          mandis_compared: 0,
          source_name: "AGMARKNET / data.gov.in (Unavailable)",
          data_status: "api_unavailable",
          is_sample_data: false,
          is_cached: false,
          last_updated: null,
          error: "Government market API rate limit exceeded.",
        },
        price_trend: {
          crop_name: "Tomato",
          has_historical_data: false,
          data_status: "api_unavailable",
          is_sample_data: false,
          source_name: "AGMARKNET",
          last_updated: null,
          trend: {
            direction: "insufficient_data",
            pct_change: null,
            data_points: 0,
            start_date: null,
            end_date: null,
            start_modal_per_kg: null,
            end_modal_per_kg: null,
            volatility_pct: null,
          },
          series: [],
          notice: "Unavailable",
          error: "Rate limited",
        },
        ai_recommendation: {
          is_estimate: true,
          analysis_source: "unavailable",
          reference_price_per_kg: null,
          suggested_min_price_per_kg: null,
          suggested_modal_price_per_kg: null,
          suggested_max_price_per_kg: null,
          suggested_starting_auction_price_per_kg: null,
          explanation: "Unavailable",
        },
        farmer_price_comparison: {
          expected_price_per_kg: null,
          pct_diff_vs_mandi_modal: null,
          status: "no_benchmark",
          summary: "Unavailable",
        },
        unsold_risk_signals: {
          price_competitiveness_risk: "unknown",
          market_volatility: "unknown",
          price_spread_pct: null,
          trend_signal: "unknown",
          mandi_coverage_count: 0,
          prediction_scope_note: "Unavailable",
        },
        insights: [],
        disclaimer: "Unavailable",
        analyzed_at: "2026-12-15T07:01:00Z",
      },
    });

    renderWithQuery(<MandiMarketDashboard initialCrop="Tomato" />);

    await waitFor(() => {
      expect(
        screen.getByText(/AGMARKNET Government API Temporarily Unavailable/i)
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/Government market API rate limit exceeded/i)).toBeInTheDocument();
  });
});
