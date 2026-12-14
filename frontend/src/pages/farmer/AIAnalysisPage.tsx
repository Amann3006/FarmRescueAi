import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BrainCircuit, Sparkles } from "lucide-react";
import { api, extractErrorMessage } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { UrgencyBadge } from "@/components/shared/UrgencyBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState, LoadingState } from "@/components/ui/States";
import { formatINR } from "@/lib/utils";
import type { PaginatedResponse, StockListing } from "@/types";

export function AIAnalysisPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["my-stock-ai"],
    queryFn: async () =>
      (await api.get<PaginatedResponse<StockListing>>("/stock/?mine=true")).data,
  });

  const reanalyzeMutation = useMutation({
    mutationFn: async (listingId: number) =>
      api.post("/ai/analyze-stock/", { stock_listing_id: listingId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-stock-ai"] });
      toast.success("AI urgency evaluation refreshed.");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  return (
    <AppShell
      title="AI Stock Rescue Engine"
      subtitle="Explainable spoilage urgency scoring and price guidance across your harvest inventory"
    >
      {isLoading ? (
        <LoadingState message="Loading AI rescue evaluations..." />
      ) : !data?.results?.length ? (
        <EmptyState
          icon={<BrainCircuit className="h-6 w-6" />}
          title="No stock lots to analyze"
          description="Create a stock listing to run AI urgency scoring and price recommendations."
          action={
            <Link to="/farmer/add-stock">
              <Button>Add Stock Listing</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {data.results.map((lot) => {
            const a = lot.latest_analysis;
            return (
              <Card key={lot.id}>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>
                      {lot.crop_name} — {lot.quantity} {lot.unit} (
                      {lot.quantity_in_kg} kg)
                    </CardTitle>
                    <p className="text-xs text-brand-muted">
                      Storage: {lot.storage_conditions} • Harvested{" "}
                      {lot.harvest_date}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <UrgencyBadge level={a?.urgency_level} />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => reanalyzeMutation.mutate(lot.id)}
                      isLoading={reanalyzeMutation.isPending}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Re-run
                    </Button>
                    <Link to={`/stock/${lot.id}`}>
                      <Button size="sm">Open Lot</Button>
                    </Link>
                  </div>
                </CardHeader>
                {a && (
                  <CardContent className="space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={a.is_ai_generated ? "lime" : "neutral"}>
                        {a.is_ai_generated
                          ? "Gemini AI"
                          : "Rule-Based Fallback"}
                      </Badge>
                      <span className="font-semibold text-brand-forest">
                        {a.recommended_selling_priority}
                      </span>
                      <span className="text-brand-muted">
                        • Suggested Price: {formatINR(a.suggested_price_min)} –{" "}
                        {formatINR(a.suggested_price_max)}/kg
                      </span>
                    </div>
                    <p className="text-brand-text">{a.spoilage_risk_summary}</p>
                    <p className="text-brand-muted">{a.explanation}</p>
                    <p className="text-[11px] text-amber-800">
                      {a.confidence_note}
                    </p>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
