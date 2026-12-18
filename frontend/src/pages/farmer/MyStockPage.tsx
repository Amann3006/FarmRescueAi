import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Gavel, Package, Pencil, PlusCircle, Trash2 } from "lucide-react";
import { api, extractErrorMessage } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge, UrgencyBadge } from "@/components/shared/UrgencyBadge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  Pagination,
} from "@/components/ui/States";
import { assetUrl, formatDate, formatINR } from "@/lib/utils";
import type { PaginatedResponse, StockListing } from "@/types";

export function MyStockPage() {
  const qc = useQueryClient();
  const [deleteTarget, setDeleteTarget] = useState<StockListing | null>(null);
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["my-stock", page],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<StockListing>>("/stock/", {
          params: { mine: "true", page },
        })
      ).data,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => api.delete(`/stock/${id}/`),
    onSuccess: () => {
      setDeleteTarget(null);
      qc.invalidateQueries({ queryKey: ["my-stock"] });
      toast.success("Stock listing deleted.");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  return (
    <AppShell
      title="My Harvest"
      subtitle="See your listed crops, check freshness urgency, or start a buyer auction"
      actions={
        <Link to="/farmer/add-stock">
          <Button size="sm">
            <PlusCircle className="h-4 w-4" />
            Sell New Crop
          </Button>
        </Link>
      }
    >
      {isLoading ? (
        <LoadingState message="Loading your stock listings..." />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.results?.length ? (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title="No stock listings yet"
          description="List your harvested produce to get AI spoilage urgency triage and direct bulk buyer bids."
          action={
            <Link to="/farmer/add-stock">
              <Button>Add First Stock Listing</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {data.results.map((lot) => (
              <Card key={lot.id} className="overflow-hidden">
                <div className="relative h-40 bg-stone-100">
                  <img
                    src={lot.images?.[0]?.image_url || assetUrl("images/crops-crates.jpg")}
                    alt={lot.crop_name}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    <StatusBadge status={lot.status} />
                    <UrgencyBadge level={lot.latest_analysis?.urgency_level} />
                  </div>
                </div>
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold text-brand-forest">
                        {lot.crop_name}
                      </h3>
                      <p className="text-xs text-brand-muted">
                        {lot.quantity} {lot.unit} ({lot.quantity_in_kg} kg) •{" "}
                        {lot.quality_grade_display}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-brand-forest">
                        {formatINR(lot.expected_price_per_kg)}/kg
                      </p>
                      <p className="text-[11px] text-brand-muted">
                        Min {formatINR(lot.minimum_acceptable_price)}/kg
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-brand-muted">
                    Harvested: {formatDate(lot.harvest_date)} • {lot.district}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Link to={`/stock/${lot.id}`} className="flex-1">
                      <Button variant="outline" size="sm" className="w-full">
                        Open &amp; Sell
                      </Button>
                    </Link>
                    {lot.active_auction_id ? (
                      <Link to={`/auctions/${lot.active_auction_id}`}>
                        <Button variant="secondary" size="sm">
                          <Gavel className="h-3.5 w-3.5" />
                          Auction
                        </Button>
                      </Link>
                    ) : lot.status !== "sold" ? (
                      <Link to={`/farmer/edit-stock/${lot.id}`}>
                        <Button variant="ghost" size="icon" aria-label="Edit stock">
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </Link>
                    ) : null}
                    {lot.status !== "under_auction" && lot.status !== "sold" && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleteTarget(lot)}
                        aria-label="Delete stock"
                      >
                        <Trash2 className="h-4 w-4 text-brand-danger" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <Pagination
            page={page}
            totalCount={data.count}
            onPageChange={setPage}
          />
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Stock Listing?"
        description={`Remove "${deleteTarget?.crop_name}" (${deleteTarget?.quantity} ${deleteTarget?.unit}) permanently?`}
        confirmLabel="Delete"
        confirmVariant="danger"
        isLoading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </AppShell>
  );
}
