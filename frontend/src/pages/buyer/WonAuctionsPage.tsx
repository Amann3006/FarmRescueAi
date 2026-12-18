import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Trophy } from "lucide-react";
import { api } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/shared/UrgencyBadge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { formatINR } from "@/lib/utils";
import type { Auction, PaginatedResponse } from "@/types";

export function WonAuctionsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["buyer-won-auctions"],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<Auction>>(
          "/auctions/?won=true"
        )
      ).data,
  });

  return (
    <AppShell
      title="Won Auctions"
      subtitle="Auctions where farmers accepted your winning offer"
    >
      {isLoading ? (
        <LoadingState message="Loading won auctions..." />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.results?.length ? (
        <EmptyState
          icon={<Trophy className="h-6 w-6" />}
          title="No won auctions yet"
          description="Once a farmer accepts your bid, the auction and purchase order will appear here."
          action={
            <Link to="/buyer/marketplace">
              <Button>Browse Active Lots</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.results.map((auc) => (
            <Card key={auc.id}>
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <StatusBadge status={auc.status} />
                  <span className="text-xs text-brand-muted">
                    Auction #{auc.id}
                  </span>
                </div>
                <h3 className="font-display text-lg font-bold text-brand-forest">
                  {auc.stock_summary.crop_name} —{" "}
                  {auc.stock_summary.quantity_in_kg} kg
                </h3>
                <p className="text-xs text-brand-muted">
                  Winning Bid:{" "}
                  <strong className="text-brand-text">
                    {formatINR(
                      auc.winning_bid_amount_per_kg ||
                        auc.current_highest_bid_per_kg
                    )}
                    /kg
                  </strong>
                  {auc.winning_bid_total_amount
                    ? ` (Total ${formatINR(auc.winning_bid_total_amount)})`
                    : ""}{" "}
                  • Farmer: {auc.stock_summary.farmer_name}
                </p>
                <div className="flex gap-2">
                  <Link to="/buyer/purchases" className="flex-1">
                    <Button size="sm" className="w-full">
                      View Purchase Order
                    </Button>
                  </Link>
                  <Link to={`/auctions/${auc.id}`}>
                    <Button size="sm" variant="outline">
                      Ledger
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
