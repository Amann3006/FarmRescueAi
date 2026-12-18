import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CheckCircle2,
  Clock,
  Gavel,
  Radio,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api, extractErrorMessage } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { StatusBadge, UrgencyBadge } from "@/components/shared/UrgencyBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import {
  ConfirmDialog,
  ErrorState,
  LoadingState,
} from "@/components/ui/States";
import { assetUrl, formatCountdown, formatDateTime, formatINR } from "@/lib/utils";
import type { Auction, Bid } from "@/types";

export function AuctionDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const qc = useQueryClient();

  const [bidAmount, setBidAmount] = useState("");
  const [bidNote, setBidNote] = useState("");
  const [regNote, setRegNote] = useState("");
  const [wsConnected, setWsConnected] = useState(false);
  const [tick, setTick] = useState(0);
  const [confirmAcceptBid, setConfirmAcceptBid] = useState<Bid | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);

  const { data: auction, isLoading, isError, refetch } = useQuery({
    queryKey: ["auction-detail", id],
    queryFn: async () => (await api.get<Auction>(`/auctions/${id}/`)).data,
    refetchInterval: wsConnected ? 15000 : 5000, // Automatic polling fallback when WebSocket isn't active
  });

  // 1-second live countdown ticker
  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  // Authenticated WebSocket subscription via short-lived ticket (unauthenticated viewers use 5s polling)
  useEffect(() => {
    if (!id || !user) {
      setWsConnected(false);
      return;
    }
    const wsBase =
      import.meta.env.VITE_WS_BASE_URL ||
      `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${
        window.location.hostname
      }:8000/ws`;

    let ws: WebSocket | null = null;
    let cancelled = false;

    (async () => {
      try {
        const resp = await api.post<{ ticket: string }>("/auth/ws-ticket/", {});
        if (cancelled || !resp.data?.ticket) return;
        const url = `${wsBase}/auctions/${id}/?ticket=${encodeURIComponent(
          resp.data.ticket
        )}`;
        ws = new WebSocket(url);
        ws.onopen = () => setWsConnected(true);
        ws.onclose = () => setWsConnected(false);
        ws.onerror = () => setWsConnected(false);
        ws.onmessage = () => {
          qc.invalidateQueries({ queryKey: ["auction-detail", id] });
        };
      } catch {
        setWsConnected(false);
      }
    })();

    return () => {
      cancelled = true;
      if (ws) ws.close();
    };
  }, [id, user, qc]);

  const countdown = useMemo(() => {
    if (!auction) return { label: "—", isExpired: false, isUrgent: false };
    void tick;
    return formatCountdown(auction.end_time);
  }, [auction, tick]);

  useEffect(() => {
    if (auction?.status === "live" && countdown.isExpired) {
      qc.invalidateQueries({ queryKey: ["auction-detail", id] });
    }
  }, [auction?.status, countdown.isExpired, id, qc]);

  const minNextBid = useMemo(() => {
    if (!auction) return 0;
    const floor = Math.max(
      Number(auction.starting_bid_per_kg),
      Number(auction.minimum_acceptable_bid_per_kg)
    );
    if (!auction.current_highest_bid_per_kg) return floor;
    return (
      Number(auction.current_highest_bid_per_kg) +
      Number(auction.min_bid_increment)
    );
  }, [auction]);

  const registerMutation = useMutation({
    mutationFn: async () =>
      (await api.post(`/auctions/${id}/register/`, { notes: regNote })).data,
    onSuccess: () => {
      setRegNote("");
      qc.invalidateQueries({ queryKey: ["auction-detail", id] });
      toast.success("Registered for this auction! You can place bids when live.");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const placeBidMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post(`/auctions/${id}/bid/`, {
          amount_per_kg: bidAmount,
          notes: bidNote,
        })
      ).data,
    onSuccess: () => {
      setBidAmount("");
      setBidNote("");
      qc.invalidateQueries({ queryKey: ["auction-detail", id] });
      toast.success("Your bid is now live!");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const acceptBidMutation = useMutation({
    mutationFn: async (bidId: number) =>
      (
        await api.post(`/auctions/${id}/accept-bid/`, { bid_id: bidId })
      ).data,
    onSuccess: () => {
      setConfirmAcceptBid(null);
      qc.invalidateQueries({ queryKey: ["auction-detail", id] });
      toast.success("Winning bid accepted! Transaction record created.");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const closeAuctionMutation = useMutation({
    mutationFn: async () => (await api.post(`/auctions/${id}/close/`, {})).data,
    onSuccess: () => {
      setConfirmClose(false);
      qc.invalidateQueries({ queryKey: ["auction-detail", id] });
      toast.success("Auction closed.");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const isOwningFarmer =
    user?.role === "farmer" &&
    user?.farmer_profile?.id === auction?.stock_summary.farmer_id;

  const content = isLoading ? (
    <LoadingState message="Loading auction room..." />
  ) : isError || !auction ? (
    <ErrorState onRetry={() => refetch()} />
  ) : (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Auction Hero & Bid Ledger */}
        <div className="space-y-6 lg:col-span-8">
          <Card className="overflow-hidden">
            <div className="grid gap-4 p-6 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <img
                  src={
                    auction.stock_summary.primary_image ||
                    assetUrl("images/crops-crates.jpg")
                  }
                  alt={auction.stock_summary.crop_name}
                  className="h-44 w-full rounded-2xl object-cover"
                />
              </div>
              <div className="space-y-3 sm:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    <StatusBadge status={auction.status} />
                    <UrgencyBadge level={auction.stock_summary.urgency_level} />
                  </div>
                  <Badge variant={wsConnected ? "green" : "neutral"}>
                    <Radio className="h-3 w-3" />
                    {wsConnected ? "Live WebSocket" : "Auto-Polling (5s)"}
                  </Badge>
                </div>

                <h2 className="font-display text-2xl font-bold text-brand-forest">
                  {auction.stock_summary.crop_name} —{" "}
                  {auction.stock_summary.quantity_in_kg} kg
                </h2>
                <p className="text-xs text-brand-muted">
                  Farmer: <strong>{auction.stock_summary.farmer_name}</strong> •{" "}
                  {auction.stock_summary.district},{" "}
                  {auction.stock_summary.state} •{" "}
                  {auction.stock_summary.quality_grade_display}
                </p>

                <div className="grid grid-cols-3 gap-3 rounded-2xl bg-brand-cream p-3.5">
                  <div>
                    <p className="text-[11px] text-brand-muted">
                      Current Highest
                    </p>
                    <p className="font-display text-xl font-bold text-brand-forest">
                      {auction.current_highest_bid_per_kg
                        ? `${formatINR(auction.current_highest_bid_per_kg)}/kg`
                        : "No bids yet"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-brand-muted">
                      Starting / Reserve
                    </p>
                    <p className="text-sm font-semibold text-brand-text">
                      {formatINR(auction.starting_bid_per_kg)}/kg
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-brand-muted">Time Left</p>
                    <p
                      className={`flex items-center gap-1 text-sm font-bold ${
                        countdown.isUrgent
                          ? "text-brand-danger"
                          : "text-brand-forest"
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {auction.status === "live"
                        ? countdown.label
                        : auction.status_display}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-brand-muted">
                  <span>Starts: {formatDateTime(auction.start_time)}</span>
                  {auction.registration_deadline && (
                    <span>
                      Reg. Deadline: {formatDateTime(auction.registration_deadline)}
                    </span>
                  )}
                  <span>
                    Registered Buyers: <strong>{auction.registrations_count ?? 0}</strong>
                  </span>
                  {auction.require_verified_buyer && (
                    <Badge variant="info">Verified Buyers Only</Badge>
                  )}
                </div>
              </div>
            </div>
          </Card>

          {/* Immutable Bid History */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-brand-green" />
                Immutable Bid Ledger ({auction.bid_count} bids)
              </CardTitle>
              <Link
                to={`/stock/${auction.stock_listing}`}
                className="text-xs font-semibold text-brand-forest hover:underline"
              >
                Inspect Stock Lot
              </Link>
            </CardHeader>
            <CardContent>
              {!auction.bids?.length ? (
                <p className="py-6 text-center text-sm text-brand-muted">
                  No bids placed yet. Qualified buyers can submit the opening
                  bid starting at {formatINR(minNextBid)}/kg.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {auction.bids.map((b, idx) => (
                    <div
                      key={b.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${
                        b.is_winning
                          ? "border-brand-green bg-emerald-50/70"
                          : idx === 0
                          ? "border-brand-forest/30 bg-brand-cream/70"
                          : "border-[#E2E8E3] bg-white"
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-brand-text">
                            {b.buyer_name}
                          </span>
                          {idx === 0 && !b.is_winning && (
                            <Badge variant="lime">Highest Bid</Badge>
                          )}
                          {b.is_winning && (
                            <Badge variant="green">
                              <CheckCircle2 className="h-3 w-3" />
                              Accepted Winner
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-brand-muted">
                          {b.buyer_type} • {b.buyer_city} •{" "}
                          {formatDateTime(b.created_at)}
                        </p>
                        {b.notes && (
                          <p className="mt-1 text-xs italic text-brand-text">
                            &ldquo;{b.notes}&rdquo;
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="font-display text-lg font-bold text-brand-forest">
                            {formatINR(b.amount_per_kg)}/kg
                          </p>
                          <p className="text-xs text-brand-muted">
                            Total: {formatINR(b.total_amount)}
                          </p>
                        </div>

                        {isOwningFarmer &&
                          (auction.status === "live" ||
                            auction.status === "closed") &&
                          (auction.highest_eligible_bid_id
                            ? auction.highest_eligible_bid_id === b.id
                            : idx === 0 &&
                              Number(b.amount_per_kg) >=
                                Number(auction.minimum_acceptable_bid_per_kg)) && (
                            <Button
                              size="sm"
                              onClick={() => setConfirmAcceptBid(b)}
                            >
                              Accept Highest Offer
                            </Button>
                          )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Registration, Bidding Box or Farmer Controls */}
        <div className="space-y-5 lg:col-span-4">
          {user?.role === "buyer" &&
            (auction.status === "scheduled" || auction.status === "live") &&
            !auction.is_registered && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Gavel className="h-5 w-5 text-brand-green" />
                    Auction Registration Required
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <p className="text-brand-muted">
                    Register before{" "}
                    <strong>
                      {formatDateTime(
                        auction.registration_deadline || auction.end_time
                      )}
                    </strong>{" "}
                    to participate in bidding.
                  </p>
                  {auction.can_register ? (
                    <>
                      <Input
                        label="Registration / Logistics Note (Optional)"
                        placeholder="e.g., 10-ton cold van available"
                        value={regNote}
                        onChange={(e) => setRegNote(e.target.value)}
                      />
                      <Button
                        className="w-full"
                        size="lg"
                        isLoading={registerMutation.isPending}
                        onClick={() => registerMutation.mutate()}
                      >
                        Register for Auction
                      </Button>
                    </>
                  ) : (
                    <Badge variant="warning">Registration Deadline Passed</Badge>
                  )}
                </CardContent>
              </Card>
            )}

          {user?.role === "buyer" &&
            auction.status === "scheduled" &&
            auction.is_registered && (
              <Card>
                <CardContent className="space-y-2 p-5 text-xs">
                  <Badge variant="green">Registered &amp; Eligible</Badge>
                  <p className="font-semibold text-brand-forest">
                    You are registered for this scheduled auction.
                  </p>
                  <p className="text-brand-muted">
                    Bidding opens at {formatDateTime(auction.start_time)}.
                  </p>
                </CardContent>
              </Card>
            )}

          {user?.role === "buyer" &&
            auction.status === "live" &&
            auction.is_registered && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Gavel className="h-5 w-5 text-brand-green" />
                  Place Competitive Bid
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-xl bg-brand-cream p-3 text-xs">
                  <p className="text-brand-muted">Minimum Next Valid Bid:</p>
                  <p className="font-display text-lg font-bold text-brand-forest">
                    {formatINR(minNextBid)}/kg
                  </p>
                  <p className="text-brand-muted">
                    Est. Total:{" "}
                    {formatINR(
                      minNextBid * Number(auction.stock_summary.quantity_in_kg)
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[0, 1, 2].map((delta) => {
                    const preset = Number((minNextBid + delta).toFixed(2));
                    return (
                      <button
                        key={delta}
                        type="button"
                        onClick={() => setBidAmount(String(preset))}
                        className="min-h-[34px] rounded-full border border-[#CBD6CE] bg-white px-3 py-1 text-xs font-semibold text-brand-forest transition hover:bg-emerald-50"
                      >
                        {delta === 0 ? `Min ${formatINR(preset)}` : `+₹${delta} (${formatINR(preset)})`}
                      </button>
                    );
                  })}
                </div>

                <Input
                  label="Your Bid (₹ per kg)"
                  type="number"
                  min={minNextBid}
                  step="0.5"
                  placeholder={minNextBid.toFixed(2)}
                  value={bidAmount}
                  onChange={(e) => setBidAmount(e.target.value)}
                  error={
                    bidAmount && Number(bidAmount) < minNextBid
                      ? `Must be at least ${formatINR(minNextBid)}/kg`
                      : undefined
                  }
                />
                <Input
                  label="Pickup / Logistics Note (Optional)"
                  placeholder="e.g. Ready for 6 AM pickup tomorrow"
                  value={bidNote}
                  onChange={(e) => setBidNote(e.target.value)}
                />

                {bidAmount && Number(bidAmount) > 0 && (
                  <p className="text-xs font-medium text-brand-forest">
                    Calculated Lot Value:{" "}
                    {formatINR(
                      Number(bidAmount) *
                        Number(auction.stock_summary.quantity_in_kg)
                    )}
                  </p>
                )}

                <Button
                  className="w-full"
                  size="lg"
                  disabled={!bidAmount || Number(bidAmount) < minNextBid}
                  isLoading={placeBidMutation.isPending}
                  onClick={() => placeBidMutation.mutate()}
                >
                  Submit Bid
                </Button>
              </CardContent>
            </Card>
          )}

          {isOwningFarmer && (
            <Card>
              <CardHeader>
                <CardTitle>Farmer Auction Controls</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <p className="text-brand-muted">
                  Auction rules enforce awarding to the highest eligible bid
                  meeting your reserve price ({formatINR(auction.minimum_acceptable_bid_per_kg)}/kg),
                  or you may close bidding early first.
                </p>
                {auction.status === "live" && (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => setConfirmClose(true)}
                  >
                    Close Bidding Early
                  </Button>
                )}
                {auction.transaction_id && (
                  <Link to="/farmer/transactions">
                    <Button variant="secondary" className="w-full">
                      View Transaction &amp; Delivery
                    </Button>
                  </Link>
                )}
              </CardContent>
            </Card>
          )}

          {!user && (
            <Card>
              <CardContent className="space-y-3 p-6 text-center">
                <p className="text-sm font-semibold text-brand-text">
                  Want to bid on this harvest lot?
                </p>
                <Link to="/login">
                  <Button className="w-full">Sign In as Buyer</Button>
                </Link>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="space-y-2 p-5 text-xs text-brand-muted">
              <div className="flex items-center gap-2 font-semibold text-brand-forest">
                <ShieldCheck className="h-4 w-4 text-brand-green" />
                Atomic Bid Protection
              </div>
              <p>
                All bids are validated server-side with database row-level
                locking. Late or under-minimum bids are rejected automatically.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmAcceptBid)}
        title="Accept Winning Bid?"
        description={
          confirmAcceptBid
            ? `Accept ${confirmAcceptBid.buyer_name}'s offer of ${formatINR(
                confirmAcceptBid.amount_per_kg
              )}/kg (Total ${formatINR(
                confirmAcceptBid.total_amount
              )})? This will finalize the auction and generate a verified transaction.`
            : ""
        }
        confirmLabel="Accept & Create Transaction"
        isLoading={acceptBidMutation.isPending}
        onCancel={() => setConfirmAcceptBid(null)}
        onConfirm={() => {
          if (confirmAcceptBid) acceptBidMutation.mutate(confirmAcceptBid.id);
        }}
      />

      <ConfirmDialog
        open={confirmClose}
        title="Close Auction Bidding?"
        description="No new bids will be accepted once closed, though you can still accept an existing eligible bid."
        confirmLabel="Close Bidding"
        confirmVariant="danger"
        isLoading={closeAuctionMutation.isPending}
        onCancel={() => setConfirmClose(false)}
        onConfirm={() => closeAuctionMutation.mutate()}
      />
    </div>
  );

  if (user) {
    return (
      <AppShell
        title={`Auction #${id}`}
        subtitle="Real-time competitive bidding & transparent offer ledger"
      >
        {content}
      </AppShell>
    );
  }

  return (
    <div className="min-h-screen bg-brand-bg">
      <PublicNavbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {content}
      </main>
    </div>
  );
}
