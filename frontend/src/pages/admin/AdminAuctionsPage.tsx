import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/shared/UrgencyBadge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { formatDateTime, formatINR } from "@/lib/utils";
import type { Auction, TransactionRecord } from "@/types";

export function AdminAuctionsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-auctions"],
    queryFn: async () =>
      (await api.get<Auction[]>("/dashboard/admin/auctions/")).data,
  });

  return (
    <AppShell
      title="Auction Monitoring"
      subtitle="Audit live, closed, and accepted auctions across the platform"
    >
      {isLoading ? (
        <LoadingState message="Loading auctions..." />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.length ? (
        <EmptyState
          title="No auctions found"
          description="Platform auctions will appear here once farmers launch them."
        />
      ) : (
        <div className="space-y-3">
          {(data || []).map((auc) => (
            <Card key={auc.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-brand-forest">
                      Auction #{auc.id} — {auc.stock_summary.crop_name} (
                      {auc.stock_summary.quantity_in_kg} kg)
                    </span>
                    <StatusBadge status={auc.status} />
                  </div>
                  <p className="text-xs text-brand-muted">
                    Farmer: {auc.stock_summary.farmer_name} • Bids:{" "}
                    {auc.bid_count} • Highest:{" "}
                    {auc.current_highest_bid_per_kg
                      ? `${formatINR(auc.current_highest_bid_per_kg)}/kg`
                      : "None"}{" "}
                    • Ends: {formatDateTime(auc.end_time)}
                  </p>
                </div>
                <Link to={`/auctions/${auc.id}`}>
                  <Button size="sm" variant="outline">
                    Inspect Ledger
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}

export function AdminTransactionsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-transactions"],
    queryFn: async () =>
      (await api.get<TransactionRecord[]>("/dashboard/admin/transactions/"))
        .data,
  });

  return (
    <AppShell
      title="Platform Transactions"
      subtitle="Audit completed and in-flight agricultural trade settlements"
    >
      {isLoading ? (
        <LoadingState message="Loading transactions..." />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.length ? (
        <EmptyState
          title="No transactions found"
          description="Verified trade settlements will appear here."
        />
      ) : (
        <div className="space-y-3">
          {(data || []).map((txn) => (
            <Card key={txn.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-brand-forest">
                      {txn.reference_code} — {txn.crop_name} ({txn.quantity_kg}{" "}
                      kg)
                    </span>
                    <StatusBadge status={txn.status} />
                  </div>
                  <p className="text-xs text-brand-muted">
                    {txn.farmer_name} → {txn.buyer_name} • Gross:{" "}
                    {formatINR(txn.gross_amount)} • Net Farmer:{" "}
                    {formatINR(txn.net_estimated_earnings)}
                  </p>
                </div>
                <span className="text-xs text-brand-muted">
                  {formatDateTime(txn.created_at)}
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
