import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Gavel,
  IndianRupee,
  Package,
  PlusCircle,
  TrendingUp,
} from "lucide-react";
import { api } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { MandiMarketDashboard } from "@/components/market/MandiMarketDashboard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { formatINR } from "@/lib/utils";

const PIE_COLORS = ["#16A34A", "#0284C7", "#F59E0B", "#DC2626"];

export function FarmerDashboardPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["farmer-dashboard"],
    queryFn: async () => (await api.get("/dashboard/farmer/")).data,
  });

  const s = data?.summary;
  const charts = data?.charts;

  return (
    <AppShell
      title="Stock Rescue Dashboard"
      subtitle="Monitor perishable risk, active auctions, rescued volume, and verified net earnings"
      actions={
        <div className="flex flex-wrap gap-2">
          <Link to="/farmer/market-prices">
            <Button variant="outline" size="sm">
              <TrendingUp className="h-4 w-4" />
              Mandi Explorer
            </Button>
          </Link>
          <Link to="/farmer/add-stock">
            <Button size="sm">
              <PlusCircle className="h-4 w-4" />
              Add Stock
            </Button>
          </Link>
        </div>
      }
    >
      {isLoading ? (
        <LoadingState message="Loading farm rescue analytics..." />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <div className="space-y-6">
          {/* KPI Row */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">Actual Net Earnings</span>
                  <IndianRupee className="h-4 w-4 text-brand-green" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-brand-forest">
                  {formatINR(s.actual_net_earnings)}
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  Confirmed Gross: {formatINR(s.actual_gross_revenue)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">
                    Estimated Active Pipeline
                  </span>
                  <TrendingUp className="h-4 w-4 text-brand-forest" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-brand-text">
                  {formatINR(s.estimated_pipeline_revenue)}
                </p>
                <div className="mt-1">
                  <Badge variant="neutral">Unsold Estimate (Not Final)</Badge>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">
                    Produce Rescued / Listed
                  </span>
                  <Package className="h-4 w-4 text-brand-green" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-brand-forest">
                  {Number(s.total_quantity_rescued_kg).toLocaleString()} kg
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  Active lots: {s.active_listings} • Sold: {s.sold_stock_count}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">
                    High-Risk &amp; Live Auctions
                  </span>
                  <AlertTriangle className="h-4 w-4 text-brand-warning" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-brand-danger">
                  {s.high_risk_stock} Urgent
                </p>
                <p className="mt-1 flex items-center gap-1 text-xs text-brand-muted">
                  <Gavel className="h-3.5 w-3.5 text-brand-green" />
                  {s.auctions_in_progress} live auction(s) •{" "}
                  {s.pending_transactions} pending order(s)
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Stock Volume by Crop (kg)</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {charts?.stock_by_crop?.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.stock_by_crop}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E3" />
                      <XAxis dataKey="crop" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="kg" fill="#14532D" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="pt-20 text-center text-sm text-brand-muted">
                    Add stock listings to view crop breakdown.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Urgency Distribution</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={charts?.urgency_distribution || []}
                      dataKey="count"
                      nameKey="level"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={88}
                      label
                    >
                      {(charts?.urgency_distribution || []).map(
                        (_: unknown, idx: number) => (
                          <Cell
                            key={idx}
                            fill={PIE_COLORS[idx % PIE_COLORS.length]}
                          />
                        )
                      )}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Auction Bid Performance (₹/kg)</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {charts?.auction_performance?.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.auction_performance}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E3" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar
                        dataKey="starting_bid"
                        name="Starting ₹/kg"
                        fill="#94A3B8"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="highest_bid"
                        name="Highest Bid ₹/kg"
                        fill="#16A34A"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="pt-20 text-center text-sm text-brand-muted">
                    Launch an auction to compare starting vs winning bids.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Confirmed Sales Over Time (₹)</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {charts?.sales_over_time?.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.sales_over_time}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E3" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar
                        dataKey="gross"
                        name="Gross Sale ₹"
                        fill="#14532D"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="net"
                        name="Net Earnings ₹"
                        fill="#A3E635"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="pt-20 text-center text-sm text-brand-muted">
                    Accepted auction sales will appear here.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Integrated Indian Government Mandi Market Analysis */}
          <MandiMarketDashboard
            initialCrop={charts?.stock_by_crop?.[0]?.crop || "Tomato"}
          />
        </div>
      )}
    </AppShell>
  );
}
