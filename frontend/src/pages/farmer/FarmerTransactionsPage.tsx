import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ClipboardList, Truck, X } from "lucide-react";
import { api, extractErrorMessage } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/shared/UrgencyBadge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";
import { EmptyState, ErrorState, LoadingState, Pagination } from "@/components/ui/States";
import { formatDate, formatINR } from "@/lib/utils";
import type { PaginatedResponse, TransactionRecord } from "@/types";

export function FarmerTransactionsPage() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<TransactionRecord | null>(null);
  const [statusVal, setStatusVal] = useState("pickup_scheduled");
  const [transportExp, setTransportExp] = useState("0");
  const [otherExp, setOtherExp] = useState("0");
  const [transporter, setTransporter] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [trackingNote, setTrackingNote] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["farmer-transactions", page],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<TransactionRecord>>("/transactions/", {
          params: { page },
        })
      ).data,
  });

  const openEditor = (txn: TransactionRecord) => {
    setEditing(txn);
    setStatusVal(txn.status);
    setTransportExp(txn.transport_expense);
    setOtherExp(txn.other_expenses);
    setTransporter(txn.delivery?.transporter_name || "");
    setVehicle(txn.delivery?.vehicle_number || "");
    setTrackingNote(txn.delivery?.tracking_note || "");
  };

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!editing) return;
      return api.patch(`/transactions/${editing.id}/status/`, {
        status: statusVal,
        transport_expense: transportExp,
        other_expenses: otherExp,
        transporter_name: transporter,
        vehicle_number: vehicle,
        tracking_note: trackingNote,
      });
    },
    onSuccess: () => {
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["farmer-transactions"] });
      toast.success("Transaction & logistics milestones updated.");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !updateMutation.isPending) {
        setEditing(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editing, updateMutation.isPending]);

  return (
    <AppShell
      title="Sales &amp; Pickup"
      subtitle="Track accepted buyer deals, transport costs, your net earnings, and pickup steps"
    >
      {isLoading ? (
        <LoadingState message="Loading transactions..." />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.results?.length ? (
        <EmptyState
          icon={<ClipboardList className="h-6 w-6" />}
          title="No transactions yet"
          description="Accept an eligible buyer bid on any auction to generate a verified sales transaction."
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
                      {txn.crop_name} — {txn.quantity_kg} kg → {txn.buyer_name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={txn.status} />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEditor(txn)}
                    >
                      <Truck className="h-3.5 w-3.5" />
                      Update Logistics
                    </Button>
                  </div>
                </div>

                <div className="grid gap-3 rounded-xl bg-brand-cream/70 p-3.5 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-brand-muted">Agreed Price</span>
                    <p className="font-semibold">
                      {formatINR(txn.agreed_price_per_kg)}/kg
                    </p>
                  </div>
                  <div>
                    <span className="text-brand-muted">Gross Sale</span>
                    <p className="font-semibold">{formatINR(txn.gross_amount)}</p>
                  </div>
                  <div>
                    <span className="text-brand-muted">Expenses</span>
                    <p className="font-semibold">
                      {formatINR(
                        Number(txn.transport_expense) +
                          Number(txn.other_expenses)
                      )}
                    </p>
                  </div>
                  <div>
                    <span className="text-brand-muted">Net Earnings</span>
                    <p className="font-bold text-brand-forest">
                      {formatINR(txn.net_estimated_earnings)}
                    </p>
                  </div>
                </div>

                <div className="text-xs text-brand-muted">
                  Delivery to: <strong>{txn.delivery_address}</strong> • Pickup:{" "}
                  {formatDate(txn.pickup_date)}
                  {txn.delivery?.vehicle_number
                    ? ` • Vehicle: ${txn.delivery.vehicle_number} (${txn.delivery.transporter_name})`
                    : ""}
                </div>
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

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!updateMutation.isPending) setEditing(null);
          }}
        >
          <Card
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-txn-title"
            className="w-full max-w-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle id="edit-txn-title">Update {editing.reference_code}</CardTitle>
              <button
                type="button"
                onClick={() => setEditing(null)}
                disabled={updateMutation.isPending}
                className="rounded-lg p-1 text-brand-muted hover:bg-stone-100"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="space-y-3">
              <Select
                label="Transaction & Delivery Status"
                value={statusVal}
                onChange={(e) => setStatusVal(e.target.value)}
              >
                <option value="bid_accepted">Bid Accepted</option>
                <option value="awaiting_confirmation">
                  Awaiting Confirmation
                </option>
                <option value="pickup_scheduled">Pickup Scheduled</option>
                <option value="in_transit">In Transit</option>
                <option value="delivered">Delivered</option>
                <option value="completed">Completed</option>
                <option value="disputed">Disputed</option>
              </Select>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Transport Expense (₹)"
                  type="number"
                  min="0"
                  step="0.01"
                  value={transportExp}
                  onChange={(e) => setTransportExp(e.target.value)}
                />
                <Input
                  label="Other Expenses (₹)"
                  type="number"
                  min="0"
                  step="0.01"
                  value={otherExp}
                  onChange={(e) => setOtherExp(e.target.value)}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Transporter Name"
                  value={transporter}
                  onChange={(e) => setTransporter(e.target.value)}
                />
                <Input
                  label="Vehicle Number"
                  value={vehicle}
                  onChange={(e) => setVehicle(e.target.value)}
                />
              </div>
              <Input
                label="Milestone Note (Non-GPS status log)"
                value={trackingNote}
                onChange={(e) => setTrackingNote(e.target.value)}
              />
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  disabled={updateMutation.isPending}
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </Button>
                <Button
                  isLoading={updateMutation.isPending}
                  onClick={() => {
                    if (Number(transportExp) < 0 || Number(otherExp) < 0) {
                      toast.error("Expenses cannot be negative.");
                      return;
                    }
                    updateMutation.mutate();
                  }}
                >
                  Save Update
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
