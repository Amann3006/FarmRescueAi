import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Gavel } from "lucide-react";
import { api } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/shared/UrgencyBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { formatDateTime, formatINR } from "@/lib/utils";

interface MyBidItem {
  id: number;
  auction: number;
  amount_per_kg: string;
  total_amount: string;
  is_winning: boolean;
  created_at: string;
  auction_status: string;
  current_highest_bid_per_kg: string;
  crop_name: string;
  quantity_in_kg: string;
}

export function MyBidsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["buyer-my-bids"],
    queryFn: async () => (await api.get<MyBidItem[]>("/auctions/my-bids/")).data,
  });

  return (
    <AppShell
      title="My Bids"
      subtitle="Monitor live auction rankings and update bids where outbid"
    >
      {isLoading ? (
        <LoadingState message="Loading your bid history..." />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.length ? (
        <EmptyState
          icon={<Gavel className="h-6 w-6" />}
          title="No bids placed yet"
          description="Explore active auctions in the marketplace to submit competitive bulk offers."
          action={
            <Link to="/buyer/marketplace">
              <Button>Explore Marketplace</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {data.map((b) => {
            const isLeading =
              Number(b.amount_per_kg) >= Number(b.current_highest_bid_per_kg);
            return (
              <Card key={b.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-base font-bold text-brand-forest">
                        Auction #{b.auction} — {b.crop_name} ({b.quantity_in_kg}{" "}
                        kg)
                      </h3>
                      <StatusBadge status={b.auction_status} />
                      {b.is_winning ? (
                        <Badge variant="green">Won</Badge>
                      ) : b.auction_status === "live" ? (
                        <Badge variant={isLeading ? "lime" : "warning"}>
                          {isLeading ? "Leading Bid" : "Outbid"}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-brand-muted">
                      Your Bid: <strong>{formatINR(b.amount_per_kg)}/kg</strong>{" "}
                      (Total {formatINR(b.total_amount)}) • Current Highest:{" "}
                      {formatINR(b.current_highest_bid_per_kg)}/kg •{" "}
                      {formatDateTime(b.created_at)}
                    </p>
                  </div>
                  <Link to={`/auctions/${b.auction}`}>
                    <Button variant="outline" size="sm">
                      Open Auction Room
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
