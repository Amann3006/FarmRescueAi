import React, { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  Bell,
  BotMessageSquare,
  ClipboardList,
  Gavel,
  Home,
  IndianRupee,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldAlert,
  ShoppingBag,
  Sprout,
  Store,
  Trophy,
  Truck,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { LanguageSelector } from "@/components/shared/LanguageSelector";
import { api } from "@/services/api";
import { cn } from "@/lib/utils";
import type { PaginatedResponse, NotificationItem } from "@/types";

interface NavItem {
  to: string;
  label: string;
  shortLabel?: string;
  icon: React.ReactNode;
}

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSidebarOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sidebarOpen]);

  const { data: notifData } = useQuery({
    queryKey: ["notifications-unread-count"],
    queryFn: async () => {
      const resp = await api.get<PaginatedResponse<NotificationItem>>(
        "/notifications/?is_read=false&page_size=1"
      );
      return resp.data;
    },
    enabled: Boolean(user),
    refetchInterval: 20000,
    retry: false,
  });

  const unreadCount = notifData?.count ?? 0;

  const farmerNav: NavItem[] = [
    {
      to: "/farmer/dashboard",
      label: "Home",
      shortLabel: "Home",
      icon: <Home className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/farmer/stock",
      label: "My Harvest",
      shortLabel: "Harvest",
      icon: <Package className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/farmer/ai-analysis",
      label: "AI Helper",
      shortLabel: "AI Help",
      icon: <BotMessageSquare className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/farmer/market-prices",
      label: "Mandi Prices",
      shortLabel: "Mandi",
      icon: <IndianRupee className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/farmer/auctions",
      label: "Live Auctions",
      shortLabel: "Auctions",
      icon: <Gavel className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/farmer/transactions",
      label: "Sales & Pickup",
      shortLabel: "Sales",
      icon: <Truck className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/profile",
      label: "Profile & Farm",
      shortLabel: "Profile",
      icon: <UserCircle className="h-5 w-5 shrink-0" />,
    },
  ];

  const buyerNav: NavItem[] = [
    {
      to: "/buyer/dashboard",
      label: "Home",
      shortLabel: "Home",
      icon: <Home className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/buyer/marketplace",
      label: "Explore Harvest",
      shortLabel: "Market",
      icon: <Store className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/buyer/bids",
      label: "My Bids",
      shortLabel: "Bids",
      icon: <Gavel className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/buyer/won",
      label: "Won Auctions",
      shortLabel: "Won",
      icon: <Trophy className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/buyer/purchases",
      label: "Orders",
      shortLabel: "Orders",
      icon: <ShoppingBag className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/buyer/requirements",
      label: "Crop Needs",
      shortLabel: "Needs",
      icon: <ClipboardList className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/profile",
      label: "Business Profile",
      shortLabel: "Profile",
      icon: <UserCircle className="h-5 w-5 shrink-0" />,
    },
  ];

  const adminNav: NavItem[] = [
    {
      to: "/admin/dashboard",
      label: "Overview",
      shortLabel: "Home",
      icon: <BarChart3 className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/admin/users",
      label: "Users",
      shortLabel: "Users",
      icon: <Users className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/admin/listings",
      label: "Listings",
      shortLabel: "Stock",
      icon: <Package className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/admin/auctions",
      label: "Auctions",
      shortLabel: "Auctions",
      icon: <Gavel className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/admin/transactions",
      label: "Transactions",
      shortLabel: "Sales",
      icon: <ClipboardList className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/admin/reports",
      label: "Flagged",
      shortLabel: "Flagged",
      icon: <ShieldAlert className="h-5 w-5 shrink-0" />,
    },
    {
      to: "/notifications",
      label: "Alerts",
      shortLabel: "Alerts",
      icon: <Bell className="h-5 w-5 shrink-0" />,
    },
  ];

  const navItems =
    user?.role === "farmer"
      ? farmerNav
      : user?.role === "buyer"
      ? buyerNav
      : adminNav;

  const mobileBottomItems = navItems.slice(0, 5);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const renderSidebar = (isMobileDrawer = false) => {
    const isMini = collapsed && !isMobileDrawer;
    return (
      <div className="flex h-full flex-col justify-between bg-[#123D24] text-white">
        <div>
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
            <Link
              to="/"
              className="flex items-center gap-2.5 overflow-hidden"
              onClick={() => setSidebarOpen(false)}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-brand-forest shadow-sm">
                <Sprout className="h-5 w-5" />
              </div>
              {!isMini && (
                <div className="min-w-0">
                  <span className="block truncate font-display text-base font-bold leading-tight">
                    FarmRescue AI
                  </span>
                  <span className="block truncate text-[11px] font-medium capitalize text-emerald-200">
                    {user?.role || "member"} workspace
                  </span>
                </div>
              )}
            </Link>

            {isMobileDrawer ? (
              <button
                type="button"
                className="rounded-xl p-2 text-emerald-100 hover:bg-white/10"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            ) : (
              <button
                type="button"
                className="hidden rounded-lg p-1.5 text-emerald-200 hover:bg-white/10 hover:text-white lg:inline-flex"
                onClick={() => setCollapsed((c) => !c)}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>
            )}
          </div>

          <nav aria-label="Primary navigation" className="space-y-1.5 px-3 py-4">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                title={isMini ? item.label : undefined}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn(
                    "flex items-center justify-between rounded-xl px-3.5 py-3 text-sm font-medium transition-colors",
                    isMini && "justify-center px-2",
                    isActive
                      ? "bg-white text-brand-forest font-semibold shadow-sm"
                      : "text-emerald-50/90 hover:bg-white/10 hover:text-white"
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cn(
                        "flex items-center gap-3",
                        isMini && "justify-center"
                      )}
                    >
                      {item.icon}
                      {!isMini && <span>{item.label}</span>}
                    </span>
                    {!isMini && isActive && (
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-brand-green"
                      />
                    )}
                  </>
                )}
              </NavLink>
            ))}

            {user?.role !== "admin" && (
              <NavLink
                to="/notifications"
                title={isMini ? "Alerts" : undefined}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn(
                    "flex items-center justify-between rounded-xl px-3.5 py-3 text-sm font-medium transition-colors",
                    isMini && "justify-center px-2",
                    isActive
                      ? "bg-white text-brand-forest font-semibold shadow-sm"
                      : "text-emerald-50/90 hover:bg-white/10 hover:text-white"
                  )
                }
              >
                <span className={cn("flex items-center gap-3", isMini && "justify-center")}>
                  <Bell className="h-5 w-5 shrink-0" />
                  {!isMini && <span>Alerts</span>}
                </span>
                {!isMini && unreadCount > 0 && (
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-brand-text">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            )}
          </nav>
        </div>

        <div className="border-t border-white/10 p-3.5">
          {!isMini && (
            <div className="mb-3 rounded-xl bg-white/10 px-3.5 py-2.5">
              <p className="truncate text-sm font-semibold">{user?.full_name}</p>
              <p className="truncate text-xs text-emerald-100/80">
                {user?.farmer_profile?.district ||
                  user?.buyer_profile?.district ||
                  user?.email}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            title={isMini ? "Sign out" : undefined}
            className={cn(
              "flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-emerald-100 transition hover:bg-white/10 hover:text-white",
              isMini && "justify-center px-2"
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!isMini && <span>Sign out</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-brand-bg text-brand-text">
      {/* Collapsible Desktop Sidebar */}
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 transition-all duration-200 lg:block",
          collapsed ? "w-20" : "w-64"
        )}
      >
        {renderSidebar(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] shadow-2xl">
            {renderSidebar(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[#E3EAE5] bg-white/95 px-4 py-3.5 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#DCE5DE] bg-white text-brand-text hover:bg-brand-cream lg:hidden"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate font-display text-lg font-bold text-brand-forest sm:text-2xl">
                  {title}
                </h1>
                {subtitle && (
                  <p className="line-clamp-1 text-xs text-brand-muted sm:text-sm">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <LanguageSelector compact />
              {actions}
              <Link
                to="/notifications"
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#DCE5DE] bg-white text-brand-text hover:bg-brand-cream"
                aria-label="Alerts and notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 sm:px-6 sm:py-7 lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Thumb-Friendly Mobile Bottom Navigation */}
      <nav
        aria-label="Quick mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#DCE5DE] bg-white/95 px-1 py-1.5 backdrop-blur-md lg:hidden"
      >
        {mobileBottomItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn(
                "flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-medium transition-colors",
                isActive
                  ? "bg-emerald-50 font-semibold text-brand-forest"
                  : "text-brand-muted hover:text-brand-forest"
              )
            }
          >
            {item.icon}
            <span className="truncate max-w-full">{item.shortLabel || item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
