import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, extractErrorMessage } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge, UrgencyBadge } from "@/components/shared/UrgencyBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { formatINR } from "@/lib/utils";
import type { StockListing } from "@/types";

export function AdminListingsPage({ flaggedOnly = false }: { flaggedOnly?: boolean }) {
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-listings", flaggedOnly],
    queryFn: async () =>
      (
        await api.get<StockListing[]>("/dashboard/admin/listings/", {
          params: flaggedOnly ? { flagged: "true" } : {},
        })
      ).data,
  });

  const toggleFlagMutation = useMutation({
    mutationFn: async (lot: StockListing) =>
      api.patch("/dashboard/admin/listings/", {
        listing_id: lot.id,
        is_flagged: !lot.is_flagged,
        flag_reason: !lot.is_flagged
          ? "Flagged by administrator for quality/price verification"
          : "",
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-listings"] });
      toast.success("Listing moderation status updated.");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  return (
    <AppShell
      title={flaggedOnly ? "Flagged & Reported Listings" : "Listings Moderation"}
      subtitle="Inspect farmer stock listings and flag suspicious entries"
    >
      {isLoading ? (
        <LoadingState message="Loading listings..." />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.length ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-brand-muted">
            {flaggedOnly
              ? "No flagged listings awaiting review."
              : "No stock listings found."}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {data.map((lot) => (
            <Card key={lot.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-brand-forest">
                      #{lot.id} {lot.crop_name} ({lot.quantity_in_kg} kg)
                    </span>
                    <StatusBadge status={lot.status} />
                    <UrgencyBadge level={lot.latest_analysis?.urgency_level} />
                    {lot.is_flagged && <Badge variant="danger">Flagged</Badge>}
                  </div>
                  <p className="text-xs text-brand-muted">
                    Farmer: {lot.farmer_name} • {lot.district}, {lot.state} •{" "}
                    {formatINR(lot.expected_price_per_kg)}/kg
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Link to={`/stock/${lot.id}`}>
                    <Button size="sm" variant="outline">
                      Inspect
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    variant={lot.is_flagged ? "secondary" : "danger"}
                    isLoading={toggleFlagMutation.isPending}
                    onClick={() => toggleFlagMutation.mutate(lot)}
                  >
                    {lot.is_flagged ? "Clear Flag" : "Flag Listing"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
