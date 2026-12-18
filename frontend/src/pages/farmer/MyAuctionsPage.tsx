import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Gavel } from "lucide-react";
import { api } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/shared/UrgencyBadge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { EmptyState, ErrorState, LoadingState, Pagination } from "@/components/ui/States";
import { formatCountdown, formatINR } from "@/lib/utils";
import type { Auction, PaginatedResponse } from "@/types";

export function MyAuctionsPage() {
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["farmer-auctions", page],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<Auction>>("/auctions/", {
          params: { mine: "true", page },
        })
      ).data,
  });

  return (
    <AppShell
      title="Live Auctions"
      subtitle="Check buyer offers, countdown timers, and accept the best price"
    >
      {isLoading ? (
        <LoadingState message="Loading your auctions..." />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.results?.length ? (
        <EmptyState
          icon={<Gavel className="h-6 w-6" />}
          title="No auctions created yet"
          description="Open any active stock listing and click 'Launch Auction' to invite competing bulk buyers."
          action={
            <Link to="/farmer/stock">
              <Button>Go to My Stock</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            {data.results.map((auc) => {
              const cd = formatCountdown(auc.end_time);
              return (
                <Card key={auc.id}>
                  <CardContent className="space-y-3 p-5">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge status={auc.status} />
                      <span className="text-xs font-semibold text-brand-muted">
                        {auc.status === "live"
                          ? `Ends in ${cd.label}`
                          : auc.status_display}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-brand-forest">
                      #{auc.id} {auc.stock_summary.crop_name} (
                      {auc.stock_summary.quantity_in_kg} kg)
                    </h3>
                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-brand-cream/70 p-3 text-xs">
                      <div>
                        <span className="text-brand-muted">Highest Bid</span>
                        <p className="font-bold text-brand-forest">
                          {auc.current_highest_bid_per_kg
                            ? `${formatINR(auc.current_highest_bid_per_kg)}/kg`
                            : "—"}
                        </p>
                      </div>
                      <div>
                        <span className="text-brand-muted">Reserve</span>
                        <p className="font-semibold">
                          {formatINR(auc.minimum_acceptable_bid_per_kg)}/kg
                        </p>
                      </div>
                      <div>
                        <span className="text-brand-muted">Bids</span>
                        <p className="font-semibold">{auc.bid_count}</p>
                      </div>
                    </div>
                    <Link to={`/auctions/${auc.id}`} className="block">
                      <Button variant="outline" size="sm" className="w-full">
                        Manage &amp; Inspect Bids
                      </Button>
                    </Link>
                  </CardContent>
                </Card>
              );
            })}
          </div>
          <Pagination
            page={page}
            totalCount={data.count}
            onPageChange={setPage}
          />
        </div>
      )}
    </AppShell>
  );
}
