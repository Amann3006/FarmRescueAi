import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  BrainCircuit,
  Clock,
  Gavel,
  MapPin,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Upload,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api, extractErrorMessage } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { formatDate, formatDateTime, formatINR } from "@/lib/utils";
import type {
  CropCategory,
  Farm,
  PaginatedResponse,
  RecommendPriceResponse,
  StockListing,
} from "@/types";

const UNIT_TO_KG: Record<StockForm["unit"], number> = {
  kg: 1,
  quintal: 100,
  ton: 1000,
  crate: 20,
};

const SUGGESTED_CROPS = [
  "Tomato",
  "Onion",
  "Potato",
  "Mango",
  "Banana",
  "Pomegranate",
  "Green Chilli",
  "Grapes",
  "Capsicum",
  "Cabbage",
  "Wheat",
  "Rice",
];

const SUGGESTED_STATES = [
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
];

const stockSchema = z.object({
  crop_name: z.string().min(2, "Crop name is required"),
  category: z.string().optional(),
  farm: z.string().optional(),
  quantity: z.string().min(1, "Quantity is required"),
  unit: z.enum(["kg", "quintal", "ton", "crate"]),
  quality_grade: z.enum(["grade_a", "grade_b", "processing"]),
  harvest_date: z.string().min(1, "Harvest date is required"),
  preferred_pickup_date: z.string().optional(),
  location_name: z.string().min(2, "Location is required"),
  district: z.string().min(2, "District is required"),
  state: z.string().min(2, "State is required"),
  expected_price_per_kg: z.string().min(1, "Expected price is required"),
  minimum_acceptable_price: z.string().min(1, "Minimum price is required"),
  storage_conditions: z.string().min(2, "Storage condition is required"),
  storage_temperature_c: z.string().optional(),
  storage_humidity_pct: z.string().optional(),
  contact_preference: z.enum([
    "platform_and_phone",
    "platform_only",
    "phone_morning",
  ]),
  status: z.enum(["draft", "active"]),
  description: z.string().optional(),
});

type StockForm = z.infer<typeof stockSchema>;

