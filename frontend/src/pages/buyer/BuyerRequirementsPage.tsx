import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { api, extractErrorMessage } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { formatINR } from "@/lib/utils";
import type { BuyerRequirement, PaginatedResponse } from "@/types";

export function BuyerRequirementsPage() {
  const qc = useQueryClient();
  const [cropName, setCropName] = useState("");
  const [minQty, setMinQty] = useState("500");
  const [maxQty, setMaxQty] = useState("5000");
  const [quality, setQuality] =
    useState<BuyerRequirement["preferred_quality"]>("any");
  const [maxPrice, setMaxPrice] = useState("");
  const [notes, setNotes] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["buyer-requirements"],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<BuyerRequirement>>(
          "/buyers/requirements/"
        )
      ).data,
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      api.post("/buyers/requirements/", {
        crop_name: cropName,
        min_quantity_kg: minQty,
        max_quantity_kg: maxQty,
        preferred_quality: quality,
        max_price_per_kg: maxPrice || null,
        notes,
      }),
    onSuccess: () => {
      setCropName("");
      setMaxPrice("");
      setNotes("");
      qc.invalidateQueries({ queryKey: ["buyer-requirements"] });
      toast.success("Procurement requirement saved for smart matching.");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) =>
      api.delete(`/buyers/requirements/${id}/`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["buyer-requirements"] });
      toast.success("Requirement deleted.");
    },
  });

  return (
    <AppShell
      title="Procurement Requirements"
      subtitle="Define your recurring crop, grade, and volume needs to power smart farmer matching"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Add Crop Requirement</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              label="Crop Name"
              placeholder="Tomato, Onion, Mango..."
              value={cropName}
              onChange={(e) => setCropName(e.target.value)}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Min Quantity (kg)"
                type="number"
                value={minQty}
                onChange={(e) => setMinQty(e.target.value)}
              />
              <Input
                label="Max Quantity (kg)"
                type="number"
                value={maxQty}
                onChange={(e) => setMaxQty(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label="Preferred Grade"
                value={quality}
                onChange={(e) =>
                  setQuality(
                    e.target.value as BuyerRequirement["preferred_quality"]
                  )
                }
              >
                <option value="any">Any Grade</option>
                <option value="grade_a">Grade A (Premium)</option>
                <option value="grade_b">Grade B (Standard)</option>
                <option value="processing">Processing Grade</option>
              </Select>
              <Input
                label="Target Ceiling (₹/kg)"
                type="number"
                placeholder="25.00"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
              />
            </div>
            <Textarea
              label="Notes"
              placeholder="Packaging, pickup frequency, or moisture requirements..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <Button
              className="w-full"
              disabled={!cropName.trim()}
              isLoading={createMutation.isPending}
              onClick={() => {
                if (Number(minQty) <= 0 || Number(maxQty) <= 0) {
                  toast.error("Quantities must be greater than zero.");
                  return;
                }
                if (Number(minQty) > Number(maxQty)) {
                  toast.error("Max quantity must be greater than or equal to min quantity.");
                  return;
                }
                if (maxPrice && Number(maxPrice) <= 0) {
                  toast.error("Target ceiling price must be greater than zero.");
                  return;
                }
                createMutation.mutate();
              }}
            >
              <Plus className="h-4 w-4" />
              Save Requirement
            </Button>
          </CardContent>
        </Card>

        <div className="space-y-3 lg:col-span-7">
          {isLoading ? (
            <LoadingState message="Loading requirements..." />
          ) : isError ? (
            <ErrorState onRetry={() => refetch()} />
          ) : !data?.results?.length ? (
            <EmptyState
              title="No procurement requirements yet"
              description="Add your crop, volume, and target ceiling price on the left to get matched with farmers."
            />
          ) : (
            data.results.map((req) => (
              <Card key={req.id}>
                <CardContent className="flex items-start justify-between gap-4 p-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h4 className="font-display text-base font-bold text-brand-forest">
                        {req.crop_name}
                      </h4>
                      <Badge variant="green">{req.preferred_quality_display}</Badge>
                    </div>
                    <p className="text-xs text-brand-muted">
                      Volume: {req.min_quantity_kg} – {req.max_quantity_kg} kg
                      {req.max_price_per_kg
                        ? ` • Max Price: ${formatINR(req.max_price_per_kg)}/kg`
                        : ""}
                    </p>
                    {req.notes && (
                      <p className="text-xs text-brand-text">{req.notes}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteMutation.mutate(req.id)}
                    className="rounded-lg p-1.5 text-brand-muted hover:bg-red-50 hover:text-brand-danger"
                    aria-label="Delete requirement"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}
