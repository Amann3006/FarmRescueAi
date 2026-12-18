import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { INDIAN_LANGUAGES, resolveLanguageCode } from "@/lib/indianLanguages";
import { api, extractErrorMessage } from "@/services/api";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Input";
import type { Farm, PaginatedResponse } from "@/types";

export function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const { language, setLanguage } = useLanguage();
  const qc = useQueryClient();

  const [fullName, setFullName] = useState(user?.full_name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [district, setDistrict] = useState(
    user?.farmer_profile?.district || user?.buyer_profile?.district || ""
  );
  const [state, setState] = useState(
    user?.farmer_profile?.state || user?.buyer_profile?.state || "Maharashtra"
  );
  const [village, setVillage] = useState(user?.farmer_profile?.village || "");
  const [preferredLang, setPreferredLang] = useState(
    resolveLanguageCode(user?.farmer_profile?.preferred_language) || language
  );
  const [bio, setBio] = useState(user?.farmer_profile?.bio || "");
  const [payoutUpi, setPayoutUpi] = useState(
    user?.farmer_profile?.payout_upi_or_bank || ""
  );
  const [businessName, setBusinessName] = useState(
    user?.buyer_profile?.business_name || ""
  );
  const [city, setCity] = useState(user?.buyer_profile?.city || "");
  const [cropsCsv, setCropsCsv] = useState(
    (user?.buyer_profile?.preferred_crops || []).join(", ")
  );

  useEffect(() => {
    if (!user) return;
    setFullName(user.full_name || "");
    setPhone(user.phone || "");
    setDistrict(
      user.farmer_profile?.district || user.buyer_profile?.district || ""
    );
    setState(
      user.farmer_profile?.state || user.buyer_profile?.state || "Maharashtra"
    );
    setVillage(user.farmer_profile?.village || "");
    if (user.farmer_profile?.preferred_language) {
      setPreferredLang(
        resolveLanguageCode(user.farmer_profile.preferred_language)
      );
    }
    setBio(user.farmer_profile?.bio || "");
    setPayoutUpi(user.farmer_profile?.payout_upi_or_bank || "");
    setBusinessName(user.buyer_profile?.business_name || "");
    setCity(user.buyer_profile?.city || "");
    setCropsCsv((user.buyer_profile?.preferred_crops || []).join(", "));
  }, [user]);

  // Farms management for farmers
  const [farmName, setFarmName] = useState("");
  const [farmLoc, setFarmLoc] = useState("");
  const [farmArea, setFarmArea] = useState("3.5");
  const [farmStorage, setFarmStorage] = useState<Farm["storage_facility"]>("shaded_shed");

  const { data: farmsData } = useQuery({
    queryKey: ["my-farms"],
    queryFn: async () => (await api.get<PaginatedResponse<Farm>>("/farmers/farms/")).data,
    enabled: user?.role === "farmer",
  });

  const saveProfileMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        full_name: fullName,
        phone,
      };
      if (user?.role === "farmer") {
        const langObj =
          INDIAN_LANGUAGES.find((l) => l.code === preferredLang) ||
          INDIAN_LANGUAGES[0];
        setLanguage(langObj.code);
        payload.farmer_profile = {
          village,
          district,
          state,
          preferred_language: langObj.name,
          bio,
          payout_upi_or_bank: payoutUpi,
        };
      } else if (user?.role === "buyer") {
        payload.buyer_profile = {
          business_name: businessName,
          city,
          district,
          state,
          preferred_crops: cropsCsv
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean),
        };
      }
      return api.patch("/auth/profile/", payload);
    },
    onSuccess: async () => {
      await refreshProfile();
      toast.success("Profile updated successfully.");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const addFarmMutation = useMutation({
    mutationFn: async () =>
      api.post("/farmers/farms/", {
        name: farmName,
        location_name: farmLoc || district,
        district: district || "Nashik",
        state: state || "Maharashtra",
        area_acres: farmArea,
        storage_facility: farmStorage,
      }),
    onSuccess: () => {
      setFarmName("");
      setFarmLoc("");
      qc.invalidateQueries({ queryKey: ["my-farms"] });
      toast.success("Farm added.");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const deleteFarmMutation = useMutation({
    mutationFn: async (id: number) => api.delete(`/farmers/farms/${id}/`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-farms"] });
      toast.success("Farm removed.");
    },
  });

  return (
    <AppShell
      title="Account Profile"
      subtitle="Manage your verified contact, location, and operational details"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Profile Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
              <Input
                label="Phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            {user?.role === "farmer" && (
              <>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Input
                    label="Village"
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                  />
                  <Input
                    label="District"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                  />
                  <Input
                    label="State"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Payout UPI / Bank Reference"
                    value={payoutUpi}
                    onChange={(e) => setPayoutUpi(e.target.value)}
                    placeholder="farmer@upi"
                  />
                  <Select
                    label="Preferred Language (All India)"
                    value={preferredLang}
                    onChange={(e) => {
                      setPreferredLang(e.target.value);
                      setLanguage(e.target.value);
                    }}
                  >
                    {INDIAN_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.nativeName} ({lang.name})
                      </option>
                    ))}
                  </Select>
                </div>
                <Textarea
                  label="Farm Bio & Practices"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Share harvest practices, sorting standards, and pickup timings..."
                />
              </>
            )}

            {user?.role === "buyer" && (
              <>
                <Input
                  label="Business Name"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                />
                <div className="grid gap-4 sm:grid-cols-3">
                  <Input
                    label="City"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  />
                  <Input
                    label="District"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                  />
                  <Input
                    label="State"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                  />
                </div>
                <Input
                  label="Preferred Crops (comma-separated)"
                  value={cropsCsv}
                  onChange={(e) => setCropsCsv(e.target.value)}
                />
              </>
            )}

            <Button
              onClick={() => {
                if (!fullName.trim()) {
                  toast.error("Full name is required.");
                  return;
                }
                if (user?.role === "farmer" && !district.trim()) {
                  toast.error("District is required.");
                  return;
                }
                if (
                  user?.role === "buyer" &&
                  (!businessName.trim() || !city.trim() || !district.trim())
                ) {
                  toast.error("Business name, city, and district are required.");
                  return;
                }
                saveProfileMutation.mutate();
              }}
              isLoading={saveProfileMutation.isPending}
            >
              Save Changes
            </Button>
          </CardContent>
        </Card>

        {user?.role === "farmer" && (
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Registered Farms</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2.5">
                {(farmsData?.results || []).map((farm) => (
                  <div
                    key={farm.id}
                    className="flex items-center justify-between rounded-xl border border-[#E2E8E3] bg-brand-cream/50 p-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-brand-text">
                        {farm.name}
                      </p>
                      <p className="text-xs text-brand-muted">
                        {farm.location_name}, {farm.district} • {farm.area_acres}{" "}
                        acres • {farm.storage_facility_display}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteFarmMutation.mutate(farm.id)}
                      className="rounded-lg p-1.5 text-brand-muted hover:bg-red-50 hover:text-brand-danger"
                      aria-label="Remove farm"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-3 border-t border-[#E2E8E3] pt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
                  Add Another Farm
                </p>
                <Input
                  label="Farm Name"
                  placeholder="Riverbank Tomato Plot"
                  value={farmName}
                  onChange={(e) => setFarmName(e.target.value)}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="Location / Village"
                    placeholder="Sinnar"
                    value={farmLoc}
                    onChange={(e) => setFarmLoc(e.target.value)}
                  />
                  <Input
                    label="Area (Acres)"
                    type="number"
                    step="0.5"
                    value={farmArea}
                    onChange={(e) => setFarmArea(e.target.value)}
                  />
                </div>
                <Select
                  label="Storage Facility"
                  value={farmStorage}
                  onChange={(e) =>
                    setFarmStorage(e.target.value as Farm["storage_facility"])
                  }
                >
                  <option value="none">Open / Field Stacked</option>
                  <option value="shaded_shed">Shaded Farm Shed</option>
                  <option value="ventilated_godown">Ventilated Godown</option>
                  <option value="cold_storage">Cold Storage</option>
                </Select>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  disabled={!farmName.trim()}
                  isLoading={addFarmMutation.isPending}
                  onClick={() => addFarmMutation.mutate()}
                >
                  <Plus className="h-4 w-4" />
                  Add Farm
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
