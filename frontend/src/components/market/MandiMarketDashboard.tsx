import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  BrainCircuit,
  Calendar,
  Clock,
  Info,
  MapPin,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/services/api";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { formatDate, formatDateTime, formatINR } from "@/lib/utils";
import type {
  MarketAnalysisResponse,
  MarketPrice,
  MarketPricesResponse,
} from "@/types";

const QUICK_CROPS = [
  "Tomato",
  "Onion",
  "Potato",
  "Mango",
  "Banana",
  "Pomegranate",
  "Green Chilli",
  "Grapes",
  "Cabbage",
  "Wheat",
];

const COMMON_STATES = [
  "Maharashtra",
  "Gujarat",
  "Karnataka",
  "Madhya Pradesh",
  "Punjab",
  "Uttar Pradesh",
  "Rajasthan",
  "Tamil Nadu",
  "Andhra Pradesh",
  "Telangana",
  "West Bengal",
  "Haryana",
];

type SortColumn =
  | "crop_name"
  | "mandi_name"
  | "district"
  | "arrival_date"
  | "min_price_per_kg"
  | "modal_price_per_kg"
  | "max_price_per_kg";

type SortDirection = "ascending" | "descending";

const textCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

function DataProvenanceBadge({
  dataStatus,
  isSampleData,
  isCached,
}: {
  dataStatus?: string;
  isSampleData?: boolean;
  isCached?: boolean;
}) {
  if (isSampleData) {
    return <Badge variant="warning">Sample Reference Data (Demo)</Badge>;
  }
  if (dataStatus === "api_unavailable" || dataStatus === "rate_limited" || dataStatus === "auth_error") {
    return <Badge variant="danger">AGMARKNET Unavailable</Badge>;
  }
  if (isCached || dataStatus === "cached_stale" || dataStatus === "live_cached") {
    return (
      <Badge variant={dataStatus === "cached_stale" ? "warning" : "info"}>
        {dataStatus === "cached_stale"
          ? "Cached AGMARKNET Snapshot (Fallback)"
          : "Live AGMARKNET (Cached)"}
      </Badge>
    );
  }
  return <Badge variant="green">Live AGMARKNET Feed (data.gov.in)</Badge>;
}

function MandiMarketSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading market prices">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-2xl border border-[#E2E8E3] bg-white p-5"
          >
            <div className="h-3 w-28 rounded bg-stone-200" />
            <div className="mt-4 h-7 w-24 rounded bg-stone-200" />
            <div className="mt-2 h-3 w-36 rounded bg-stone-100" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="h-72 animate-pulse rounded-2xl border border-[#E2E8E3] bg-white lg:col-span-7" />
        <div className="h-72 animate-pulse rounded-2xl border border-[#E2E8E3] bg-white lg:col-span-5" />
      </div>
      <div className="h-64 animate-pulse rounded-2xl border border-[#E2E8E3] bg-white" />
    </div>
  );
}

