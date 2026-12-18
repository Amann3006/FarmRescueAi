import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BrainCircuit,
  Calendar,
  Gavel,
  IndianRupee,
  MapPin,
  Sparkles,
  Thermometer,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api, extractErrorMessage } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { UrgencyBadge, StatusBadge } from "@/components/shared/UrgencyBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { assetUrl, formatDate, formatDateTime, formatINR } from "@/lib/utils";
import type {
  BuyerMatch,
  RecommendPriceResponse,
  StockAnalysis,
  StockListing,
} from "@/types";

export function StockDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [showAuctionForm, setShowAuctionForm] = useState(false);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [startingBid, setStartingBid] = useState("");
  const [minBid, setMinBid] = useState("");
  const [startTime, setStartTime] = useState("");
  const [regDeadline, setRegDeadline] = useState("");
  const [requireVerifiedBuyer, setRequireVerifiedBuyer] = useState(false);
  const [durationHours, setDurationHours] = useState("24");

  const { data: listing, isLoading, isError, refetch } = useQuery({
    queryKey: ["stock-detail", id],
    queryFn: async () => (await api.get<StockListing>(`/stock/${id}/`)).data,
  });

  const isOwner =
    user?.role === "farmer" &&
    user?.farmer_profile?.id === listing?.farmer_id;

  const { data: matches } = useQuery({
    queryKey: ["stock-matches", id],
    queryFn: async () =>
      (
        await api.get<BuyerMatch[]>(
          `/marketplace/recommendations/?listing_id=${id}`
        )
      ).data,
    enabled: Boolean(isOwner && listing),
  });

  const { data: priceAdvice, isLoading: loadingPriceAdvice } = useQuery({
    queryKey: ["price-advice", id, listing?.crop_name, listing?.district, listing?.state],
    queryFn: async () =>
      (
        await api.post<RecommendPriceResponse>("/ai/recommend-price/", {
          crop_name: listing?.crop_name,
          state: listing?.state,
          district: listing?.district,
          quality_grade: listing?.quality_grade,
          quantity_kg: listing?.quantity_in_kg,
          expected_price_per_kg: listing?.expected_price_per_kg,
        })
      ).data,
    enabled: Boolean(user && listing),
  });

  const runAnalysisMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post<StockAnalysis>("/ai/analyze-stock/", {
          stock_listing_id: Number(id),
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["stock-detail", id] });
      toast.success("Stock urgency assessment updated.");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const createAuctionMutation = useMutation({
    mutationFn: async () => {
      const startMs = startTime ? new Date(startTime).getTime() : Date.now();
      const end = new Date(
        startMs + Number(durationHours || 24) * 3600 * 1000
      ).toISOString();
      const payload: Record<string, unknown> = {
        stock_listing: Number(id),
        starting_bid_per_kg:
          startingBid || listing?.minimum_acceptable_price,
        minimum_acceptable_bid_per_kg:
          minBid || listing?.minimum_acceptable_price,
        min_bid_increment: "0.50",
        end_time: end,
        require_verified_buyer: requireVerifiedBuyer,
      };
      if (startTime) {
        payload.start_time = new Date(startTime).toISOString();
      }
      if (regDeadline) {
        payload.registration_deadline = new Date(regDeadline).toISOString();
      }
      return (await api.post("/auctions/", payload)).data;
    },
    onSuccess: (auction) => {
      toast.success(
        auction.status === "scheduled"
          ? "Scheduled auction created!"
          : "Live auction launched!"
      );
      navigate(`/auctions/${auction.id}`);
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const body = isLoading ? (
    <LoadingState message="Loading stock details..." />
  ) : isError || !listing ? (
    <ErrorState onRetry={() => refetch()} />
  ) : (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Imagery & Core Info */}
        <div className="space-y-5 lg:col-span-7">
          <div className="overflow-hidden rounded-3xl border border-[#DCE5DE] bg-white p-2 shadow-card">
            <img
              src={
                listing.images?.[selectedImageIdx]?.image_url ||
                listing.images?.[0]?.image_url ||
                assetUrl("images/crops-crates.jpg")
              }
              alt={listing.crop_name}
              className="h-72 w-full rounded-2xl object-cover sm:h-96"
            />
          </div>

          {listing.images?.length > 1 && (
            <div className="grid grid-cols-4 gap-3">
              {listing.images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  className={`overflow-hidden rounded-xl border-2 transition ${
                    idx === selectedImageIdx
                      ? "border-brand-forest ring-2 ring-brand-forest/20"
                      : "border-[#E2E8E3] opacity-80 hover:opacity-100"
                  }`}
                  aria-label={`View image ${idx + 1} of ${listing.crop_name}`}
                >
                  <img
                    src={img.image_url}
                    alt={img.caption || listing.crop_name}
                    className="h-20 w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <StatusBadge status={listing.status} />
                  <UrgencyBadge level={listing.latest_analysis?.urgency_level} />
                  <Badge variant="neutral">{listing.quality_grade_display}</Badge>
                </div>
                <span className="text-xs text-brand-muted">
                  Lot #{listing.id}
                </span>
              </div>
              <CardTitle className="pt-2 text-2xl text-brand-forest">
                {listing.crop_name} — {listing.quantity} {listing.unit} (
                {listing.quantity_in_kg} kg)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p className="leading-relaxed text-brand-muted">
                {listing.description || "No additional farmer notes provided."}
              </p>

              <div className="grid gap-3 rounded-2xl bg-brand-cream/70 p-4 sm:grid-cols-2">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-brand-forest" />
                  <span>
                    {listing.location_name}, {listing.district}, {listing.state}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-brand-forest" />
                  <span>Harvested: {formatDate(listing.harvest_date)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Thermometer className="h-4 w-4 text-brand-forest" />
                  <span>Storage: {listing.storage_conditions}</span>
                </div>
                <div className="flex items-center gap-2">
                  <IndianRupee className="h-4 w-4 text-brand-forest" />
                  <span>
                    Asking {formatINR(listing.expected_price_per_kg)}/kg (Min{" "}
                    {formatINR(listing.minimum_acceptable_price)}/kg)
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8E3] pt-4">
                <div>
                  <p className="text-xs text-brand-muted">Listed by Farmer</p>
                  <p className="font-semibold text-brand-text">
                    {listing.farmer_name}
                    {listing.farmer_phone ? ` • ${listing.farmer_phone}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {listing.active_auction_id ? (
                    <Link to={`/auctions/${listing.active_auction_id}`}>
                      <Button variant="secondary">
                        <Gavel className="h-4 w-4" />
                        Open Live Auction
                      </Button>
                    </Link>
                  ) : isOwner &&
                    (listing.status === "active" ||
                      listing.status === "draft") ? (
                    <Button
                      onClick={() => {
                        setStartingBid(listing.minimum_acceptable_price);
                        setMinBid(listing.minimum_acceptable_price);
                        setShowAuctionForm(!showAuctionForm);
                      }}
                    >
                      <Gavel className="h-4 w-4" />
                      Launch Auction
                    </Button>
                  ) : null}
                </div>
              </div>

              {showAuctionForm && isOwner && (
                <div className="space-y-3 rounded-2xl border border-brand-forest/25 bg-brand-cream p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-brand-forest">
                      Configure Competitive Auction
                    </p>
                    {priceAdvice?.suggested_starting_auction_price_per_kg && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setStartingBid(
                            String(priceAdvice.suggested_starting_auction_price_per_kg)
                          )
                        }
                      >
                        Use Suggested Opener (
                        {formatINR(priceAdvice.suggested_starting_auction_price_per_kg)}/kg)
                      </Button>
                    )}
                  </div>
                  {priceAdvice?.reference_price_per_kg && (
                    <p className="text-xs text-brand-muted">
                      Mandi Modal Reference: {formatINR(priceAdvice.reference_price_per_kg)}/kg •{" "}
                      Optional suggested starting price:{" "}
                      {formatINR(priceAdvice.suggested_starting_auction_price_per_kg)}/kg. You retain
                      full control over your starting and reserve prices.
                    </p>
                  )}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input
                      label="Starting Bid (₹/kg)"
                      type="number"
                      step="0.5"
                      value={startingBid}
                      onChange={(e) => setStartingBid(e.target.value)}
                    />
                    <Input
                      label="Reserve / Min Acceptable (₹/kg)"
                      type="number"
                      step="0.5"
                      value={minBid}
                      onChange={(e) => setMinBid(e.target.value)}
                    />
                    <Input
                      label="Duration (Hours)"
                      type="number"
                      min="1"
                      max="168"
                      value={durationHours}
                      onChange={(e) => setDurationHours(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Scheduled Start Time (Optional)"
                      type="datetime-local"
                      hint="Leave blank to open bidding immediately"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                    />
                    <Input
                      label="Buyer Registration Deadline (Optional)"
                      type="datetime-local"
                      hint="Defaults to auction end time if left blank"
                      value={regDeadline}
                      onChange={(e) => setRegDeadline(e.target.value)}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-brand-text">
                    <input
                      type="checkbox"
                      checked={requireVerifiedBuyer}
                      onChange={(e) => setRequireVerifiedBuyer(e.target.checked)}
                      className="h-4 w-4 rounded border-[#CBD6CE] text-brand-forest focus:ring-brand-forest"
                    />
                    Require verified business buyers only
                  </label>
                  <div className="flex gap-2">
                    <Button
                      onClick={() => {
                        const startVal = Number(
                          startingBid || listing.minimum_acceptable_price
                        );
                        const minVal = Number(
                          minBid || listing.minimum_acceptable_price
                        );
                        const hrsVal = Number(durationHours);
                        if (startVal < 0.5 || minVal < 0.5) {
                          toast.error("Bid prices must be at least ₹0.50/kg.");
                          return;
                        }
                        if (Number.isNaN(hrsVal) || hrsVal < 1 || hrsVal > 168) {
                          toast.error("Duration must be between 1 and 168 hours.");
                          return;
                        }
                        const startMs = startTime
                          ? new Date(startTime).getTime()
                          : Date.now();
                        const endMs = startMs + hrsVal * 3600 * 1000;
                        if (regDeadline) {
                          const regMs = new Date(regDeadline).getTime();
                          if (regMs <= Date.now()) {
                            toast.error("Registration deadline must be in the future.");
                            return;
                          }
                          if (regMs > endMs) {
                            toast.error(
                              "Registration deadline cannot be after auction end time."
                            );
                            return;
                          }
                        }
                        createAuctionMutation.mutate();
                      }}
                      isLoading={createAuctionMutation.isPending}
                    >
                      {startTime ? "Schedule Auction" : "Start Live Auction Now"}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => setShowAuctionForm(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: AI Rescue Analysis, Mandi Price Benchmark, & Buyer Matches */}
        <div className="space-y-5 lg:col-span-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BrainCircuit className="h-5 w-5 text-brand-green" />
                  AI Stock Rescue Assessment
                </CardTitle>
              </div>
              {isOwner && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => runAnalysisMutation.mutate()}
                  isLoading={runAnalysisMutation.isPending}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Re-analyze
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {listing.latest_analysis ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <UrgencyBadge level={listing.latest_analysis.urgency_level} />
                    <Badge
                      variant={
                        listing.latest_analysis.is_ai_generated
                          ? "lime"
                          : "neutral"
                      }
                    >
                      {listing.latest_analysis.is_ai_generated
                        ? "Gemini AI"
                        : "Rule-Based Fallback"}
                    </Badge>
                  </div>
                  <div className="rounded-xl bg-brand-cream/70 p-3 space-y-1.5">
                    <p className="text-xs font-semibold text-brand-forest">
                      Recommended Rescue Action:{" "}
                      {listing.latest_analysis.recommended_action_label ||
                        listing.latest_analysis.recommended_selling_priority}
                    </p>
                    {listing.latest_analysis.unsold_risk_score !== undefined && (
                      <p className="text-xs text-brand-text">
                        Heuristic Unsold-Crop Risk:{" "}
                        <strong>
                          {listing.latest_analysis.unsold_risk_score}/100 (
                          {(listing.latest_analysis.unsold_risk_level || "moderate").toUpperCase()})
                        </strong>{" "}
                        <span className="text-[11px] text-brand-muted">
                          (Rule-based estimate, not ML)
                        </span>
                      </p>
                    )}
                    {listing.latest_analysis.market_demand_context && (
                      <p className="text-[11px] text-brand-muted">
                        Matching Marketplace Demand:{" "}
                        <strong>
                          {listing.latest_analysis.market_demand_context.relevant_buyers_count ?? 0}{" "}
                          relevant buyer(s)
                        </strong>{" "}
                        •{" "}
                        {listing.latest_analysis.market_demand_context.active_requirement_matches ?? 0}{" "}
                        active crop requirement(s)
                        {listing.latest_analysis.market_demand_context.asking_vs_mandi_pct !== null &&
                          listing.latest_analysis.market_demand_context.asking_vs_mandi_pct !== undefined &&
                          ` • Asking ${
                            listing.latest_analysis.market_demand_context.asking_vs_mandi_pct > 0
                              ? "+"
                              : ""
                          }${listing.latest_analysis.market_demand_context.asking_vs_mandi_pct}% vs. mandi modal`}
                      </p>
                    )}
                    <p className="text-xs text-brand-muted">
                      Suggested Price Range:{" "}
                      <strong className="text-brand-text">
                        {formatINR(listing.latest_analysis.suggested_price_min)} –{" "}
                        {formatINR(listing.latest_analysis.suggested_price_max)}/kg
                      </strong>
                    </p>
                  </div>
                  <p className="text-xs leading-relaxed text-brand-text">
                    {listing.latest_analysis.spoilage_risk_summary}
                  </p>
                  <p className="text-xs leading-relaxed text-brand-muted">
                    {listing.latest_analysis.explanation}
                  </p>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-[11px] text-amber-900">
                    <strong>Confidence &amp; Scope:</strong>{" "}
                    {listing.latest_analysis.confidence_note}
                  </div>
                </>
              ) : (
                <p className="text-xs text-brand-muted">
                  No rescue assessment saved yet.
                </p>
              )}
            </CardContent>
          </Card>

          {loadingPriceAdvice ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Mandi Price Guidance</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 animate-pulse">
                <div className="h-4 w-32 rounded bg-stone-200" />
                <div className="h-14 rounded-xl bg-stone-100" />
              </CardContent>
            </Card>
          ) : priceAdvice && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    Mandi Price Guidance
                  </CardTitle>
                  <Badge
                    variant={
                      priceAdvice.is_sample_data
                        ? "warning"
                        : priceAdvice.data_status === "api_unavailable" ||
                          priceAdvice.data_status === "rate_limited"
                        ? "danger"
                        : priceAdvice.is_cached
                        ? "info"
                        : "green"
                    }
                  >
                    {priceAdvice.is_sample_data
                      ? "Sample Reference Data"
                      : priceAdvice.data_status === "api_unavailable" ||
                        priceAdvice.data_status === "rate_limited"
                      ? "Live Feed Unavailable"
                      : priceAdvice.is_cached
                      ? "Cached AGMARKNET Feed"
                      : "Live AGMARKNET Feed"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {priceAdvice.market_price?.modal_price_per_kg && (
                  <div className="rounded-xl bg-brand-cream/70 p-2.5">
                    <p className="font-semibold text-brand-forest">
                      {priceAdvice.market_price.mandi_name} (
                      {priceAdvice.market_price.district}, {priceAdvice.market_price.state})
                    </p>
                    <p className="mt-1 text-brand-text">
                      Min {formatINR(priceAdvice.market_price.min_price_per_kg)} •{" "}
                      <strong>Modal {formatINR(priceAdvice.market_price.modal_price_per_kg)}</strong> •{" "}
                      Max {formatINR(priceAdvice.market_price.max_price_per_kg)}/kg
                    </p>
                  </div>
                )}

                {priceAdvice.suggested_min_price_per_kg && (
                  <p className="font-semibold text-brand-forest">
                    AI Fair Range (Estimate):{" "}
                    {formatINR(priceAdvice.suggested_min_price_per_kg)} –{" "}
                    {formatINR(priceAdvice.suggested_max_price_per_kg)}/kg
                    {priceAdvice.suggested_starting_auction_price_per_kg && (
                      <span className="block font-medium text-brand-text">
                        Suggested Starting Auction Price:{" "}
                        {formatINR(priceAdvice.suggested_starting_auction_price_per_kg)}/kg
                      </span>
                    )}
                  </p>
                )}

                <p className="text-brand-muted">{priceAdvice.explanation}</p>
                <p className="text-brand-text">
                  <strong>Comparison:</strong> {priceAdvice.price_comparison}
                </p>

                {priceAdvice.nearby_mandis && priceAdvice.nearby_mandis.length > 1 && (
                  <div className="space-y-1 pt-1">
                    <p className="font-semibold text-brand-text">Nearby Mandis:</p>
                    {priceAdvice.nearby_mandis.slice(0, 3).map((m, idx) => (
                      <div
                        key={`${m.mandi_name}-${idx}`}
                        className="flex justify-between rounded-lg border border-[#E2E8E3] px-2 py-1"
                      >
                        <span className="text-brand-muted">
                          {m.mandi_name} ({m.district})
                        </span>
                        <span className="font-semibold text-brand-forest">
                          {formatINR(m.modal_price_per_kg)}/kg
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <p className="text-[11px] text-brand-muted">
                  Source: {priceAdvice.data_source}
                  {priceAdvice.last_updated
                    ? ` • Updated ${formatDateTime(priceAdvice.last_updated)}`
                    : ""}
                </p>
              </CardContent>
            </Card>
          )}

          {isOwner && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Users className="h-4 w-4 text-brand-green" />
                  Smart Matched Bulk Buyers
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {!matches?.length ? (
                  <p className="text-xs text-brand-muted">
                    No strong buyer matches computed yet.
                  </p>
                ) : (
                  matches.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-[#E2E8E3] bg-brand-cream/50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-brand-text">
                          {m.buyer_name}
                        </span>
                        <Badge variant="lime">{m.match_score}% Match</Badge>
                      </div>
                      <p className="mt-0.5 text-brand-muted">
                        {m.buyer_type_display} • {m.buyer_city}, {m.buyer_state}{" "}
                        • {m.quantity_range_label}
                      </p>
                      <ul className="mt-1.5 list-disc pl-4 text-[11px] text-brand-muted">
                        {m.reasons.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );

  if (user) {
    return (
      <AppShell
        title="Harvest Lot Details"
        subtitle="Check crop freshness, today's mandi rate, buyer matches, and auction offers"
      >
        {body}
      </AppShell>
    );
  }

  return (
    <div className="min-h-screen bg-brand-bg">
      <PublicNavbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {body}
      </main>
    </div>
  );
}
