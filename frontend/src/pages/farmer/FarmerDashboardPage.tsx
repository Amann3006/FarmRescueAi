import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  BotMessageSquare,
  CheckCircle2,
  Gavel,
  IndianRupee,
  MapPin,
  Package,
  PlusCircle,
  Sparkles,
  TrendingUp,
  Truck,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge, UrgencyBadge } from "@/components/shared/UrgencyBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { formatDate, formatINR } from "@/lib/utils";
import type { MarketPricesResponse, PaginatedResponse, StockListing } from "@/types";

interface FarmerSummary {
  total_listings: number;
  active_listings: number;
  high_risk_stock: number;
  auctions_in_progress: number;
  sold_stock_count: number;
  total_listed_kg: string;
  total_quantity_rescued_kg: string;
  actual_gross_revenue: string;
  actual_net_earnings: string;
  estimated_pipeline_revenue: string;
  pending_transactions: number;
}

interface RescueOpportunity {
  listing_id: number;
  crop_name: string;
  quantity: string;
  unit: string;
  quantity_in_kg: string;
  status: string;
  urgency_level: "low" | "moderate" | "high" | "critical";
  urgency_score: number;
  unsold_risk_level: "low" | "moderate" | "high" | "critical";
  unsold_risk_score: number;
  recommended_action: string;
  recommended_action_label: string;
  active_auction_id: number | null;
}

