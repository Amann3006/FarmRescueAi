import { Link } from "react-router-dom";
import { Mail, MapPin, Phone, Sprout } from "lucide-react";

export function PublicFooter() {
  return (
    <footer className="border-t border-[#E2E8E3] bg-[#0E3A20] text-white">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="space-y-3 md:col-span-1">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-lime text-brand-forest">
                <Sprout className="h-5 w-5" />
              </div>
              <span className="font-display text-lg font-bold">
                FarmRescue AI
              </span>
            </Link>
            <p className="text-sm leading-relaxed text-emerald-100/80">
              Save the Harvest. Connect the Market. Empower Farmers.
            </p>
            <p className="text-xs text-emerald-200/70">
              AI-assisted stock rescue and transparent bulk auction infrastructure
              for Indian agriculture.
            </p>
          </div>

          <div>
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-brand-lime">
              Platform
            </h4>
            <ul className="space-y-2 text-sm text-emerald-100/85">
              <li>
                <Link to="/marketplace" className="hover:text-white">
                  Explore Marketplace
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="hover:text-white">
                  How It Works
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-white">
                  About FarmRescue
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-brand-lime">
              Get Started
            </h4>
            <ul className="space-y-2 text-sm text-emerald-100/85">
              <li>
                <Link to="/register/farmer" className="hover:text-white">
                  Farmer Onboarding
                </Link>
              </li>
              <li>
                <Link to="/register/buyer" className="hover:text-white">
                  Bulk Buyer Onboarding
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-white">
                  Sign In to Dashboard
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-brand-lime">
              Contact (Demo Support)
            </h4>
            <ul className="space-y-2.5 text-sm text-emerald-100/85">
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-brand-lime" />
                <span>support@farmrescue.ai</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-brand-lime" />
                <span>+91 1800-000-0000 (Demo Helpline)</span>
              </li>
              <li className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-brand-lime" />
                <span>Pune & Nashik Agri-Tech Corridor, India</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-white/15 pt-6 text-xs text-emerald-100/70 sm:flex-row">
          <p>
            © {new Date().getFullYear()} FarmRescue AI. Built for transparent
            post-harvest agricultural stock rescue.
          </p>
          <p>
            Reference mandi prices and sample demo metrics are clearly labelled
            throughout the platform.
          </p>
        </div>
      </div>
    </footer>
  );
}
