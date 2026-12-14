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

const farmerSchema = z.object({
  full_name: z.string().min(2, "Full name is required"),
  email: z.string().email("Enter a valid email"),
  phone: z.string().min(8, "Enter a valid phone number"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  village: z.string().optional(),
  taluka: z.string().optional(),
  district: z.string().min(2, "District is required"),
  state: z.string().min(2, "State is required"),
  pincode: z.string().optional(),
  farm_name: z.string().optional(),
  storage_facility: z.enum([
    "none",
    "shaded_shed",
    "ventilated_godown",
    "cold_storage",
  ]),
});

type FarmerForm = z.infer<typeof farmerSchema>;

export function FarmerRegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FarmerForm>({
    resolver: zodResolver(farmerSchema),
    defaultValues: {
      state: "Maharashtra",
      storage_facility: "shaded_shed",
    },
  });

  const onSubmit = async (values: FarmerForm) => {
    setServerError("");
    try {
      await registerUser({
        ...values,
        role: "farmer",
      });
      toast.success("Farmer account created! Welcome to FarmRescue AI.");
      navigate("/farmer/dashboard", { replace: true });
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
              Farmer Onboarding
            </CardTitle>
            <CardDescription>
              Create your farm profile to list harvested stock, run AI urgency
              triage, and launch direct buyer auctions.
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
                  label="Full Name"
                  placeholder="Ramesh Patil"
                  error={errors.full_name?.message}
                  {...register("full_name")}
                />
                <Input
                  label="Phone Number"
                  placeholder="+91 9876543210"
                  error={errors.phone?.message}
                  {...register("phone")}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Email Address"
                  type="email"
                  placeholder="ramesh@farm.in"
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
                  label="Village / Town"
                  placeholder="Niphad"
                  {...register("village")}
                />
                <Input
                  label="District"
                  placeholder="Nashik"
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
                  label="Primary Farm Name"
                  placeholder="Patil Agro Orchards"
                  {...register("farm_name")}
                />
                <Select
                  label="Available Storage Facility"
                  {...register("storage_facility")}
                >
                  <option value="none">Open / Field Stacked</option>
                  <option value="shaded_shed">Shaded Farm Shed</option>
                  <option value="ventilated_godown">Ventilated Godown</option>
                  <option value="cold_storage">Cold Storage</option>
                </Select>
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                isLoading={isSubmitting}
              >
                Create Farmer Account
              </Button>
            </form>

            <p className="mt-5 text-center text-xs text-brand-muted">
              Already registered?{" "}
              <Link to="/login" className="font-semibold text-brand-forest hover:underline">
                Sign in
              </Link>{" "}
              • Want to buy produce instead?{" "}
              <Link to="/register/buyer" className="font-semibold text-brand-forest hover:underline">
                Buyer Registration
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
