import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { BrainCircuit, Sparkles, Upload } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api, extractErrorMessage } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { formatINR } from "@/lib/utils";
import type { CropCategory, Farm, PaginatedResponse, StockListing } from "@/types";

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
  const [priceAdvice, setPriceAdvice] = useState<Record<string, unknown> | null>(
    null
  );
  const [loadingPrice, setLoadingPrice] = useState(false);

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

  const fetchPriceGuidance = async () => {
    const vals = getValues();
    if (!vals.crop_name) {
      toast.error("Enter a crop name first.");
      return;
    }
    setLoadingPrice(true);
    try {
      const resp = await api.post("/ai/recommend-price/", {
        crop_name: vals.crop_name,
        district: vals.district,
        quality_grade: vals.quality_grade,
        quantity_kg: Number(vals.quantity) || 500,
        expected_price_per_kg: vals.expected_price_per_kg
          ? Number(vals.expected_price_per_kg)
          : null,
      });
      setPriceAdvice(resp.data);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoadingPrice(false);
    }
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
                  placeholder="Tomato, Onion, Mango..."
                  error={errors.crop_name?.message}
                  {...register("crop_name")}
                />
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
                  error={errors.state?.message}
                  {...register("state")}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Expected Price (₹ per kg)"
                  type="number"
                  step="0.5"
                  placeholder="22.00"
                  error={errors.expected_price_per_kg?.message}
                  {...register("expected_price_per_kg")}
                />
                <Input
                  label="Minimum Acceptable Price (₹ per kg)"
                  type="number"
                  step="0.5"
                  placeholder="18.00"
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
                  onClick={fetchPriceGuidance}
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
                Smart Price Advisor
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {priceAdvice ? (
                <>
                  <Badge
                    variant={
                      priceAdvice.is_sample_data ? "warning" : "green"
                    }
                  >
                    {priceAdvice.is_sample_data
                      ? "Sample Reference Data"
                      : "Live Mandi Feed"}
                  </Badge>
                  <p className="text-sm font-bold text-brand-forest">
                    Suggested:{" "}
                    {formatINR(String(priceAdvice.suggested_min_price_per_kg))} –{" "}
                    {formatINR(String(priceAdvice.suggested_max_price_per_kg))}/kg
                  </p>
                  <p className="text-brand-text">
                    {String(priceAdvice.explanation)}
                  </p>
                  <p className="text-brand-muted">
                    <strong>Comparison:</strong>{" "}
                    {String(priceAdvice.price_comparison)}
                  </p>
                  <p className="text-[11px] text-brand-muted">
                    Source: {String(priceAdvice.data_source)}
                  </p>
                </>
              ) : (
                <p className="text-brand-muted">
                  Enter crop name and click &ldquo;Get Mandi Price Guidance&rdquo;
                  to inspect reference mandi benchmarks before publishing.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
