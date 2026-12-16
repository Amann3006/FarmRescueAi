import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FarmerDashboardPage } from "./FarmerDashboardPage";
import { api } from "@/services/api";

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
    logout: vi.fn(),
  }),
}));

vi.mock("@/services/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe("FarmerDashboardPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("answers farm status, next steps, and quick actions cleanly", async () => {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url.startsWith("/notifications/")) {
        return Promise.resolve({ data: { count: 2, results: [] } });
      }
      if (url.startsWith("/dashboard/farmer/")) {
        return Promise.resolve({
          data: {
            summary: {
              total_listings: 2,
              active_listings: 2,
              high_risk_stock: 1,
              auctions_in_progress: 1,
              sold_stock_count: 1,
              total_listed_kg: "3400",
              total_quantity_rescued_kg: "1200",
              actual_gross_revenue: "42000.00",
              actual_net_earnings: "39800.00",
              estimated_pipeline_revenue: "50000.00",
              pending_transactions: 1,
            },
            charts: {
              stock_by_crop: [{ crop: "Tomato", kg: 2400, lots: 1 }],
            },
          },
        });
      }
      if (url.startsWith("/stock/")) {
        return Promise.resolve({
          data: {
            count: 1,
            results: [
              {
                id: 10,
                crop_name: "Tomato",
                quantity: "2400",
                unit: "kg",
                quantity_in_kg: "2400",
                expected_price_per_kg: "18.50",
                status: "active",
                latest_analysis: { urgency_level: "high" },
              },
            ],
          },
        });
      }
      if (url.startsWith("/ai/market-prices/")) {
        return Promise.resolve({
          data: {
            results: [
              {
                crop_name: "Tomato",
                mandi_name: "Lasalgaon APMC",
                district: "Nashik",
                state: "Maharashtra",
                arrival_date: "2026-12-15",
                min_price_per_kg: "14.00",
                modal_price_per_kg: "19.00",
                max_price_per_kg: "24.00",
                source_name: "AGMARKNET",
                is_sample_data: false,
                recorded_at: "2026-12-15T07:00:00Z",
              },
            ],
            data_status: "live",
            is_sample_data: false,
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <FarmerDashboardPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Namaste, Ramesh/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/1 harvest lot\(s\) need quick selling/i)).toBeInTheDocument();
    expect(screen.getByText(/Lasalgaon APMC/i)).toBeInTheDocument();
    expect(screen.getByText(/Sell Harvest/i)).toBeInTheDocument();
  });
});
