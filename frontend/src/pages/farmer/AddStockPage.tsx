import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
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
];

const STORAGE_PRESETS = [
  "Shaded plastic crates",
  "Ventilated godown",
  "Cold storage",
  "Open field crates",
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

const STEPS = [
  { id: 1, title: "Crop & Weight" },
  { id: 2, title: "Harvest & Storage" },
  { id: 3, title: "Location" },
  { id: 4, title: "Your Price" },
];

const stockSchema = z
  .object({
    crop_name: z.string().trim().min(2, "Please enter the crop name"),
    category: z.string().optional(),
    farm: z.string().optional(),
    quantity: z
      .string()
      .min(1, "Please enter how much harvest you have")
      .refine((v) => Number(v) > 0, "Quantity must be greater than zero"),
    unit: z.enum(["kg", "quintal", "ton", "crate"]),
    quality_grade: z.enum(["grade_a", "grade_b", "processing"]),
    harvest_date: z.string().min(1, "Please select the harvest date"),
    preferred_pickup_date: z.string().optional(),
    location_name: z
      .string()
      .trim()
      .min(2, "Please enter your village or pickup spot"),
    district: z.string().trim().min(2, "Please enter your district"),
    state: z.string().trim().min(2, "Please enter your state"),
    expected_price_per_kg: z
      .string()
      .min(1, "Please enter your asking price")
      .refine((v) => Number(v) > 0, "Asking price must be greater than zero"),
    minimum_acceptable_price: z
      .string()
      .min(1, "Please enter the lowest price you accept")
      .refine((v) => Number(v) > 0, "Minimum price must be greater than zero"),
    storage_conditions: z
      .string()
      .trim()
      .min(2, "Please describe how it is stored"),
    storage_temperature_c: z.string().optional(),
    storage_humidity_pct: z.string().optional(),
    contact_preference: z.enum([
      "platform_and_phone",
      "platform_only",
      "phone_morning",
    ]),
    status: z.enum(["draft", "active"]),
    description: z.string().optional(),
  })
  .refine(
    (data) =>
      Number(data.minimum_acceptable_price) <= Number(data.expected_price_per_kg),
    {
      message: "Lowest acceptable price cannot exceed your target price",
      path: ["minimum_acceptable_price"],
    }
  );

type StockForm = z.infer<typeof stockSchema>;

export function AddStockPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { user } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [showOptionalStorage, setShowOptionalStorage] = useState(false);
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
    trigger,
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
  const watchedStorage = watch("storage_conditions");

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
    setValue("expected_price_per_kg", expected, {
      shouldDirty: true,
      shouldValidate: true,
    });
    setValue("minimum_acceptable_price", reserve, {
      shouldDirty: true,
      shouldValidate: true,
    });
    toast.success("Suggested prices filled in. You can change them anytime.");
  };

  const handleNextStep = async () => {
    const stepFields: Record<number, (keyof StockForm)[]> = {
      1: ["crop_name", "quantity", "unit", "quality_grade"],
      2: ["harvest_date", "storage_conditions"],
      3: ["location_name", "district", "state"],
    };
    const fields = stepFields[step] || [];
    const ok = await trigger(fields);
    if (!ok) return;
    setStep((s) => Math.min(4, s + 1));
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
        toast.success("Harvest listing updated.");
      } else {
        listing = (await api.post<StockListing>("/stock/", payload)).data;
        let secondaryWarning = false;
        if (imageFile) {
          try {
            const fd = new FormData();
            fd.append("image", imageFile);
            await api.post(`/stock/${listing.id}/upload-image/`, fd, {
              headers: { "Content-Type": "multipart/form-data" },
            });
          } catch (imgErr) {
            secondaryWarning = true;
            toast.warning(
              `Listing created, but photo upload failed: ${extractErrorMessage(imgErr)}`
            );
          }
        }
        try {
          await api.post("/ai/analyze-stock/", { stock_listing_id: listing.id });
        } catch {
          secondaryWarning = true;
        }
        if (!secondaryWarning) {
          toast.success("Harvest listed and checked by AI Helper!");
        } else {
          toast.success("Harvest listed! You can re-run AI check from the lot page.");
        }
      }
      navigate(`/stock/${listing.id}`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <AppShell
      title={isEdit ? "Update Harvest Details" : "Sell Your Harvest"}
      subtitle="Follow 4 simple steps to list your crop and check today's mandi rate"
    >
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Step Progress Indicator */}
        <nav aria-label="Listing steps" className="grid grid-cols-4 gap-2">
          {STEPS.map((s) => {
            const active = step === s.id;
            const done = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (isEdit || s.id <= step) setStep(s.id);
                }}
                aria-current={active ? "step" : undefined}
                className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition sm:flex-row sm:gap-2 ${
                  active
                    ? "border-brand-forest bg-brand-forest text-white shadow-sm"
                    : done
                    ? "border-emerald-200 bg-emerald-50 text-brand-forest"
                    : "border-[#E3EAE5] bg-white text-brand-muted"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    active
                      ? "bg-white text-brand-forest"
                      : done
                      ? "bg-brand-green text-white"
                      : "bg-stone-100 text-brand-muted"
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : s.id}
                </span>
                <span className="mt-1 text-[11px] font-semibold leading-tight sm:mt-0 sm:text-xs">
                  {s.title}
                </span>
              </button>
            );
          })}
        </nav>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          {/* STEP 1: Crop & Weight */}
          {step === 1 && (
            <Card>
              <CardHeader>
                <CardTitle>Step 1: What crop are you selling?</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div>
                  <p className="mb-2 text-xs font-medium text-brand-muted">
                    Tap a common crop or type your own:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTED_CROPS.map((crop) => {
                      const selected =
                        (watchedCrop || "").toLowerCase() === crop.toLowerCase();
                      return (
                        <button
                          key={crop}
                          type="button"
                          onClick={() =>
                            setValue("crop_name", crop, { shouldValidate: true })
                          }
                          className={`min-h-[38px] rounded-full border px-3.5 py-1 text-xs font-semibold transition ${
                            selected
                              ? "border-brand-forest bg-brand-forest text-white"
                              : "border-[#CBD6CE] bg-white text-brand-text hover:bg-brand-cream"
                          }`}
                        >
                          {crop}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Crop Name"
                    list="stock-crop-suggestions"
                    placeholder="e.g., Tomato, Onion, Mango"
                    error={errors.crop_name?.message}
                    {...register("crop_name")}
                  />
                  <datalist id="stock-crop-suggestions">
                    {SUGGESTED_CROPS.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>

                  <Select label="Crop Group (Optional)" {...register("category")}>
                    <option value="">Choose category</option>
                    {(categories || []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <Input
                    label="How much quantity?"
                    type="number"
                    step="0.1"
                    placeholder="e.g., 500"
                    error={errors.quantity?.message}
                    {...register("quantity")}
                  />
                  <Select label="Unit" {...register("unit")}>
                    <option value="kg">Kilograms (kg)</option>
                    <option value="quintal">Quintals (100 kg)</option>
                    <option value="ton">Metric Tons (1000 kg)</option>
                    <option value="crate">Crates (~20 kg each)</option>
                  </Select>
                  <Select label="Crop Quality" {...register("quality_grade")}>
                    <option value="grade_a">Grade A (Best / Fresh)</option>
                    <option value="grade_b">Grade B (Standard Mandi)</option>
                    <option value="processing">
                      Processing Grade (For juice/pulp)
                    </option>
                  </Select>
                </div>

                <div className="flex justify-end pt-2">
                  <Button type="button" size="lg" onClick={handleNextStep}>
                    Next: Harvest &amp; Storage
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* STEP 2: Harvest & Storage */}
          {step === 2 && (
            <Card>
              <CardHeader>
                <CardTitle>Step 2: When was it harvested &amp; how is it stored?</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Harvest Date"
                    type="date"
                    error={errors.harvest_date?.message}
                    {...register("harvest_date")}
                  />
                  <Input
                    label="Preferred Pickup Date (Optional)"
                    type="date"
                    {...register("preferred_pickup_date")}
                  />
                </div>

                <div>
                  <p className="mb-2 text-xs font-medium text-brand-muted">
                    Choose how your harvest is currently kept:
                  </p>
                  <div className="mb-3 flex flex-wrap gap-2">
                    {STORAGE_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setValue("storage_conditions", preset, {
                            shouldValidate: true,
                          })
                        }
                        className={`min-h-[38px] rounded-full border px-3.5 py-1 text-xs font-medium transition ${
                          watchedStorage === preset
                            ? "border-brand-forest bg-brand-forest text-white"
                            : "border-[#CBD6CE] bg-white text-brand-text hover:bg-brand-cream"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <Input
                    label="Storage Condition Details"
                    placeholder="e.g., Shaded plastic crates"
                    error={errors.storage_conditions?.message}
                    {...register("storage_conditions")}
                  />
                </div>

                {!isEdit && (
                  <div className="rounded-2xl border border-dashed border-[#CBD6CE] bg-brand-cream/60 p-4">
                    <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm font-medium text-brand-text">
                      <Upload className="h-5 w-5 shrink-0 text-brand-forest" />
                      <span>
                        {imageFile
                          ? `Photo selected: ${imageFile.name}`
                          : "Add a photo of your crop (Optional, JPG or PNG)"}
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

                <div>
                  <button
                    type="button"
                    onClick={() => setShowOptionalStorage((v) => !v)}
                    className="text-xs font-semibold text-brand-forest hover:underline"
                  >
                    {showOptionalStorage
                      ? "Hide temperature & humidity fields"
                      : "+ Add temperature or humidity if you know it (optional)"}
                  </button>
                  {showOptionalStorage && (
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                      <Input
                        label="Storage Temperature °C"
                        type="number"
                        step="0.5"
                        placeholder="e.g., 28"
                        {...register("storage_temperature_c")}
                      />
                      <Input
                        label="Storage Humidity %"
                        type="number"
                        step="1"
                        placeholder="e.g., 70"
                        {...register("storage_humidity_pct")}
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap justify-between gap-3 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setStep(1)}
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </Button>
                  <Button type="button" size="lg" onClick={handleNextStep}>
                    Next: Location
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* STEP 3: Farm Location */}
          {step === 3 && (
            <Card>
              <CardHeader>
                <CardTitle>Step 3: Where should buyers pick up the crop?</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select label="Farm (Optional)" {...register("farm")}>
                    <option value="">Default Farm</option>
                    {(farmsData?.results || []).map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.district})
                      </option>
                    ))}
                  </Select>
                  <Select
                    label="How should buyers contact you?"
                    {...register("contact_preference")}
                  >
                    <option value="platform_and_phone">
                      App Notifications &amp; Phone
                    </option>
                    <option value="platform_only">App Notifications Only</option>
                    <option value="phone_morning">
                      Phone Call (6 AM – 12 PM)
                    </option>
                  </Select>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <Input
                    label="Village / Pickup Point"
                    placeholder="e.g., Niphad Shed"
                    error={errors.location_name?.message}
                    {...register("location_name")}
                  />
                  <Input
                    label="District"
                    placeholder="e.g., Nashik"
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

                {priceAdvice?.market_price?.modal_price_per_kg && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs">
                    <p className="font-semibold text-brand-forest">
                      Mandi rate found for {watchedCrop} near {watchedDistrict}:{" "}
                      {formatINR(priceAdvice.market_price.modal_price_per_kg)}/kg
                      modal ({priceAdvice.market_price.mandi_name})
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap justify-between gap-3 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setStep(2)}
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </Button>
                  <Button type="button" size="lg" onClick={handleNextStep}>
                    Next: Set Your Price
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* STEP 4: Set Your Price & Mandi Reference */}
          {step === 4 && (
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle>Step 4: Set your selling price &amp; publish</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Your Target Price (₹ per kg)"
                      type="number"
                      step="0.5"
                      placeholder="e.g., 22"
                      hint="The price you hope to get (never changed automatically)"
                      error={errors.expected_price_per_kg?.message}
                      {...register("expected_price_per_kg")}
                    />
                    <Input
                      label="Lowest Acceptable Price (₹ per kg)"
                      type="number"
                      step="0.5"
                      placeholder="e.g., 18"
                      hint="Your reserve floor for bulk offers or auctions"
                      error={errors.minimum_acceptable_price?.message}
                      {...register("minimum_acceptable_price")}
                    />
                  </div>

                  <Select label="Visibility" {...register("status")}>
                    <option value="active">
                      Publish Now (Visible to Verified Buyers)
                    </option>
                    <option value="draft">Save as Draft (Only You See)</option>
                  </Select>

                  <Textarea
                    label="Notes for Buyers (Optional)"
                    placeholder="Share variety, crate/bag packing, or loading access details..."
                    {...register("description")}
                  />

                  <div className="flex flex-wrap justify-between gap-3 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={() => setStep(3)}
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Back
                    </Button>
                    <Button type="submit" size="lg" isLoading={isSubmitting}>
                      {isEdit ? "Save Changes" : "Publish & Check Freshness"}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Calm Mandi Reference & Optional Suggestion Card */}
              <Card className="lg:col-span-5">
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="h-4 w-4 text-brand-green" />
                    Mandi Price Guide
                  </CardTitle>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    isLoading={loadingPrice}
                    onClick={() => fetchPriceGuidance(true)}
                  >
                    Refresh
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {loadingPrice && !priceAdvice ? (
                    <div className="space-y-2 animate-pulse">
                      <div className="h-5 w-32 rounded bg-stone-200" />
                      <div className="h-16 rounded-xl bg-stone-100" />
                    </div>
                  ) : priceError ? (
                    <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 text-red-900">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        Could not load mandi prices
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
                            ? "Cached AGMARKNET"
                            : "Live AGMARKNET"}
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
                              {priceAdvice.price_trend.trend.pct_change}%
                            </Badge>
                          )}
                      </div>

                      {priceAdvice.market_price?.modal_price_per_kg ? (
                        <div className="rounded-xl border border-[#E3EAE5] bg-brand-cream/70 p-3 space-y-2">
                          <p className="flex items-center gap-1 font-semibold text-brand-forest">
                            <MapPin className="h-3.5 w-3.5" />
                            {priceAdvice.market_price.mandi_name} (
                            {priceAdvice.market_price.district})
                          </p>
                          <div className="grid grid-cols-3 gap-2 text-center">
                            <div className="rounded-lg bg-white p-1.5">
                              <div className="text-[10px] text-brand-muted">Min</div>
                              <div className="font-semibold">
                                {formatINR(priceAdvice.market_price.min_price_per_kg)}
                              </div>
                            </div>
                            <div className="rounded-lg bg-white p-1.5 ring-1 ring-brand-forest/20">
                              <div className="text-[10px] text-brand-muted">Modal</div>
                              <div className="font-bold text-brand-forest">
                                {formatINR(priceAdvice.market_price.modal_price_per_kg)}
                              </div>
                            </div>
                            <div className="rounded-lg bg-white p-1.5">
                              <div className="text-[10px] text-brand-muted">Max</div>
                              <div className="font-semibold">
                                {formatINR(priceAdvice.market_price.max_price_per_kg)}
                              </div>
                            </div>
                          </div>
                          {priceAdvice.market_price.arrival_date && (
                            <p className="text-[11px] text-brand-muted">
                              Reported: {formatDate(priceAdvice.market_price.arrival_date)}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950">
                          {priceAdvice.error ||
                            "No mandi match found yet; you can still set your own price."}
                        </p>
                      )}

                      {priceAdvice.suggested_min_price_per_kg && (
                        <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                          <p className="font-semibold text-brand-forest">
                            Optional Fair Price Suggestion
                          </p>
                          <p className="text-sm font-bold text-brand-forest">
                            {formatINR(priceAdvice.suggested_min_price_per_kg)} –{" "}
                            {formatINR(priceAdvice.suggested_max_price_per_kg)}/kg
                          </p>
                          {priceAdvice.suggested_starting_auction_price_per_kg && (
                            <p className="flex items-center gap-1.5 text-brand-text">
                              <Gavel className="h-3.5 w-3.5 text-brand-green" />
                              Suggested auction opener:{" "}
                              <strong>
                                {formatINR(
                                  priceAdvice.suggested_starting_auction_price_per_kg
                                )}
                                /kg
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
                            Use Suggested Fair Price
                          </Button>
                        </div>
                      )}

                      <p className="text-brand-muted">
                        <strong>Check:</strong> {priceAdvice.price_comparison}
                      </p>

                      {priceAdvice.last_updated && (
                        <p className="flex items-center gap-1 text-[11px] text-brand-muted">
                          <Clock className="h-3 w-3" />
                          Updated {formatDateTime(priceAdvice.last_updated)}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-brand-muted">
                      Click Refresh to check nearby mandi rates for your crop.
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </form>
      </div>
    </AppShell>
  );
}
