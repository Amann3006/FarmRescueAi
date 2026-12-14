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
import { Gavel, IndianRupee, Package, ShieldAlert, Users } from "lucide-react";
import { api } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { formatINR } from "@/lib/utils";

export function AdminDashboardPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: async () => (await api.get("/dashboard/admin/")).data,
  });

  const s = data?.summary;

  return (
    <AppShell
      title="Platform Administration"
      subtitle="Monitor platform liquidity, rescued agricultural volume, active auctions, and moderation alerts"
    >
      {isLoading ? (
        <LoadingState message="Loading platform metrics..." />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">Registered Users</span>
                  <Users className="h-4 w-4 text-brand-forest" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-brand-forest">
                  {s.total_users}
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  {s.farmers_count} Farmers • {s.buyers_count} Buyers •{" "}
                  {s.suspended_users} Suspended
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">
                    Listings &amp; Auctions
                  </span>
                  <Package className="h-4 w-4 text-brand-green" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-brand-text">
                  {s.active_listings} Active
                </p>
                <p className="mt-1 flex items-center gap-1 text-xs text-brand-muted">
                  <Gavel className="h-3.5 w-3.5 text-brand-green" />
                  {s.live_auctions} live / {s.total_auctions} total auctions
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">
                    Produce Sold &amp; GMV
                  </span>
                  <IndianRupee className="h-4 w-4 text-brand-forest" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-brand-forest">
                  {formatINR(s.total_gmv)}
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  {Number(s.total_quantity_sold_kg).toLocaleString()} kg across{" "}
                  {s.total_transactions} txn(s)
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">
                    Est. Fee &amp; Moderation
                  </span>
                  <ShieldAlert className="h-4 w-4 text-brand-warning" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-brand-text">
                  {formatINR(s.estimated_platform_revenue)}
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  Fee {s.platform_fee_percent}% • {s.flagged_listings} flagged
                  listing(s)
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Listed Volume by Crop (kg)</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.charts?.crop_breakdown || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E3" />
                    <XAxis dataKey="crop" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="kg" fill="#14532D" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Platform Urgency Distribution</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.charts?.urgency_distribution || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E3" />
                    <XAxis dataKey="level" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </AppShell>
  );
}
