import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Gavel, IndianRupee, ShoppingBag, Sparkles, Trophy } from "lucide-react";
import { api } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { UrgencyBadge } from "@/components/shared/UrgencyBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { formatDateTime, formatINR } from "@/lib/utils";
import type { StockListing } from "@/types";

interface BuyerRecommendation {
  match_score: number;
  reasons: string[];
  listing: StockListing;
}

interface BuyerAuctionOpportunity {
  auction_id: number;
  stock_listing_id: number;
  crop_name: string;
  quantity_in_kg: string;
  district: string;
  state: string;
  status: string;
  status_display: string;
  starting_bid_per_kg: string;
  current_highest_bid_per_kg: string | null;
  registration_deadline: string | null;
  end_time: string;
  is_registered: boolean;
  urgency_level: string | null;
  unsold_risk_score: number | null;
  is_preferred_crop: boolean;
}

export function BuyerDashboardPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["buyer-dashboard"],
    queryFn: async () => (await api.get("/dashboard/buyer/")).data,
  });

  const { data: recs } = useQuery({
    queryKey: ["buyer-recommendations"],
    queryFn: async () =>
      (await api.get<BuyerRecommendation[]>("/marketplace/recommendations/"))
        .data,
  });

  const s = data?.summary;

  return (
    <AppShell
      title="Buyer Procurement Dashboard"
      subtitle="Track live bids, won auctions, purchase orders, and AI-matched farm lots"
      actions={
        <Link to="/buyer/marketplace">
          <Button size="sm">Explore Marketplace</Button>
        </Link>
      }
    >
      {isLoading ? (
        <LoadingState message="Loading procurement dashboard..." />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">Total Bids Placed</span>
                  <Gavel className="h-4 w-4 text-brand-green" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-brand-forest">
                  {s.total_bids_placed}
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  Active auctions: {s.active_auctions_participating}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">Won Auctions</span>
                  <Trophy className="h-4 w-4 text-brand-warning" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-brand-forest">
                  {s.won_auctions_count}
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  Active orders: {s.active_orders}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">Procured Volume</span>
                  <ShoppingBag className="h-4 w-4 text-brand-green" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-brand-text">
                  {Number(s.total_procured_kg).toLocaleString()} kg
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  Verified auction orders
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">Total Spend</span>
                  <IndianRupee className="h-4 w-4 text-brand-forest" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-brand-forest">
                  {formatINR(s.total_purchase_spend)}
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  Direct farm-gate procurement
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Procurement Spend by Crop (₹)</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {data?.charts?.spend_by_crop?.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.charts.spend_by_crop}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E3" />
                      <XAxis dataKey="crop" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="spend" fill="#16A34A" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="pt-20 text-center text-sm text-brand-muted">
                    Win auctions to visualize crop procurement spend.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-brand-green" />
                  Smart Matched Farm Stock for You
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {!recs?.length ? (
                  <p className="text-sm text-brand-muted">
                    Update your preferred crops or buyer requirements to see
                    personalized matches.
                  </p>
                ) : (
                  recs.slice(0, 4).map((rec) => (
                    <div
                      key={rec.listing.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8E3] bg-brand-cream/50 p-3.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-brand-forest">
                            {rec.listing.crop_name} ({rec.listing.quantity_in_kg}{" "}
                            kg)
                          </span>
                          <Badge variant="lime">{rec.match_score}% Match</Badge>
                          <UrgencyBadge
                            level={rec.listing.latest_analysis?.urgency_level}
                          />
                        </div>
                        <p className="text-xs text-brand-muted">
                          {rec.listing.district}, {rec.listing.state} • Asking{" "}
                          {formatINR(rec.listing.expected_price_per_kg)}/kg
                        </p>
                        <p className="text-[11px] text-brand-muted">
                          {rec.reasons.join(" • ")}
                        </p>
                      </div>
                      <Link
                        to={
                          rec.listing.active_auction_id
                            ? `/auctions/${rec.listing.active_auction_id}`
                            : `/stock/${rec.listing.id}`
                        }
                      >
                        <Button size="sm" variant="outline">
                          {rec.listing.active_auction_id
                            ? "Bid Now"
                            : "Inspect"}
                        </Button>
                      </Link>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {(data?.auction_opportunities?.length ?? 0) > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Gavel className="h-5 w-5 text-brand-green" />
                  Relevant Live &amp; Scheduled Auction Opportunities
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {(data.auction_opportunities as BuyerAuctionOpportunity[]).map((opp) => (
                  <div
                    key={opp.auction_id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#E2E8E3] bg-brand-cream/40 p-4 text-xs"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={opp.status === "live" ? "green" : "info"}>
                          {opp.status_display}
                        </Badge>
                        <UrgencyBadge level={opp.urgency_level} />
                        {opp.is_registered && <Badge variant="lime">Registered</Badge>}
                      </div>
                      <p className="font-display text-base font-bold text-brand-forest">
                        {opp.crop_name} ({opp.quantity_in_kg} kg)
                      </p>
                      <p className="text-brand-muted">
                        {opp.district}, {opp.state} •{" "}
                        {opp.current_highest_bid_per_kg
                          ? `Highest: ${formatINR(opp.current_highest_bid_per_kg)}/kg`
                          : `Starts: ${formatINR(opp.starting_bid_per_kg)}/kg`}
                      </p>
                      {opp.registration_deadline && (
                        <p className="text-[11px] text-brand-muted">
                          Reg. Deadline: {formatDateTime(opp.registration_deadline)}
                        </p>
                      )}
                    </div>
                    <Link to={`/auctions/${opp.auction_id}`}>
                      <Button size="sm" variant={opp.is_registered ? "outline" : "default"} className="w-full">
                        {opp.is_registered ? "Enter Auction & Bid" : "Register & Bid"}
                      </Button>
                    </Link>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </AppShell>
  );
}
