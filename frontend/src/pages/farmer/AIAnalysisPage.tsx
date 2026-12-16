import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  BotMessageSquare,
  RefreshCw,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api, extractErrorMessage } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { UrgencyBadge } from "@/components/shared/UrgencyBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { EmptyState, LoadingState } from "@/components/ui/States";
import { formatINR } from "@/lib/utils";
import type {
  MarketAnalysisResponse,
  PaginatedResponse,
  StockAnalysis,
  StockListing,
} from "@/types";

interface ChatMessage {
  id: string;
  role: "assistant" | "user";
  text: string;
  badge?: string;
  badgeVariant?: "green" | "warning" | "neutral" | "lime";
  highlights?: string[];
  note?: string;
  actionTo?: string;
  actionLabel?: string;
  isError?: boolean;
}

const SUGGESTED_QUESTIONS = [
  "Which of my crops should I sell first?",
  "What is a fair price for my crop today?",
  "Check spoilage risk and storage advice",
  "Should I launch an auction now?",
];

const KNOWN_CROP_WORDS = [
  "tomato",
  "onion",
  "potato",
  "mango",
  "banana",
  "pomegranate",
  "chili",
  "chilli",
  "grapes",
  "spinach",
  "capsicum",
  "wheat",
  "rice",
  "cabbage",
];

function extractCropFromQuestion(text: string, fallbackCrop: string): string {
  const lower = text.toLowerCase();
  const matched = KNOWN_CROP_WORDS.find((w) => lower.includes(w));
  if (matched) {
    if (matched === "chili" || matched === "chilli") return "Green Chilli";
    return matched.charAt(0).toUpperCase() + matched.slice(1);
  }
  return fallbackCrop;
}