export function FarmerDashboardPage() {
  const { user } = useAuth();
  const firstName = user?.full_name?.split(" ")[0] || "Farmer";
  const farmerDistrict = user?.farmer_profile?.district || "";
  const farmerState = user?.farmer_profile?.state || "";

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["farmer-dashboard"],
    queryFn: async () =>
      (
        await api.get<{
          summary: FarmerSummary;
          rescue_opportunities?: RescueOpportunity[];
          charts: { stock_by_crop: { crop: string; kg: number; lots: number }[] };
        }>("/dashboard/farmer/")
      ).data,
  });

  const { data: myStock } = useQuery({
    queryKey: ["farmer-dashboard-stock"],
    queryFn: async () =>
      (await api.get<PaginatedResponse<StockListing>>("/stock/?mine=true")).data,
  });

  const primaryCrop =
    myStock?.results?.[0]?.crop_name ||
    data?.charts?.stock_by_crop?.[0]?.crop ||
    "Tomato";

  const { data: mandiSnapshot } = useQuery({
    queryKey: ["farmer-dashboard-mandi", primaryCrop, farmerState, farmerDistrict],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        crop: primaryCrop,
        limit: 5,
      };
      if (farmerState) params.state = farmerState;
      if (farmerDistrict) params.district = farmerDistrict;
      return (
        await api.get<MarketPricesResponse>("/ai/market-prices/", { params })
      ).data;
    },
  });

  const s = data?.summary;
  const activeLots = (myStock?.results || []).filter(
    (lot) => lot.status === "active" || lot.status === "under_auction" || lot.status === "draft"
  );

  // Build plain-English action recommendations from real backend state
  const recommendations: {
    id: string;
    tone: "urgent" | "active" | "good";
    title: string;
    detail: string;
    to: string;
    cta: string;
  }[] = [];

  if (s) {
    if (s.high_risk_stock > 0) {
      recommendations.push({
        id: "urgent-lots",
        tone: "urgent",
        title: `${s.high_risk_stock} harvest lot(s) need quick selling`,
        detail:
          "Freshness risk is high. Open AI Helper or start a quick buyer auction to avoid spoilage.",
        to: "/farmer/ai-analysis",
        cta: "Open AI Helper",
      });
    }
    if (s.auctions_in_progress > 0) {
      recommendations.push({
        id: "live-auctions",
        tone: "active",
        title: `${s.auctions_in_progress} live auction(s) receiving buyer bids`,
        detail:
          "Check current highest offers and accept a bid when you are happy with the price.",
        to: "/farmer/auctions",
        cta: "View Buyer Bids",
      });
    }
    if (s.pending_transactions > 0) {
      recommendations.push({
        id: "pending-orders",
        tone: "active",
        title: `${s.pending_transactions} sale(s) awaiting pickup or delivery update`,
        detail:
          "Add transporter details or confirm dispatch so your sale completes smoothly.",
        to: "/farmer/transactions",
        cta: "Update Pickup",
      });
    }
    if (s.total_listings === 0) {
      recommendations.push({
        id: "first-listing",
        tone: "good",
        title: "List your first harvested crop",
        detail:
          "Enter your crop, weight, and location to see today's mandi rate and connect with bulk buyers.",
        to: "/farmer/add-stock",
        cta: "List a Crop",
      });
    }
  }

  const topMandi = mandiSnapshot?.results?.[0];

  return (
    <AppShell
      title="Farm Home"
      subtitle="See what is happening on your farm and what to do next"
      actions={
        <Link to="/farmer/add-stock">
          <Button size="sm">
            <PlusCircle className="h-4 w-4" />
            Sell a Crop
          </Button>
        </Link>
      }
    >
      {isLoading ? (
        <LoadingState message="Loading your farm overview..." />
      ) : isError || !s ? (
        <ErrorState
          title="Could not load your farm overview"
          message="Please check your connection and try again."
          onRetry={() => refetch()}
        />
      ) : (
        <div className="space-y-6">
          {/* 1. Friendly Welcome Section */}
          <Card className="border-emerald-200/80 bg-gradient-to-br from-brand-cream via-white to-emerald-50/40">
            <CardContent className="flex flex-col justify-between gap-5 p-6 sm:flex-row sm:items-center">
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-green">
                  Welcome back{farmerDistrict ? ` • ${farmerDistrict}` : ""}
                </p>
                <h2 className="font-display text-2xl font-bold text-brand-forest sm:text-3xl">
                  Namaste, {firstName}
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-brand-muted sm:text-base">
                  {s.active_listings > 0
                    ? `You currently have ${s.active_listings} crop lot(s) listed and ${s.auctions_in_progress} live auction(s).${
                        s.high_risk_stock > 0
                          ? ` ${s.high_risk_stock} lot(s) should be sold soon to prevent spoilage.`
                          : " Everything looks healthy today."
                      }`
                    : "Ready to sell your harvest directly to verified bulk buyers? Start by listing a crop or checking today's mandi price."}
                </p>
              </div>
              <div className="flex flex-col gap-2.5 sm:shrink-0 sm:flex-row">
                <Link to="/farmer/add-stock">
                  <Button size="lg" className="w-full sm:w-auto">
                    <PlusCircle className="h-5 w-5" />
                    List New Harvest
                  </Button>
                </Link>
                <Link to="/farmer/ai-analysis">
                  <Button variant="outline" size="lg" className="w-full sm:w-auto">
                    <BotMessageSquare className="h-5 w-5 text-brand-green" />
                    Ask AI Helper
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* 2. Large, Farmer-Friendly Quick Actions */}
          <div>
            <h2 className="mb-3 font-display text-lg font-bold text-brand-forest">
              What would you like to do?
            </h2>
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <Link to="/farmer/add-stock" className="group">
                <Card className="h-full transition hover:border-brand-forest/40 hover:shadow-md">
                  <CardContent className="flex items-start gap-3.5 p-5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-brand-forest">
                      <PlusCircle className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-brand-text group-hover:text-brand-forest">
                        Sell Harvest
                      </p>
                      <p className="mt-0.5 text-xs text-brand-muted">
                        List your crop in 4 simple steps
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </Link>

              <Link to="/farmer/market-prices" className="group">
                <Card className="h-full transition hover:border-brand-forest/40 hover:shadow-md">
                  <CardContent className="flex items-start gap-3.5 p-5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                      <TrendingUp className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-brand-text group-hover:text-brand-forest">
                        Check Mandi Prices
                      </p>
                      <p className="mt-0.5 text-xs text-brand-muted">
                        Compare today&apos;s government rates
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </Link>

              <Link to="/farmer/ai-analysis" className="group">
                <Card className="h-full transition hover:border-brand-forest/40 hover:shadow-md">
                  <CardContent className="flex items-start gap-3.5 p-5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-800">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-brand-text group-hover:text-brand-forest">
                        Ask AI Helper
                      </p>
                      <p className="mt-0.5 text-xs text-brand-muted">
                        Check spoilage risk &amp; fair price
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </Link>

              <Link to="/farmer/auctions" className="group">
                <Card className="h-full transition hover:border-brand-forest/40 hover:shadow-md">
                  <CardContent className="flex items-start gap-3.5 p-5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-brand-forest">
                      <Gavel className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-brand-text group-hover:text-brand-forest">
                        Buyer Bids ({s.auctions_in_progress})
                      </p>
                      <p className="mt-0.5 text-xs text-brand-muted">
                        Review offers &amp; accept winning bids
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </div>
          </div>

          {/* 3. Simple Farm Status Strip (3 clean visual indicators) */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-brand-muted">
                    My Active Harvest
                  </span>
                  <Package className="h-5 w-5 text-brand-green" />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-brand-forest">
                  {s.active_listings} {s.active_listings === 1 ? "Lot" : "Lots"}
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  {Number(s.total_quantity_rescued_kg).toLocaleString()} kg already sold •{" "}
                  {s.sold_stock_count} completed
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-brand-muted">
                    Freshness &amp; Urgency
                  </span>
                  <span
                    className={`h-3 w-3 rounded-full ${
                      s.high_risk_stock > 0 ? "bg-amber-500" : "bg-brand-green"
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-brand-text">
                  {s.high_risk_stock > 0
                    ? `${s.high_risk_stock} Urgent`
                    : "All Healthy"}
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  {s.high_risk_stock > 0
                    ? "Sell urgent crops quickly via auction"
                    : "No crops at immediate spoilage risk"}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-brand-muted">
                    Confirmed Earnings
                  </span>
                  <IndianRupee className="h-5 w-5 text-brand-forest" />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-brand-forest">
                  {formatINR(s.actual_net_earnings)}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-brand-muted">
                  <Truck className="h-3.5 w-3.5 text-brand-green" />
                  {s.pending_transactions} pending pickup / delivery
                </p>
              </CardContent>
            </Card>
          </div>

          {/* 4. Recommended Next Steps + Today's Mandi Rate */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Recommended Next Steps</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {recommendations.length === 0 ? (
                  <div className="flex items-center gap-3 rounded-xl bg-emerald-50/70 p-4 text-sm text-brand-forest">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-brand-green" />
                    <span>
                      You are all caught up! Check mandi prices or list your next harvest anytime.
                    </span>
                  </div>
                ) : (
                  recommendations.map((rec) => (
                    <div
                      key={rec.id}
                      className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                        rec.tone === "urgent"
                          ? "border-amber-200 bg-amber-50/70"
                          : "border-[#E3EAE5] bg-brand-cream/60"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {rec.tone === "urgent" ? (
                          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                        ) : (
                          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-green" />
                        )}
                        <div>
                          <p className="text-sm font-semibold text-brand-text">
                            {rec.title}
                          </p>
                          <p className="mt-0.5 text-xs text-brand-muted">
                            {rec.detail}
                          </p>
                        </div>
                      </div>
                      <Link to={rec.to} className="shrink-0">
                        <Button
                          size="sm"
                          variant={rec.tone === "urgent" ? "accent" : "outline"}
                          className="w-full sm:w-auto"
                        >
                          {rec.cta}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  ))
                )}

                {(data?.rescue_opportunities?.length ?? 0) > 0 && (
                  <div className="space-y-2 border-t border-[#E3EAE5] pt-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
                      AI Crop Rescue Triage (Heuristic Estimate)
                    </p>
                    {data?.rescue_opportunities?.slice(0, 3).map((opp) => (
                      <div
                        key={opp.listing_id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E3EAE5] bg-white p-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-brand-forest">
                              {opp.crop_name} ({opp.quantity} {opp.unit})
                            </span>
                            <UrgencyBadge level={opp.urgency_level} />
                            <Badge variant="neutral">
                              Unsold Risk: {opp.unsold_risk_score}/100
                            </Badge>
                          </div>
                          <p className="text-brand-muted">
                            Strategy: {opp.recommended_action_label}
                          </p>
                        </div>
                        <Link
                          to={
                            opp.active_auction_id
                              ? `/auctions/${opp.active_auction_id}`
                              : `/stock/${opp.listing_id}`
                          }
                        >
                          <Button size="sm" variant="outline">
                            {opp.active_auction_id ? "View Auction" : "Take Action"}
                          </Button>
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Compact Today's Mandi Snapshot */}
            <Card className="lg:col-span-5">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="text-base">
                  Today&apos;s Mandi Rate ({primaryCrop})
                </CardTitle>
                {mandiSnapshot && (
                  <Badge
                    variant={
                      mandiSnapshot.is_sample_data
                        ? "warning"
                        : mandiSnapshot.data_status === "api_unavailable" ||
                          mandiSnapshot.data_status === "rate_limited"
                        ? "danger"
                        : "green"
                    }
                  >
                    {mandiSnapshot.is_sample_data
                      ? "Sample Demo"
                      : mandiSnapshot.data_status === "api_unavailable" ||
                        mandiSnapshot.data_status === "rate_limited"
                      ? "Unavailable"
                      : "AGMARKNET"}
                  </Badge>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                {topMandi ? (
                  <div className="space-y-3">
                    <div className="rounded-xl bg-brand-cream/80 p-4">
                      <p className="flex items-center gap-1.5 text-xs font-medium text-brand-muted">
                        <MapPin className="h-3.5 w-3.5 text-brand-forest" />
                        {topMandi.mandi_name} ({topMandi.district}, {topMandi.state})
                      </p>
                      <p className="mt-1.5 font-display text-3xl font-bold text-brand-forest">
                        {formatINR(topMandi.modal_price_per_kg)}
                        <span className="text-sm font-normal text-brand-muted"> / kg</span>
                      </p>
                      <p className="mt-1 text-xs text-brand-muted">
                        Range: {formatINR(topMandi.min_price_per_kg)} –{" "}
                        {formatINR(topMandi.max_price_per_kg)}/kg
                        {topMandi.arrival_date
                          ? ` • ${formatDate(topMandi.arrival_date)}`
                          : ""}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="rounded-xl bg-stone-50 p-4 text-xs text-brand-muted">
                    {mandiSnapshot?.error ||
                      `No live mandi rate matched ${primaryCrop} in your district yet. Open Mandi Prices to search other markets.`}
                  </p>
                )}

                <Link to="/farmer/market-prices" className="block">
                  <Button variant="outline" className="w-full">
                    Compare All Mandis &amp; Trends
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </div>

          {/* 5. Active Harvest Lots Preview */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle>Your Active Harvest Lots</CardTitle>
              <Link to="/farmer/stock" className="text-xs font-semibold text-brand-forest hover:underline">
                View all →
              </Link>
            </CardHeader>
            <CardContent>
              {activeLots.length === 0 ? (
                <EmptyState
                  icon={<Package className="h-6 w-6" />}
                  title="No active crops listed yet"
                  description="Add your harvested produce to get AI spoilage advice and direct buyer offers."
                  action={
                    <Link to="/farmer/add-stock">
                      <Button>
                        <PlusCircle className="h-4 w-4" />
                        Add First Crop
                      </Button>
                    </Link>
                  }
                />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {activeLots.slice(0, 3).map((lot) => (
                    <Link
                      key={lot.id}
                      to={`/stock/${lot.id}`}
                      className="block rounded-xl border border-[#E3EAE5] bg-white p-4 transition hover:border-brand-forest/40 hover:shadow-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <StatusBadge status={lot.status} />
                        <UrgencyBadge level={lot.latest_analysis?.urgency_level} />
                      </div>
                      <h3 className="mt-2.5 font-display text-base font-bold text-brand-forest">
                        {lot.crop_name}
                      </h3>
                      <p className="text-xs text-brand-muted">
                        {lot.quantity} {lot.unit} ({lot.quantity_in_kg} kg) •{" "}
                        {formatINR(lot.expected_price_per_kg)}/kg
                      </p>
                      <p className="mt-2 text-xs font-semibold text-brand-green">
                        Open details &amp; offers →
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