export function AddStockPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { user } = useAuth();
  const navigate = useNavigate();

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [priceAdvice, setPriceAdvice] = useState<RecommendPriceResponse | null>(
    null
  );
  const [priceError, setPriceError] = useState<string | null>(null);
  const [loadingPrice, setLoadingPrice] = useState(false);
  const lastFetchedSig = useRef<string>("");

  const { data: categories } = useQuery({
    queryKey: ["crop-categories"],
    queryFn: async () =>
      (await api.get<CropCategory[]>("/stock/categories/")).data,
  });

  const { data: farmsData } = useQuery({
    queryKey: ["my-farms"],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Farm>>("/farmers/farms/")).data,
  });

  const { data: existing } = useQuery({
    queryKey: ["stock-edit", id],
    queryFn: async () => (await api.get<StockListing>(`/stock/${id}/`)).data,
    enabled: isEdit,
  });

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<StockForm>({
    resolver: zodResolver(stockSchema),
    defaultValues: {
      unit: "kg",
      quality_grade: "grade_b",
      harvest_date: new Date().toISOString().slice(0, 10),
      district: user?.farmer_profile?.district || "Nashik",
      state: user?.farmer_profile?.state || "Maharashtra",
      location_name: user?.farmer_profile?.village || "",
      storage_conditions: "Shaded plastic crates",
      contact_preference: "platform_and_phone",
      status: "active",
    },
  });

  const watchedCrop = watch("crop_name");
  const watchedDistrict = watch("district");
  const watchedState = watch("state");
  const watchedGrade = watch("quality_grade");
  const watchedUnit = watch("unit");
  const watchedQuantity = watch("quantity");
  const watchedExpectedPrice = watch("expected_price_per_kg");

  useEffect(() => {
    if (existing) {
      reset({
        crop_name: existing.crop_name,
        category: existing.category ? String(existing.category) : "",
        farm: existing.farm ? String(existing.farm) : "",
        quantity: existing.quantity,
        unit: existing.unit,
        quality_grade: existing.quality_grade,
        harvest_date: existing.harvest_date,
        preferred_pickup_date: existing.preferred_pickup_date || "",
        location_name: existing.location_name,
        district: existing.district,
        state: existing.state,
        expected_price_per_kg: existing.expected_price_per_kg,
        minimum_acceptable_price: existing.minimum_acceptable_price,
        storage_conditions: existing.storage_conditions,
        storage_temperature_c: existing.storage_temperature_c || "",
        storage_humidity_pct: existing.storage_humidity_pct || "",
        contact_preference: existing.contact_preference,
        status: existing.status === "draft" ? "draft" : "active",
        description: existing.description || "",
      });
    }
  }, [existing, reset]);

  const fetchPriceGuidance = useCallback(
    async (explicit = false) => {
      const vals = getValues();
      const cropClean = (vals.crop_name || "").trim();
      if (!cropClean) {
        if (explicit) toast.error("Enter a crop name first.");
        return;
      }
      const rawQty = Number(vals.quantity) || 500;
      const qtyKg = rawQty * (UNIT_TO_KG[vals.unit] || 1);

      setLoadingPrice(true);
      setPriceError(null);
      try {
        const resp = await api.post<RecommendPriceResponse>("/ai/recommend-price/", {
          crop_name: cropClean,
          state: (vals.state || "").trim(),
          district: (vals.district || "").trim(),
          quality_grade: vals.quality_grade,
          quantity_kg: qtyKg,
          expected_price_per_kg: vals.expected_price_per_kg
            ? Number(vals.expected_price_per_kg)
            : null,
        });
        setPriceAdvice(resp.data);
      } catch (err) {
        const msg = extractErrorMessage(err);
        setPriceError(msg);
        if (explicit) toast.error(msg);
      } finally {
        setLoadingPrice(false);
      }
    },
    [getValues]
  );

  // Debounced auto-fetch when farmer selects/enters crop & location (never mutates farmer's price fields)
  useEffect(() => {
    const cropClean = (watchedCrop || "").trim();
    const districtClean = (watchedDistrict || "").trim();
    const stateClean = (watchedState || "").trim();
    if (cropClean.length < 2 || (!districtClean && !stateClean)) {
      return;
    }
    const sig = `${cropClean}|${stateClean}|${districtClean}|${watchedGrade}|${watchedUnit}|${watchedQuantity}|${watchedExpectedPrice}`;
    if (sig === lastFetchedSig.current) {
      return;
    }
    const timer = window.setTimeout(() => {
      lastFetchedSig.current = sig;
      fetchPriceGuidance(false);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [
    watchedCrop,
    watchedDistrict,
    watchedState,
    watchedGrade,
    watchedUnit,
    watchedQuantity,
    watchedExpectedPrice,
    fetchPriceGuidance,
  ]);

  const applySuggestedPrices = () => {
    if (!priceAdvice?.suggested_modal_price_per_kg) return;
    const expected = priceAdvice.suggested_modal_price_per_kg;
    const reserve =
      priceAdvice.suggested_min_price_per_kg ||
      priceAdvice.suggested_starting_auction_price_per_kg ||
      expected;
    setValue("expected_price_per_kg", expected, { shouldDirty: true, shouldValidate: true });
    setValue("minimum_acceptable_price", reserve, { shouldDirty: true, shouldValidate: true });
    toast.success("Applied suggested prices. You can adjust them anytime before publishing.");
  };

  const onSubmit = async (values: StockForm) => {
    try {
      const payload: Record<string, unknown> = {
        ...values,
        category: values.category ? Number(values.category) : null,
        farm: values.farm ? Number(values.farm) : null,
        preferred_pickup_date: values.preferred_pickup_date || null,
        storage_temperature_c: values.storage_temperature_c
          ? Number(values.storage_temperature_c)
          : null,
        storage_humidity_pct: values.storage_humidity_pct
          ? Number(values.storage_humidity_pct)
          : null,
      };

      let listing: StockListing;
      if (isEdit) {
        listing = (await api.patch<StockListing>(`/stock/${id}/`, payload))
          .data;
        toast.success("Stock listing updated.");
      } else {
        listing = (await api.post<StockListing>("/stock/", payload)).data;
        if (imageFile) {
          const fd = new FormData();
          fd.append("image", imageFile);
          await api.post(`/stock/${listing.id}/upload-image/`, fd, {
            headers: { "Content-Type": "multipart/form-data" },
          });
        }
        // Automatically run AI urgency assessment on new listings
        await api.post("/ai/analyze-stock/", { stock_listing_id: listing.id });
        toast.success("Stock listed and evaluated by AI Rescue Engine!");
      }
      navigate(`/stock/${listing.id}`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <AppShell
      title={isEdit ? "Edit Stock Listing" : "Add Agricultural Stock"}
      subtitle="Enter harvest specifications, upload produce photos, and get mandi price guidance"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>Stock Lot Details</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Input
                  label="Crop Name"
                  list="stock-crop-suggestions"
                  placeholder="Tomato, Onion, Mango..."
                  error={errors.crop_name?.message}
                  {...register("crop_name")}
                />
                <datalist id="stock-crop-suggestions">
                  {SUGGESTED_CROPS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
                <Select label="Crop Category" {...register("category")}>
                  <option value="">Select Category</option>
                  {(categories || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Select label="Farm Source" {...register("farm")}>
                  <option value="">Default Farm</option>
                  {(farmsData?.results || []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.district})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Input
                  label="Quantity"
                  type="number"
                  step="0.1"
                  error={errors.quantity?.message}
                  {...register("quantity")}
                />
                <Select label="Unit" {...register("unit")}>
                  <option value="kg">Kilograms (kg)</option>
                  <option value="quintal">Quintals (100 kg)</option>
                  <option value="ton">Metric Tons (1000 kg)</option>
                  <option value="crate">Crates (~20 kg)</option>
                </Select>
                <Select label="Quality Grade" {...register("quality_grade")}>
                  <option value="grade_a">Grade A (Premium Fresh)</option>
                  <option value="grade_b">Grade B (Standard Mandi)</option>
                  <option value="processing">Processing Grade</option>
                </Select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Harvest Date"
                  type="date"
                  error={errors.harvest_date?.message}
                  {...register("harvest_date")}
                />
                <Input
                  label="Preferred Pickup Date"
                  type="date"
                  {...register("preferred_pickup_date")}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Input
                  label="Location / Collection Point"
                  placeholder="Niphad Shed"
                  error={errors.location_name?.message}
                  {...register("location_name")}
                />
                <Input
                  label="District"
                  error={errors.district?.message}
                  {...register("district")}
                />
                <Input
                  label="State"
                  list="stock-state-suggestions"
                  error={errors.state?.message}
                  {...register("state")}
                />
                <datalist id="stock-state-suggestions">
                  {SUGGESTED_STATES.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Expected Price (₹ per kg)"
                  type="number"
                  step="0.5"
                  placeholder="22.00"
                  hint="Your own target selling price (never auto-changed)"
                  error={errors.expected_price_per_kg?.message}
                  {...register("expected_price_per_kg")}
                />
                <Input
                  label="Minimum / Reserve Price (₹ per kg)"
                  type="number"
                  step="0.5"
                  placeholder="18.00"
                  hint="Lowest price you will accept in bulk or auction"
                  error={errors.minimum_acceptable_price?.message}
                  {...register("minimum_acceptable_price")}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Input
                  label="Storage Conditions"
                  error={errors.storage_conditions?.message}
                  {...register("storage_conditions")}
                />
                <Input
                  label="Temperature °C (Optional)"
                  type="number"
                  step="0.5"
                  placeholder="28"
                  {...register("storage_temperature_c")}
                />
                <Input
                  label="Humidity % (Optional)"
                  type="number"
                  step="1"
                  placeholder="70"
                  {...register("storage_humidity_pct")}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  label="Contact Preference"
                  {...register("contact_preference")}
                >
                  <option value="platform_and_phone">Platform &amp; Phone</option>
                  <option value="platform_only">Platform Only</option>
                  <option value="phone_morning">Phone (6 AM – 12 PM)</option>
                </Select>
                <Select label="Initial Listing Status" {...register("status")}>
                  <option value="active">Active (Visible to Buyers)</option>
                  <option value="draft">Save as Draft</option>
                </Select>
              </div>

              {!isEdit && (
                <div className="rounded-xl border border-dashed border-[#CBD6CE] bg-brand-cream/50 p-4">
                  <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-brand-text">
                    <Upload className="h-5 w-5 text-brand-forest" />
                    <span>
                      {imageFile
                        ? `Selected photo: ${imageFile.name}`
                        : "Upload Stock Image (JPG/PNG/WEBP, max 5MB)"}
                    </span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      className="hidden"
                      onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              )}

              <Textarea
                label="Description & Packing Notes"
                placeholder="Describe variety, sorting, packaging bags/crates, and loading access..."
                {...register("description")}
              />

              <div className="flex flex-wrap gap-3 pt-2">
                <Button type="submit" size="lg" isLoading={isSubmitting}>
                  {isEdit ? "Save Listing Changes" : "Publish & Analyze Stock"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  isLoading={loadingPrice}
                  onClick={() => fetchPriceGuidance(true)}
                >
                  <Sparkles className="h-4 w-4" />
                  Get Mandi Price Guidance
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-5 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BrainCircuit className="h-5 w-5 text-brand-green" />
                Smart Mandi Price &amp; Auction Advisor
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {loadingPrice && !priceAdvice ? (
                <div className="space-y-2 animate-pulse" aria-busy="true">
                  <div className="h-5 w-32 rounded bg-stone-200" />
                  <div className="h-16 rounded-xl bg-stone-100" />
                  <div className="h-12 rounded-xl bg-stone-100" />
                </div>
              ) : priceError ? (
                <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 text-red-900">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Could not load mandi guidance
                  </p>
                  <p className="mt-1">{priceError}</p>
                </div>
              ) : priceAdvice ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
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
                    {priceAdvice.price_trend?.has_historical_data &&
                      priceAdvice.price_trend.trend.pct_change !== null && (
                        <Badge
                          variant={
                            priceAdvice.price_trend.trend.direction === "falling"
                              ? "warning"
                              : "lime"
                          }
                        >
                          {priceAdvice.price_trend.trend.direction === "falling" ? (
                            <TrendingDown className="mr-1 h-3 w-3" />
                          ) : (
                            <TrendingUp className="mr-1 h-3 w-3" />
                          )}
                          {priceAdvice.price_trend.trend.pct_change > 0 ? "+" : ""}
                          {priceAdvice.price_trend.trend.pct_change}% trend
                        </Badge>
                      )}
                  </div>

                  {/* Verified Government Market Reference */}
                  {priceAdvice.market_price?.modal_price_per_kg ? (
                    <div className="rounded-xl border border-[#DCE5DE] bg-brand-cream/70 p-3 space-y-1.5">
                      <p className="flex items-center gap-1 font-semibold text-brand-forest">
                        <MapPin className="h-3.5 w-3.5" />
                        {priceAdvice.market_price.mandi_name} (
                        {priceAdvice.market_price.district},{" "}
                        {priceAdvice.market_price.state})
                      </p>
                      <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                        <div className="rounded-lg bg-white p-1.5">
                          <div className="text-[10px] text-brand-muted">Mandi Min</div>
                          <div className="font-semibold">
                            {formatINR(priceAdvice.market_price.min_price_per_kg)}
                          </div>
                        </div>
                        <div className="rounded-lg bg-white p-1.5 ring-1 ring-brand-forest/20">
                          <div className="text-[10px] text-brand-muted">Modal Ref</div>
                          <div className="font-bold text-brand-forest">
                            {formatINR(priceAdvice.market_price.modal_price_per_kg)}
                          </div>
                        </div>
                        <div className="rounded-lg bg-white p-1.5">
                          <div className="text-[10px] text-brand-muted">Mandi Max</div>
                          <div className="font-semibold">
                            {formatINR(priceAdvice.market_price.max_price_per_kg)}
                          </div>
                        </div>
                      </div>
                      {priceAdvice.market_price.arrival_date && (
                        <p className="text-[11px] text-brand-muted">
                          Arrival date: {formatDate(priceAdvice.market_price.arrival_date)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-amber-950">
                      <p className="font-medium">
                        {priceAdvice.error ||
                          "No matching AGMARKNET mandi record found for this crop yet."}
                      </p>
                    </div>
                  )}

                  {/* AI Estimate & Optional Suggested Starting Auction Price */}
                  {priceAdvice.suggested_min_price_per_kg && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
                      <p className="font-semibold text-brand-forest">
                        Optional AI Price Guidance (Estimate)
                      </p>
                      <p className="text-sm font-bold text-brand-forest">
                        Fair Range: {formatINR(priceAdvice.suggested_min_price_per_kg)} –{" "}
                        {formatINR(priceAdvice.suggested_max_price_per_kg)}/kg
                      </p>
                      {priceAdvice.suggested_starting_auction_price_per_kg && (
                        <p className="flex items-center gap-1.5 font-medium text-brand-text">
                          <Gavel className="h-3.5 w-3.5 text-brand-green" />
                          Suggested Starting Auction Price:{" "}
                          <strong>
                            {formatINR(priceAdvice.suggested_starting_auction_price_per_kg)}/kg
                          </strong>
                        </p>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={applySuggestedPrices}
                      >
                        Apply Suggested Prices to Form
                      </Button>
                    </div>
                  )}

                  <p className="text-brand-text">{priceAdvice.explanation}</p>
                  <p className="text-brand-muted">
                    <strong>Comparison:</strong> {priceAdvice.price_comparison}
                  </p>

                  {priceAdvice.nearby_mandis && priceAdvice.nearby_mandis.length > 1 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="font-semibold text-brand-text">
                        Nearby / Regional Mandis
                      </p>
                      <div className="space-y-1">
                        {priceAdvice.nearby_mandis.slice(0, 4).map((m, idx) => (
                          <div
                            key={`${m.mandi_name}-${idx}`}
                            className="flex items-center justify-between rounded-lg border border-[#E2E8E3] bg-white px-2.5 py-1.5"
                          >
                            <span className="truncate pr-2 text-brand-muted">
                              {m.mandi_name} ({m.district})
                            </span>
                            <span className="shrink-0 font-semibold text-brand-forest">
                              {formatINR(m.modal_price_per_kg)}/kg
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1 border-t border-[#E2E8E3] pt-2 text-[11px] text-brand-muted">
                    <p>Source: {priceAdvice.data_source}</p>
                    {priceAdvice.last_updated && (
                      <p className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        Updated: {formatDateTime(priceAdvice.last_updated)}
                      </p>
                    )}
                    {priceAdvice.disclaimer && <p>{priceAdvice.disclaimer}</p>}
                  </div>
                </>
              ) : (
                <p className="text-brand-muted">
                  Select a crop and district/state (or click &ldquo;Get Mandi Price Guidance&rdquo;)
                  to inspect verified mandi benchmarks and optional auction starting price guidance.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
