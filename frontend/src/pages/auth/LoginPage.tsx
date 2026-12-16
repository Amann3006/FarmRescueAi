import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Sprout } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { extractErrorMessage } from "@/services/api";
import { roleHomePath } from "@/components/auth/ProtectedRoute";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState("");

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginForm) => {
    setServerError("");
    try {
      const user = await login(values.email, values.password);
      toast.success(`Welcome back, ${user.full_name}`);
      navigate(roleHomePath(user.role), { replace: true });
    } catch (err) {
      setServerError(extractErrorMessage(err, "Unable to sign in."));
    }
  };

  const fillDemoAccount = (email: string, password: string) => {
    setValue("email", email);
    setValue("password", password);
  };

  return (
    <div className="min-h-screen bg-brand-bg">
      <PublicNavbar />
      <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:py-16">
        <Card>
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-forest text-brand-lime">
              <Sprout className="h-6 w-6" />
            </div>
            <CardTitle className="text-2xl text-brand-forest">
              Sign in to FarmRescue AI
            </CardTitle>
            <CardDescription>
              Access your farmer, buyer, or administrator workspace
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {serverError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-brand-danger">
                {serverError}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <Input
                label="Email Address"
                type="email"
                placeholder="you@example.com"
                error={errors.email?.message}
                {...register("email")}
              />
              <Input
                label="Password"
                type="password"
                placeholder="••••••••"
                error={errors.password?.message}
                {...register("password")}
              />
              <Button
                type="submit"
                className="w-full"
                size="lg"
                isLoading={isSubmitting}
              >
                Sign In
              </Button>
            </form>

            <div className="rounded-xl border border-[#E2E8E3] bg-brand-cream/70 p-3.5 text-xs">
              <p className="font-semibold text-brand-forest">
                Try a Demo Account (1-Tap Fill):
              </p>
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => fillDemoAccount("farmer@farmrescue.demo", "FarmRescue#2026")}
                  className="min-h-[40px] rounded-lg border border-[#CBD6CE] bg-white px-2.5 py-1.5 font-semibold text-brand-forest hover:bg-emerald-50"
                >
                  Farmer
                </button>
                <button
                  type="button"
                  onClick={() => fillDemoAccount("buyer@farmrescue.demo", "FarmRescue#2026")}
                  className="min-h-[40px] rounded-lg border border-[#CBD6CE] bg-white px-2.5 py-1.5 font-semibold text-brand-forest hover:bg-emerald-50"
                >
                  Buyer
                </button>
                <button
                  type="button"
                  onClick={() => fillDemoAccount("admin@farmrescue.demo", "FarmRescue#2026")}
                  className="min-h-[40px] rounded-lg border border-[#CBD6CE] bg-white px-2.5 py-1.5 font-semibold text-brand-forest hover:bg-emerald-50"
                >
                  Admin
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2 border-t border-[#E2E8E3] pt-4 text-center text-xs text-brand-muted">
              <span>New to FarmRescue AI?</span>
              <div className="flex justify-center gap-3 font-semibold text-brand-forest">
                <Link to="/register/farmer" className="hover:underline">
                  Register as Farmer
                </Link>
                <span>•</span>
                <Link to="/register/buyer" className="hover:underline">
                  Register as Buyer
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