export function MandiMarketDashboard({
  initialCrop = "Tomato",
}: {
  initialCrop?: string;
}) {
  const { user } = useAuth();
  const profileDistrict = user?.farmer_profile?.district || "";
  const profileState = user?.farmer_profile?.state || "";

  // Draft form state
  const [cropInput, setCropInput] = useState(initialCrop);
  const [stateInput, setStateInput] = useState(profileState);
  const [districtInput, setDistrictInput] = useState(profileDistrict);
  const [mandiInput, setMandiInput] = useState("");
  const [dateInput, setDateInput] = useState("");
  const [expectedPriceInput, setExpectedPriceInput] = useState("");
  const [qualityGradeInput, setQualityGradeInput] = useState<
    "grade_a" | "grade_b" | "processing"
  >("grade_b");

  // Committed query filters (submitted explicitly or via quick chips)
  const [filters, setFilters] = useState({
    crop: initialCrop,
    state: profileState,
    district: profileDistrict,
    market: "",
    date: "",
    expectedPrice: "",
    qualityGrade: "grade_b" as "grade_a" | "grade_b" | "processing",
  });

  // Sortable table state
  const [sortCol, setSortCol] = useState<SortColumn>("modal_price_per_kg");
  const [sortDir, setSortDir] = useState<SortDirection>("descending");
  const [sortAnnouncement, setSortAnnouncement] = useState("");

  const {
    data: pricesData,
    isLoading: loadingPrices,
    isError: isPricesError,
    refetch: refetchPrices,
    isFetching: fetchingPrices,
  } = useQuery({
    queryKey: [
      "mandi-prices",
      filters.crop,
      filters.state,
      filters.district,
      filters.market,
      filters.date,
    ],
    queryFn: async () => {
      const params: Record<string, string | number> = { limit: 50 };
      if (filters.crop) params.crop = filters.crop;
      if (filters.state) params.state = filters.state;
      if (filters.district) params.district = filters.district;
      if (filters.market) params.market = filters.market;
      if (filters.date) params.date = filters.date;
      return (await api.get<MarketPricesResponse>("/ai/market-prices/", { params })).data;
    },
  });

  const {
    data: analysisData,
    isLoading: loadingAnalysis,
    refetch: refetchAnalysis,
    isFetching: fetchingAnalysis,
  } = useQuery({
    queryKey: [
      "mandi-analysis",
      filters.crop,
      filters.state,
      filters.district,
      filters.market,
      filters.qualityGrade,
      filters.expectedPrice,
    ],
    queryFn: async () => {
      const payload: Record<string, unknown> = {
        crop_name: filters.crop || "Tomato",
        state: filters.state,
        district: filters.district,
        market: filters.market,
        quality_grade: filters.qualityGrade,
        quantity_kg: 500,
        include_trends: true,
      };
      if (filters.expectedPrice && Number(filters.expectedPrice) > 0) {
        payload.expected_price_per_kg = Number(filters.expectedPrice);
      }
      return (await api.post<MarketAnalysisResponse>("/ai/market-analysis/", payload)).data;
    },
    enabled: Boolean(user && (filters.crop || "").trim().length >= 2),
  });

  const handleApplyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    setFilters({
      crop: cropInput.trim(),
      state: stateInput.trim(),
      district: districtInput.trim(),
      market: mandiInput.trim(),
      date: dateInput.trim(),
      expectedPrice: expectedPriceInput.trim(),
      qualityGrade: qualityGradeInput,
    });
  };

  const handleResetFilters = () => {
    setCropInput("Tomato");
    setStateInput("");
    setDistrictInput("");
    setMandiInput("");
    setDateInput("");
    setExpectedPriceInput("");
    setQualityGradeInput("grade_b");
    setFilters({
      crop: "Tomato",
      state: "",
      district: "",
      market: "",
      date: "",
      expectedPrice: "",
      qualityGrade: "grade_b",
    });
  };

  const handleQuickCrop = (crop: string) => {
    setCropInput(crop);
    setFilters((prev) => ({ ...prev, crop }));
  };

  const handleUseMyLocation = () => {
    setStateInput(profileState);
    setDistrictInput(profileDistrict);
    setMandiInput("");
    setFilters((prev) => ({
      ...prev,
      state: profileState,
      district: profileDistrict,
      market: "",
    }));
  };

  // Combine table rows: prefer exact query results; if empty and nearby mandis exist from analysis, show clearly
  const rawRows: MarketPrice[] = useMemo(() => {
    return pricesData?.results || [];
  }, [pricesData]);

  const sortedRows = useMemo(() => {
    const copy = [...rawRows];
    const factor = sortDir === "ascending" ? 1 : -1;
    copy.sort((a, b) => {
      if (
        sortCol === "min_price_per_kg" ||
        sortCol === "modal_price_per_kg" ||
        sortCol === "max_price_per_kg"
      ) {
        const av = parseFloat(String(a[sortCol] || 0));
        const bv = parseFloat(String(b[sortCol] || 0));
        return factor * (av - bv);
      }
      const av = String(a[sortCol] || "");
      const bv = String(b[sortCol] || "");
      return factor * textCollator.compare(av, bv);
    });
    return copy;
  }, [rawRows, sortCol, sortDir]);

  const handleSort = (col: SortColumn, label: string) => {
    const nextDir: SortDirection =
      sortCol === col && sortDir === "ascending" ? "descending" : "ascending";
    setSortCol(col);
    setSortDir(nextDir);
    setSortAnnouncement(`Sorted by ${label}, ${nextDir}, ${sortedRows.length} rows`);
  };

  const renderSortIcon = (col: SortColumn) => {
    if (sortCol !== col) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-brand-muted/70" aria-hidden="true" />;
    }
    return sortDir === "ascending" ? (
      <ArrowUp className="h-3.5 w-3.5 text-brand-forest" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-brand-forest" aria-hidden="true" />
    );
  };

  const gov = analysisData?.government_market_data;
  const aiRec = analysisData?.ai_recommendation;
  const trend = analysisData?.price_trend;
  const summary = pricesData?.summary;

  const isApiBlocked =
    pricesData?.data_status === "api_unavailable" ||
    pricesData?.data_status === "rate_limited" ||
    pricesData?.data_status === "auth_error";

  const stateOptions = useMemo(() => {
    const merged = new Set([
      ...COMMON_STATES,
      ...(pricesData?.available_filters?.states || []),
      ...(profileState ? [profileState] : []),
    ]);
    return Array.from(merged).sort();
  }, [pricesData, profileState]);

  const districtOptions = useMemo(() => {
    const merged = new Set([
      ...(pricesData?.available_filters?.districts || []),
      ...(gov?.nearby_mandis?.map((m) => m.district).filter(Boolean) || []),
      ...(profileDistrict ? [profileDistrict] : []),
    ]);
    return Array.from(merged).sort();
  }, [pricesData, gov, profileDistrict]);

  const mandiOptions = useMemo(() => {
    const merged = new Set([
      ...(pricesData?.available_filters?.markets || []),
      ...(gov?.nearby_mandis?.map((m) => m.mandi_name).filter(Boolean) || []),
    ]);
    return Array.from(merged).sort();
  }, [pricesData, gov]);

  const isLoadingAny = loadingPrices && loadingAnalysis;

  return (
    <section className="space-y-6" aria-label="Government Agricultural Market Intelligence">
      {/* Header & Provenance Banner */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-xl text-brand-forest">
                Indian Mandi Price Intelligence (AGMARKNET)
              </CardTitle>
              <DataProvenanceBadge
                dataStatus={pricesData?.data_status}
                isSampleData={pricesData?.is_sample_data}
                isCached={pricesData?.is_cached}
              />
            </div>
            <CardDescription className="mt-1">
              Official mandi reference prices from data.gov.in AGMARKNET converted from ₹/Quintal to ₹/kg,
              paired with transparent price comparison and trend analysis.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-brand-muted">
            <span className="inline-flex items-center gap-1 rounded-lg bg-brand-cream px-2.5 py-1.5">
              <Clock className="h-3.5 w-3.5 text-brand-forest" />
              Updated:{" "}
              {pricesData?.last_updated
                ? formatDateTime(pricesData.last_updated)
                : pricesData?.checked_at
                ? formatDateTime(pricesData.checked_at)
                : "—"}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={fetchingPrices || fetchingAnalysis}
              onClick={() => {
                refetchPrices();
                refetchAnalysis();
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        </CardHeader>

        {/* Search & Filters (<search><form> per modern web guidance) */}
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-brand-muted">Quick crops:</span>
            {QUICK_CROPS.map((crop) => {
              const active = filters.crop.toLowerCase() === crop.toLowerCase();
              return (
                <button
                  key={crop}
                  type="button"
                  onClick={() => handleQuickCrop(crop)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                    active
                      ? "border-brand-forest bg-brand-forest text-white"
                      : "border-[#CBD6CE] bg-white text-brand-text hover:bg-brand-cream"
                  }`}
                >
                  {crop}
                </button>
              );
            })}
          </div>

          <div role="search">
            <form
              onSubmit={handleApplyFilters}
              className="grid gap-3 rounded-2xl border border-[#E2E8E3] bg-brand-cream/55 p-4 sm:grid-cols-2 lg:grid-cols-6"
              aria-label="Search and filter government mandi prices"
            >
              <Input
                label="Crop / Commodity"
                name="crop"
                list="agmarknet-crop-options"
                placeholder="e.g. Tomato, Onion, Wheat"
                value={cropInput}
                onChange={(e) => setCropInput(e.target.value)}
              />
              <datalist id="agmarknet-crop-options">
                {QUICK_CROPS.map((c) => (
                  <option key={c} value={c} />
                ))}
                {(pricesData?.available_filters?.commodities || []).map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>

              <Input
                label="State"
                name="state"
                list="agmarknet-state-options"
                placeholder="All States"
                value={stateInput}
                onChange={(e) => setStateInput(e.target.value)}
              />
              <datalist id="agmarknet-state-options">
                {stateOptions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>

              <Input
                label="District"
                name="district"
                list="agmarknet-district-options"
                placeholder="All Districts"
                value={districtInput}
                onChange={(e) => setDistrictInput(e.target.value)}
              />
              <datalist id="agmarknet-district-options">
                {districtOptions.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>

              <Input
                label="Mandi / Market"
                name="market"
                list="agmarknet-mandi-options"
                placeholder="All Mandis"
                value={mandiInput}
                onChange={(e) => setMandiInput(e.target.value)}
              />
              <datalist id="agmarknet-mandi-options">
                {mandiOptions.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>

              <Input
                label="Arrival Date"
                name="date"
                type="date"
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
              />

              <div className="flex flex-col justify-end gap-2">
                <Button type="submit" className="w-full">
                  <Search className="h-4 w-4" />
                  Search Mandis
                </Button>
                <div className="flex gap-2">
                  {(profileDistrict || profileState) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="flex-1 text-xs"
                      onClick={handleUseMyLocation}
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      My Area
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1 text-xs"
                    onClick={handleResetFilters}
                  >
                    Reset
                  </Button>
                </div>
              </div>
            </form>
          </div>

          {pricesData?.notice && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                isApiBlocked
                  ? "border-red-200 bg-red-50/70 text-red-900"
                  : pricesData.is_sample_data || pricesData.data_status === "cached_stale"
                  ? "border-amber-200 bg-amber-50/70 text-amber-900"
                  : "border-emerald-200 bg-emerald-50/60 text-emerald-950"
              }`}
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">{pricesData.notice}</p>
                <p className="mt-0.5 opacity-80">Source: {pricesData.source_name}</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {isLoadingAny ? (
        <MandiMarketSkeleton />
      ) : isPricesError ? (
        <ErrorState
          title="Could not load government market data"
          message="There was a network or server error retrieving mandi prices. Please retry."
          onRetry={() => refetchPrices()}
        />
      ) : isApiBlocked && rawRows.length === 0 ? (
        <ErrorState
          title="AGMARKNET Government API Temporarily Unavailable"
          message={
            pricesData?.error ||
            "The data.gov.in market API did not respond or reached its rate limit. No synthetic live prices are shown."
          }
          onRetry={() => {
            refetchPrices();
            refetchAnalysis();
          }}
        />
      ) : (
        <>
          {/* Market Price Summary Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">
                    Average Modal Price ({filters.crop || "All Crops"})
                  </span>
                  <BarChart3 className="h-4 w-4 text-brand-green" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-brand-forest">
                  {summary?.avg_modal_price_per_kg
                    ? `${formatINR(summary.avg_modal_price_per_kg)}/kg`
                    : gov?.reference_modal_price_per_kg
                    ? `${formatINR(gov.reference_modal_price_per_kg)}/kg`
                    : "—"}
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  Range: {formatINR(summary?.avg_min_price_per_kg)} –{" "}
                  {formatINR(summary?.avg_max_price_per_kg)}/kg
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">Mandi Modal Spread</span>
                  <MapPin className="h-4 w-4 text-brand-forest" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-brand-text">
                  {summary?.lowest_modal_price_per_kg
                    ? `${formatINR(summary.lowest_modal_price_per_kg)} – ${formatINR(
                        summary.highest_modal_price_per_kg
                      )}`
                    : "—"}
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  Across {summary?.markets_count ?? 0} mandi(s) in {summary?.states_count ?? 0} state(s)
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">Historical Price Trend</span>
                  {trend?.trend?.direction === "falling" ? (
                    <TrendingDown className="h-4 w-4 text-brand-danger" />
                  ) : (
                    <TrendingUp className="h-4 w-4 text-brand-green" />
                  )}
                </div>
                <p className="mt-2 font-display text-2xl font-bold capitalize text-brand-forest">
                  {trend?.trend?.direction === "insufficient_data"
                    ? "Limited History"
                    : trend?.trend?.direction || "—"}
                  {trend?.trend?.pct_change !== null &&
                  trend?.trend?.pct_change !== undefined
                    ? ` (${trend.trend.pct_change > 0 ? "+" : ""}${trend.trend.pct_change}%)`
                    : ""}
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  {trend?.has_historical_data
                    ? `${trend.trend.data_points} arrival dates (${formatDate(
                        trend.trend.start_date
                      )} – ${formatDate(trend.trend.end_date)})`
                    : trend?.notice || "Requires multi-day AGMARKNET records"}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-brand-muted">
                  <span className="text-xs font-medium">
                    AI Reference &amp; Auction Opener
                  </span>
                  <BrainCircuit className="h-4 w-4 text-brand-green" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-brand-forest">
                  {aiRec?.suggested_starting_auction_price_per_kg
                    ? `${formatINR(aiRec.suggested_starting_auction_price_per_kg)}/kg`
                    : "—"}
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  {aiRec?.suggested_min_price_per_kg
                    ? `Est. Fair Range: ${formatINR(aiRec.suggested_min_price_per_kg)} – ${formatINR(
                        aiRec.suggested_max_price_per_kg
                      )}/kg`
                    : "Select a crop to compute estimate"}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Trend Chart & AI Market Analysis Split */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Historical Mandi Price Trend (₹/kg)</CardTitle>
                    <CardDescription>
                      Actual daily modal, minimum, and maximum prices from AGMARKNET records
                    </CardDescription>
                  </div>
                  {trend?.series?.length ? (
                    <Badge variant="neutral">{trend.series.length} dates</Badge>
                  ) : null}
                </div>
              </CardHeader>
              <CardContent className="h-80">
                {loadingAnalysis ? (
                  <div className="h-full animate-pulse rounded-xl bg-stone-100" />
                ) : trend?.series?.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trend.series}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E3" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        tickFormatter={(v) => `₹${v}`}
                      />
                      <Tooltip
                        formatter={(value: number, name: string) => [
                          `₹${value.toFixed(2)}/kg`,
                          name,
                        ]}
                      />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="modal_price_per_kg"
                        name="Modal ₹/kg"
                        stroke="#14532D"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="min_price_per_kg"
                        name="Min ₹/kg"
                        stroke="#94A3B8"
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                      />
                      <Line
                        type="monotone"
                        dataKey="max_price_per_kg"
                        name="Max ₹/kg"
                        stroke="#16A34A"
                        strokeWidth={1.5}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState
                    icon={<Calendar className="h-6 w-6" />}
                    title="No multi-day historical series available"
                    description={
                      trend?.notice ||
                      "No historical records matched this crop and location combination."
                    }
                  />
                )}
              </CardContent>
            </Card>

            {/* AI Market Analysis & Expected Price Comparison */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2">
                    <BrainCircuit className="h-5 w-5 text-brand-green" />
                    AI Market Analysis
                  </CardTitle>
                  <Badge variant="lime">Estimate vs. Gov Data</Badge>
                </div>
                <CardDescription>
                  Compare your expected selling price against nearby mandi prices
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="Your Expected Price (₹/kg)"
                    name="expectedPrice"
                    type="number"
                    step="0.5"
                    placeholder="e.g. 22"
                    value={expectedPriceInput}
                    onChange={(e) => setExpectedPriceInput(e.target.value)}
                  />
                  <Select
                    label="Produce Grade"
                    name="qualityGrade"
                    value={qualityGradeInput}
                    onChange={(e) =>
                      setQualityGradeInput(
                        e.target.value as "grade_a" | "grade_b" | "processing"
                      )
                    }
                  >
                    <option value="grade_a">Grade A (Premium)</option>
                    <option value="grade_b">Grade B (Standard)</option>
                    <option value="processing">Processing Grade</option>
                  </Select>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  isLoading={fetchingAnalysis}
                  onClick={() =>
                    setFilters((prev) => ({
                      ...prev,
                      expectedPrice: expectedPriceInput.trim(),
                      qualityGrade: qualityGradeInput,
                    }))
                  }
                >
                  Compare My Price
                </Button>

                {analysisData ? (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-[#DCE5DE] bg-brand-cream/70 p-3">
                      <p className="font-semibold text-brand-forest">
                        Price Comparison ({analysisData.farmer_price_comparison.status.replace("_", " ")})
                      </p>
                      <p className="mt-1 text-brand-text">
                        {analysisData.farmer_price_comparison.summary}
                      </p>
                    </div>

                    {analysisData.insights?.length > 0 && (
                      <ul className="space-y-1.5 pl-4 text-brand-text list-disc">
                        {analysisData.insights.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    )}

                    <div className="rounded-xl border border-amber-200 bg-amber-50/75 p-3 text-[11px] text-amber-950">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                        Unsold Risk Signal Scope
                      </p>
                      <p className="mt-1">
                        {analysisData.unsold_risk_signals.prediction_scope_note}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-brand-muted">
                    Select a crop above to generate AI market analysis.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Price Comparison Table */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Mandi Price Comparison Table</CardTitle>
                  <CardDescription>
                    Click column headers to sort by commodity, mandi, location, arrival date, or price (₹/kg &amp; ₹/Quintal).
                  </CardDescription>
                </div>
                <Badge variant="neutral">
                  Showing {sortedRows.length} of {pricesData?.total ?? sortedRows.length} records
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              {sortedRows.length === 0 ? (
                <EmptyState
                  title="No mandi records matched your filters"
                  description="Try clearing the district, mandi, or date filter, or search using standard AGMARKNET commodity names (e.g., Onion, Tomato, Potato, Green Chilli)."
                  action={
                    <Button type="button" variant="outline" onClick={handleResetFilters}>
                      Reset Filters
                    </Button>
                  }
                />
              ) : (
                <>
                  <div role="status" className="sr-only">
                    {sortAnnouncement}
                  </div>
                  <div
                    tabIndex={0}
                    role="region"
                    aria-labelledby="mandi-table-caption"
                    className="max-h-[480px] overflow-auto rounded-xl border border-[#E2E8E3]"
                  >
                    <table className="min-w-[740px] w-full border-collapse text-left text-sm">
                      <caption id="mandi-table-caption" className="sr-only">
                        Government AGMARKNET mandi price comparison across markets
                      </caption>
                      <thead className="sticky top-0 z-10 bg-brand-cream text-xs font-semibold uppercase tracking-wide text-brand-forest">
                        <tr>
                          {(
                            [
                              ["crop_name", "Commodity / Variety"],
                              ["mandi_name", "Mandi"],
                              ["district", "District / State"],
                              ["arrival_date", "Arrival Date"],
                              ["min_price_per_kg", "Min (₹/kg)"],
                              ["modal_price_per_kg", "Modal (₹/kg)"],
                              ["max_price_per_kg", "Max (₹/kg)"],
                            ] as [SortColumn, string][]
                          ).map(([col, label]) => (
                            <th
                              key={col}
                              scope="col"
                              aria-sort={sortCol === col ? sortDir : undefined}
                              className="border-b border-[#DCE5DE] p-0"
                            >
                              <button
                                type="button"
                                aria-description="Sortable"
                                onClick={() => handleSort(col, label)}
                                className="flex w-full items-center justify-between gap-1.5 px-3.5 py-3 text-left font-semibold hover:bg-emerald-950/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-forest"
                              >
                                <span>{label}</span>
                                {renderSortIcon(col)}
                              </button>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2EF] bg-white">
                        {sortedRows.map((row, idx) => (
                          <tr
                            key={`${row.mandi_name}-${row.crop_name}-${row.variety || ""}-${row.arrival_date || idx}-${idx}`}
                            className="hover:bg-brand-cream/40"
                          >
                            <td className="px-3.5 py-3 font-medium text-brand-text">
                              <div>{row.crop_name}</div>
                              {(row.variety || row.grade) && (
                                <div className="text-xs text-brand-muted">
                                  {[row.variety, row.grade].filter(Boolean).join(" • ")}
                                </div>
                              )}
                            </td>
                            <td className="px-3.5 py-3 font-medium text-brand-forest">
                              {row.mandi_name}
                            </td>
                            <td className="px-3.5 py-3 text-brand-muted">
                              {row.district}
                              {row.state ? `, ${row.state}` : ""}
                            </td>
                            <td className="px-3.5 py-3 text-xs text-brand-muted">
                              {row.arrival_date ? formatDate(row.arrival_date) : formatDate(row.recorded_at)}
                            </td>
                            <td className="px-3.5 py-3 tabular-nums">
                              <div className="font-medium">{formatINR(row.min_price_per_kg)}</div>
                              {row.min_price_per_quintal && (
                                <div className="text-[11px] text-brand-muted">
                                  ₹{row.min_price_per_quintal}/qtl
                                </div>
                              )}
                            </td>
                            <td className="px-3.5 py-3 tabular-nums">
                              <div className="font-bold text-brand-forest">
                                {formatINR(row.modal_price_per_kg)}
                              </div>
                              {row.modal_price_per_quintal && (
                                <div className="text-[11px] text-brand-muted">
                                  ₹{row.modal_price_per_quintal}/qtl
                                </div>
                              )}
                            </td>
                            <td className="px-3.5 py-3 tabular-nums">
                              <div className="font-medium">{formatINR(row.max_price_per_kg)}</div>
                              {row.max_price_per_quintal && (
                                <div className="text-[11px] text-brand-muted">
                                  ₹{row.max_price_per_quintal}/qtl
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </section>
  );
}
