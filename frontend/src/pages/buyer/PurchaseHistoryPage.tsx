import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, ShoppingBag } from "lucide-react";
import { api, extractErrorMessage } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/shared/UrgencyBadge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { EmptyState, ErrorState, LoadingState, Pagination } from "@/components/ui/States";
import { formatDate, formatINR } from "@/lib/utils";
import type { PaginatedResponse, TransactionRecord } from "@/types";

export function PurchaseHistoryPage() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["buyer-purchases", page],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<TransactionRecord>>("/transactions/", {
          params: { page },
        })
      ).data,
  });

  const confirmDeliveryMutation = useMutation({
    mutationFn: async (id: number) =>
      api.patch(`/transactions/${id}/status/`, {
        status: "delivered",
        tracking_note: "Buyer confirmed receipt at destination facility.",
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["buyer-purchases"] });
      toast.success("Delivery marked as received.");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  return (
    <AppShell
      title="Purchase Orders & Delivery"
      subtitle="Track accepted bids, transport dispatch milestones, and order totals"
    >
      {isLoading ? (
        <LoadingState message="Loading purchase history..." />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.results?.length ? (
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" />}
          title="No purchase orders yet"
          description="Your confirmed auction purchases and logistics status will appear here."
        />
      ) : (
        <div className="space-y-4">
          {data.results.map((txn) => (
            <Card key={txn.id}>
              <CardContent className="space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-brand-muted">
                      {txn.reference_code}
                    </span>
                    <h3 className="font-display text-lg font-bold text-brand-forest">
                      {txn.crop_name} ({txn.quantity_kg} kg) from{" "}
                      {txn.farmer_name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={txn.status} />
                    {(txn.status === "in_transit" ||
                      txn.status === "pickup_scheduled") && (
                      <Button
                        size="sm"
                        variant="secondary"
                        isLoading={confirmDeliveryMutation.isPending}
                        onClick={() => confirmDeliveryMutation.mutate(txn.id)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirm Delivered
                      </Button>
                    )}
                  </div>
                </div>

                <div className="grid gap-3 rounded-xl bg-brand-cream/70 p-3.5 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-brand-muted">Unit Price</span>
                    <p className="font-semibold">
                      {formatINR(txn.agreed_price_per_kg)}/kg
                    </p>
                  </div>
                  <div>
                    <span className="text-brand-muted">Order Total</span>
                    <p className="font-bold text-brand-forest">
                      {formatINR(txn.gross_amount)}
                    </p>
                  </div>
                  <div>
                    <span className="text-brand-muted">Pickup Date</span>
                    <p className="font-semibold">{formatDate(txn.pickup_date)}</p>
                  </div>
                  <div>
                    <span className="text-brand-muted">Transporter</span>
                    <p className="font-semibold">
                      {txn.delivery?.transporter_name || "Pending assignment"}{" "}
                      {txn.delivery?.vehicle_number
                        ? `(${txn.delivery.vehicle_number})`
                        : ""}
                    </p>
                  </div>
                </div>

                {txn.delivery?.tracking_note && (
                  <p className="text-xs text-brand-muted">
                    Logistics Note: {txn.delivery.tracking_note}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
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
