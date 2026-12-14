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
import { formatINR } from "@/lib/utils";
import type { StockListing } from "@/types";

interface BuyerRecommendation {
  match_score: number;
  reasons: string[];
  listing: StockListing;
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
        </div>
      )}
    </AppShell>
  );
}
