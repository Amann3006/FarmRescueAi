import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Menu, Sprout, X } from "lucide-react";
import { LanguageSelector } from "@/components/shared/LanguageSelector";
import { Button } from "@/components/ui/Button";

export function PublicNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors ${
      isActive
        ? "text-brand-forest font-semibold"
        : "text-brand-muted hover:text-brand-forest"
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E8E3] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-forest text-brand-lime shadow-sm">
            <Sprout className="h-5 w-5" />
          </div>
          <div>
            <span className="font-display text-lg font-bold tracking-tight text-brand-forest">
              FarmRescue <span className="text-brand-green">AI</span>
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-7 md:flex">
          <NavLink to="/about" className={navLinkClass}>
            About FarmRescue
          </NavLink>
          <NavLink to="/how-it-works" className={navLinkClass}>
            How It Works
          </NavLink>
          <NavLink to="/marketplace" className={navLinkClass}>
            Marketplace
          </NavLink>
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          <LanguageSelector />
          <Link to="/login">
            <Button variant="ghost" size="sm">
              Log in
            </Button>
          </Link>
          <Link to="/register/buyer">
            <Button variant="outline" size="sm">
              Buyer Sign Up
            </Button>
          </Link>
          <Link to="/register/farmer">
            <Button variant="default" size="sm">
              Sell Your Stock
            </Button>
          </Link>
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <LanguageSelector compact />
          <button
            type="button"
            className="rounded-lg p-2 text-brand-text hover:bg-stone-100"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-expanded={mobileOpen}
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#E2E8E3] bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            <Link
              to="/about"
              className="py-1 text-sm font-medium text-brand-text"
              onClick={() => setMobileOpen(false)}
            >
              About FarmRescue
            </Link>
            <Link
              to="/how-it-works"
              className="py-1 text-sm font-medium text-brand-text"
              onClick={() => setMobileOpen(false)}
            >
              How It Works
            </Link>
            <Link
              to="/marketplace"
              className="py-1 text-sm font-medium text-brand-text"
              onClick={() => setMobileOpen(false)}
            >
              Explore Marketplace
            </Link>
            <div className="mt-2 flex flex-col gap-2 border-t border-[#E2E8E3] pt-3">
              <Link to="/login" onClick={() => setMobileOpen(false)}>
                <Button variant="outline" className="w-full">
                  Log in
                </Button>
              </Link>
              <Link to="/register/farmer" onClick={() => setMobileOpen(false)}>
                <Button className="w-full">Sell Your Stock</Button>
              </Link>
              <Link to="/register/buyer" onClick={() => setMobileOpen(false)}>
                <Button variant="secondary" className="w-full">
                  Register as Buyer
                </Button>
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