export function AIAnalysisPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const { data: stockData, isLoading: loadingStock } = useQuery({
    queryKey: ["my-stock-ai"],
    queryFn: async () =>
      (await api.get<PaginatedResponse<StockListing>>("/stock/?mine=true")).data,
  });

  const lots = stockData?.results || [];
  const [selectedLotId, setSelectedLotId] = useState<number | null>(null);
  const [question, setQuestion] = useState("");
  const [isResponding, setIsResponding] = useState(false);

  const activeLot =
    lots.find((l) => l.id === selectedLotId) || lots[0] || null;

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Namaste! I am your FarmRescue AI Helper. Ask me about crop freshness, when to sell, or today's government mandi prices—I will check your real harvest records and live mandi data for you.",
      badge: "Ready to Help",
      badgeVariant: "green",
    },
  ]);

  useEffect(() => {
    if (lots.length > 0 && selectedLotId === null) {
      setSelectedLotId(lots[0].id);
    }
  }, [lots, selectedLotId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isResponding]);

  const reanalyzeMutation = useMutation({
    mutationFn: async (listingId: number) =>
      (await api.post<StockAnalysis>("/ai/analyze-stock/", { stock_listing_id: listingId })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-stock-ai"] });
      toast.success("Crop freshness check updated.");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const askHelper = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isResponding) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setQuestion("");
    setIsResponding(true);

    const lower = trimmed.toLowerCase();
    const asksPrice =
      lower.includes("price") ||
      lower.includes("mandi") ||
      lower.includes("rate") ||
      lower.includes("worth") ||
      lower.includes("market") ||
      lower.includes("auction");

    try {
      // Case 1: Farmer has no stock lots or asks directly about market/mandi price for a crop
      if (asksPrice || !activeLot) {
        const cropTarget = extractCropFromQuestion(
          trimmed,
          activeLot?.crop_name || "Tomato"
        );
        const district =
          activeLot?.district || user?.farmer_profile?.district || "Nashik";
        const state =
          activeLot?.state || user?.farmer_profile?.state || "Maharashtra";

        const res = (
          await api.post<MarketAnalysisResponse>("/ai/market-analysis/", {
            crop_name: cropTarget,
            district,
            state,
            quality_grade: activeLot?.quality_grade || "grade_b",
            quantity_kg: activeLot ? Number(activeLot.quantity_in_kg) : 500,
            expected_price_per_kg: activeLot
              ? Number(activeLot.expected_price_per_kg)
              : null,
            include_trends: true,
          })
        ).data;

        const gov = res.government_market_data;
        const aiRec = res.ai_recommendation;
        const trend = res.price_trend;

        if (!gov.available) {
          setMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}`,
              role: "assistant",
              text:
                gov.error ||
                `I could not find live AGMARKNET mandi records for ${cropTarget} right now, so I did not guess a fake price.`,
              badge: "Mandi Feed Unavailable",
              badgeVariant: "warning",
              note: res.disclaimer,
              actionTo: "/farmer/market-prices",
              actionLabel: "Search Mandi Prices Manually",
            },
          ]);
        } else {
          const highlights: string[] = [
            `Mandi benchmark (${gov.matched_mandi?.mandi_name}, ${gov.matched_mandi?.district}): ${formatINR(gov.reference_modal_price_per_kg)}/kg (range ${formatINR(gov.reference_min_price_per_kg)} – ${formatINR(gov.reference_max_price_per_kg)}/kg).`,
          ];
          if (aiRec.suggested_min_price_per_kg) {
            highlights.push(
              `Estimated fair selling range: ${formatINR(aiRec.suggested_min_price_per_kg)} – ${formatINR(aiRec.suggested_max_price_per_kg)}/kg.`
            );
          }
          if (aiRec.suggested_starting_auction_price_per_kg) {
            highlights.push(
              `Optional auction starting price: ${formatINR(aiRec.suggested_starting_auction_price_per_kg)}/kg to attract early buyer bids.`
            );
          }
          if (trend.has_historical_data && trend.trend.pct_change !== null) {
            highlights.push(
              `Recent price direction: ${trend.trend.direction} (${trend.trend.pct_change > 0 ? "+" : ""}${trend.trend.pct_change}%).`
            );
          }

          setMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}`,
              role: "assistant",
              text: `${res.farmer_price_comparison.summary} ${
                res.insights?.[0] || ""
              }`,
              badge: gov.is_sample_data
                ? "Sample Mandi Data + Estimate"
                : "Verified AGMARKNET + AI Estimate",
              badgeVariant: gov.is_sample_data ? "warning" : "green",
              highlights,
              note: res.unsold_risk_signals.prediction_scope_note,
              actionTo: activeLot ? `/stock/${activeLot.id}` : "/farmer/market-prices",
              actionLabel: activeLot
                ? `Open ${activeLot.crop_name} Lot`
                : "View Full Mandi Table",
            },
          ]);
        }
      } else {
        // Case 2: Freshness / urgency / "which crop to sell first" using real StockAnalysis API
        // Pick most urgent lot if user asks "which crop"
        let targetLot = activeLot;
        if (lower.includes("which") || lower.includes("first")) {
          const priorityOrder: Record<string, number> = {
            critical: 4,
            high: 3,
            moderate: 2,
            low: 1,
          };
          const sortedLots = [...lots].sort((a, b) => {
            const pa = priorityOrder[a.latest_analysis?.urgency_level || ""] || 0;
            const pb = priorityOrder[b.latest_analysis?.urgency_level || ""] || 0;
            return pb - pa;
          });
          targetLot = sortedLots[0] || activeLot;
        }

        const analysis = (
          await api.post<StockAnalysis>("/ai/analyze-stock/", {
            stock_listing_id: targetLot.id,
          })
        ).data;
        qc.invalidateQueries({ queryKey: ["my-stock-ai"] });

        const urgencyMap: Record<string, string> = {
          critical: "Sell immediately (Critical freshness urgency)",
          high: "Sell within 24 hours (High urgency)",
          moderate: "Good to sell in 1–2 days (Moderate urgency)",
          low: "Healthy condition (Low urgency)",
        };

        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            text: `For your ${targetLot.crop_name} (${targetLot.quantity} ${targetLot.unit} in ${targetLot.district}): ${
              urgencyMap[analysis.urgency_level] || analysis.recommended_selling_priority
            }. ${analysis.spoilage_risk_summary}`,
            badge: analysis.is_ai_generated
              ? "Gemini AI Assessment"
              : "Rule-Based Assessment",
            badgeVariant: analysis.is_ai_generated ? "lime" : "neutral",
            highlights: [
              `Recommended action: ${analysis.recommended_selling_priority}`,
              `Suggested selling range: ${formatINR(analysis.suggested_price_min)} – ${formatINR(analysis.suggested_price_max)}/kg`,
              `Best buyers for this lot: ${(analysis.suggested_buyer_categories || []).join(", ")}`,
            ],
            note: analysis.confidence_note,
            actionTo: `/stock/${targetLot.id}`,
            actionLabel: targetLot.active_auction_id
              ? "View Live Auction"
              : `Open ${targetLot.crop_name} & Launch Auction`,
          },
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          text: extractErrorMessage(
            err,
            "I couldn't reach the analysis service right now. Please try again in a moment."
          ),
          badge: "Connection Issue",
          badgeVariant: "warning",
          isError: true,
        },
      ]);
    } finally {
      setIsResponding(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    askHelper(question);
  };

  return (
    <AppShell
      title="AI Farm Helper"
      subtitle="Ask simple questions about crop freshness, mandi prices, and selling next steps"
      actions={
        <Link to="/farmer/add-stock">
          <Button size="sm" variant="outline">
            Add New Crop
          </Button>
        </Link>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left/Main: Conversational Chat Experience */}
        <Card className="flex flex-col lg:col-span-8">
          {/* Context Crop Selector */}
          <div className="border-b border-[#E3EAE5] bg-brand-cream/60 px-5 py-3.5">
            <p className="text-xs font-semibold text-brand-muted">
              Ask about one of your harvests (or type any crop name below):
            </p>
            {loadingStock ? (
              <div className="mt-2 h-8 w-48 animate-pulse rounded-lg bg-stone-200" />
            ) : lots.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {lots.slice(0, 6).map((lot) => {
                  const active = activeLot?.id === lot.id;
                  return (
                    <button
                      key={lot.id}
                      type="button"
                      onClick={() => setSelectedLotId(lot.id)}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                        active
                          ? "border-brand-forest bg-brand-forest text-white"
                          : "border-[#CBD6CE] bg-white text-brand-text hover:bg-emerald-50"
                      }`}
                    >
                      <span>
                        {lot.crop_name} ({lot.quantity} {lot.unit})
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="mt-1 text-xs text-brand-muted">
                No crop lots listed yet—you can still ask about mandi prices for Tomato, Onion, Mango, or any crop.
              </p>
            )}
          </div>

          {/* Chat Messages */}
          <div
            className="flex-1 space-y-4 overflow-y-auto p-5"
            style={{ minHeight: "340px", maxHeight: "520px" }}
            aria-live="polite"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {msg.role === "assistant" && (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-brand-forest">
                    {msg.isError ? (
                      <AlertTriangle className="h-4 w-4 text-amber-700" />
                    ) : (
                      <BotMessageSquare className="h-4 w-4" />
                    )}
                  </div>
                )}

                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed sm:text-[15px] ${
                    msg.role === "user"
                      ? "bg-brand-forest text-white"
                      : msg.isError
                      ? "border border-red-200 bg-red-50 text-red-900"
                      : "border border-[#E3EAE5] bg-brand-cream/70 text-brand-text"
                  }`}
                >
                  {msg.badge && (
                    <div className="mb-2">
                      <Badge variant={msg.badgeVariant || "neutral"}>
                        {msg.badge}
                      </Badge>
                    </div>
                  )}

                  <p>{msg.text}</p>

                  {msg.highlights && msg.highlights.length > 0 && (
                    <ul className="mt-2.5 list-disc space-y-1 pl-5 text-xs sm:text-sm">
                      {msg.highlights.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  )}

                  {msg.note && (
                    <p className="mt-2.5 border-t border-black/10 pt-2 text-xs text-brand-muted">
                      {msg.note}
                    </p>
                  )}

                  {msg.actionTo && msg.actionLabel && (
                    <div className="mt-3">
                      <Link to={msg.actionTo}>
                        <Button size="sm" variant="outline">
                          {msg.actionLabel} →
                        </Button>
                      </Link>
                    </div>
                  )}
                </div>

                {msg.role === "user" && (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-forest text-white">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))}

            {isResponding && (
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-brand-forest">
                  <Sparkles className="h-4 w-4 animate-pulse" />
                </div>
                <div className="rounded-2xl border border-[#E3EAE5] bg-brand-cream/70 px-4 py-3 text-sm text-brand-muted">
                  Checking your harvest details and mandi rates...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Suggested Farmer Questions + Easy Input */}
          <div className="space-y-3 border-t border-[#E3EAE5] bg-white p-4">
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isResponding}
                  onClick={() => askHelper(q)}
                  className="min-h-[36px] rounded-full border border-[#CBD6CE] bg-brand-cream/60 px-3 py-1 text-xs font-medium text-brand-forest transition hover:bg-emerald-50 disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="flex gap-2">
              <label htmlFor="ai-helper-input" className="sr-only">
                Ask FarmRescue AI Helper a question
              </label>
              <input
                id="ai-helper-input"
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask a question (e.g., What is today's Onion price?)"
                className="min-h-[48px] flex-1 rounded-xl border border-[#CBD6CE] bg-white px-4 py-2.5 text-base text-brand-text placeholder:text-brand-muted/75 focus:border-brand-forest focus:outline-none focus:ring-2 focus:ring-brand-forest/20 sm:text-sm"
              />
              <Button
                type="submit"
                size="lg"
                disabled={!question.trim() || isResponding}
                isLoading={isResponding}
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Ask</span>
              </Button>
            </form>
          </div>
        </Card>

        {/* Right: Saved Harvest Freshness Checks */}
        <div className="space-y-4 lg:col-span-4">
          <Card>
            <CardContent className="space-y-3 p-5">
              <h2 className="font-display text-base font-bold text-brand-forest">
                Your Harvest Freshness Checks
              </h2>
              {loadingStock ? (
                <LoadingState message="Loading crops..." />
              ) : lots.length === 0 ? (
                <EmptyState
                  icon={<BotMessageSquare className="h-5 w-5" />}
                  title="No harvests yet"
                  description="Add a harvest lot to track spoilage urgency."
                  action={
                    <Link to="/farmer/add-stock">
                      <Button size="sm">List Crop</Button>
                    </Link>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {lots.map((lot) => {
                    const a = lot.latest_analysis;
                    return (
                      <div
                        key={lot.id}
                        className="rounded-xl border border-[#E3EAE5] bg-brand-cream/50 p-3.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-brand-forest">
                              {lot.crop_name} ({lot.quantity} {lot.unit})
                            </p>
                            <p className="text-brand-muted">
                              {lot.storage_conditions}
                            </p>
                          </div>
                          <UrgencyBadge level={a?.urgency_level} />
                        </div>

                        {a && (
                          <p className="mt-2 text-brand-text">
                            {a.recommended_selling_priority}
                          </p>
                        )}

                        <div className="mt-3 flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => reanalyzeMutation.mutate(lot.id)}
                            isLoading={reanalyzeMutation.isPending}
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Re-check
                          </Button>
                          <Link to={`/stock/${lot.id}`}>
                            <Button size="sm" variant="ghost">
                              Open Lot →
                            </Button>
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
