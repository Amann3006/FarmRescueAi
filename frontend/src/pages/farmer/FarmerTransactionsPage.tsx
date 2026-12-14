import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ClipboardList, Truck } from "lucide-react";
import { api, extractErrorMessage } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/shared/UrgencyBadge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";
import { EmptyState, LoadingState } from "@/components/ui/States";
import { formatDate, formatINR } from "@/lib/utils";
import type { PaginatedResponse, TransactionRecord } from "@/types";

export function FarmerTransactionsPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<TransactionRecord | null>(null);
  const [statusVal, setStatusVal] = useState("pickup_scheduled");
  const [transportExp, setTransportExp] = useState("0");
  const [otherExp, setOtherExp] = useState("0");
  const [transporter, setTransporter] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [trackingNote, setTrackingNote] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["farmer-transactions"],
    queryFn: async () =>
      (await api.get<PaginatedResponse<TransactionRecord>>("/transactions/"))
        .data,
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

  return (
    <AppShell
      title="Sales & Logistics Management"
      subtitle="Track accepted offers, transport expenses, net farmer earnings, and dispatch milestones"
    >
      {isLoading ? (
        <LoadingState message="Loading transactions..." />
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
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <Card className="w-full max-w-lg">
            <CardHeader>
              <CardTitle>Update {editing.reference_code}</CardTitle>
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
                  value={transportExp}
                  onChange={(e) => setTransportExp(e.target.value)}
                />
                <Input
                  label="Other Expenses (₹)"
                  type="number"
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
                <Button variant="outline" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button
                  isLoading={updateMutation.isPending}
                  onClick={() => updateMutation.mutate()}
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
