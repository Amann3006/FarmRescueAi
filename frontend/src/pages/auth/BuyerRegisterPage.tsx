import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { extractErrorMessage } from "@/services/api";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";

const buyerSchema = z.object({
  full_name: z.string().min(2, "Contact person name is required"),
  email: z.string().email("Enter a valid business email"),
  phone: z.string().min(8, "Enter a valid phone number"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  business_name: z.string().min(2, "Business name is required"),
  buyer_type: z.enum([
    "food_processor",
    "wholesaler",
    "retailer",
    "hotel_restaurant",
    "exporter",
    "fpo_bulk",
  ]),
  city: z.string().min(2, "City is required"),
  district: z.string().min(2, "District is required"),
  state: z.string().min(2, "State is required"),
  gst_number: z.string().optional(),
  preferred_crops_csv: z.string().optional(),
});

type BuyerForm = z.infer<typeof buyerSchema>;

export function BuyerRegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<BuyerForm>({
    resolver: zodResolver(buyerSchema),
    defaultValues: {
      buyer_type: "food_processor",
      state: "Maharashtra",
      preferred_crops_csv: "Tomato, Onion, Potato",
    },
  });

  const onSubmit = async (values: BuyerForm) => {
    setServerError("");
    const preferred_crops = (values.preferred_crops_csv || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      await registerUser({
        full_name: values.full_name,
        email: values.email,
        phone: values.phone,
        password: values.password,
        role: "buyer",
        business_name: values.business_name,
        buyer_type: values.buyer_type,
        city: values.city,
        district: values.district,
        state: values.state,
        gst_number: values.gst_number || "",
        preferred_crops,
      });
      toast.success("Buyer account created! Explore verified farm stock.");
      navigate("/buyer/dashboard", { replace: true });
    } catch (err) {
      setServerError(extractErrorMessage(err, "Registration failed."));
    }
  };

  return (
    <div className="min-h-screen bg-brand-bg">
      <PublicNavbar />
      <div className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl text-brand-forest">
              Bulk Buyer Onboarding
            </CardTitle>
            <CardDescription>
              Register your processing unit, wholesale firm, retail chain, or
              export desk to discover and bid on direct farm stock.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {serverError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-brand-danger">
                {serverError}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Business / Organization Name"
                  placeholder="Sahyadri Agro Processors Pvt Ltd"
                  error={errors.business_name?.message}
                  {...register("business_name")}
                />
                <Select label="Buyer Category" {...register("buyer_type")}>
                  <option value="food_processor">Food Processing Company</option>
                  <option value="wholesaler">Wholesale Trader</option>
                  <option value="retailer">Retailer / Supermarket</option>
                  <option value="hotel_restaurant">Hotel / Restaurant / HoReCa</option>
                  <option value="exporter">Agricultural Exporter</option>
                  <option value="fpo_bulk">FPO / Bulk Purchaser</option>
                </Select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Authorized Contact Name"
                  placeholder="Ananya Deshmukh"
                  error={errors.full_name?.message}
                  {...register("full_name")}
                />
                <Input
                  label="Phone Number"
                  placeholder="+91 9822011223"
                  error={errors.phone?.message}
                  {...register("phone")}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Business Email"
                  type="email"
                  placeholder="procurement@sahyadri.in"
                  error={errors.email?.message}
                  {...register("email")}
                />
                <Input
                  label="Password"
                  type="password"
                  placeholder="At least 8 characters"
                  error={errors.password?.message}
                  {...register("password")}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Input
                  label="City"
                  placeholder="Pune"
                  error={errors.city?.message}
                  {...register("city")}
                />
                <Input
                  label="District"
                  placeholder="Pune"
                  error={errors.district?.message}
                  {...register("district")}
                />
                <Input
                  label="State"
                  placeholder="Maharashtra"
                  error={errors.state?.message}
                  {...register("state")}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="GSTIN (Optional)"
                  placeholder="27AABCS1429B1ZB"
                  {...register("gst_number")}
                />
                <Input
                  label="Preferred Crops (comma-separated)"
                  placeholder="Tomato, Onion, Mango"
                  {...register("preferred_crops_csv")}
                />
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                isLoading={isSubmitting}
              >
                Create Buyer Account
              </Button>
            </form>

            <p className="mt-5 text-center text-xs text-brand-muted">
              Already have an account?{" "}
              <Link to="/login" className="font-semibold text-brand-forest hover:underline">
                Sign in
              </Link>{" "}
              • Are you a farmer?{" "}
              <Link to="/register/farmer" className="font-semibold text-brand-forest hover:underline">
                Farmer Registration
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
