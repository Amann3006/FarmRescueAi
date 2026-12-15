import React, { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  Bell,
  BrainCircuit,
  ClipboardList,
  Gavel,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  ShieldAlert,
  ShoppingBag,
  Sprout,
  Store,
  TrendingUp,
  Trophy,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/services/api";
import { cn } from "@/lib/utils";
import type { PaginatedResponse, NotificationItem } from "@/types";

interface NavItem {
  to: string;
  label: string;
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
      label: "Dashboard",
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      to: "/farmer/stock",
      label: "My Stock",
      icon: <Package className="h-4 w-4" />,
    },
    {
      to: "/farmer/add-stock",
      label: "Add Stock",
      icon: <PlusCircle className="h-4 w-4" />,
    },
    {
      to: "/farmer/ai-analysis",
      label: "AI Stock Analysis",
      icon: <BrainCircuit className="h-4 w-4" />,
    },
    {
      to: "/farmer/market-prices",
      label: "Mandi Prices",
      icon: <TrendingUp className="h-4 w-4" />,
    },
    {
      to: "/farmer/auctions",
      label: "My Auctions",
      icon: <Gavel className="h-4 w-4" />,
    },
    {
      to: "/farmer/transactions",
      label: "Sales & Deliveries",
      icon: <ClipboardList className="h-4 w-4" />,
    },
    {
      to: "/notifications",
      label: "Notifications",
      icon: <Bell className="h-4 w-4" />,
    },
    {
      to: "/profile",
      label: "Profile & Farms",
      icon: <UserCircle className="h-4 w-4" />,
    },
  ];

  const buyerNav: NavItem[] = [
    {
      to: "/buyer/dashboard",
      label: "Dashboard",
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      to: "/buyer/marketplace",
      label: "Explore Marketplace",
      icon: <Store className="h-4 w-4" />,
    },
    {
      to: "/buyer/bids",
      label: "My Bids",
      icon: <Gavel className="h-4 w-4" />,
    },
    {
      to: "/buyer/won",
      label: "Won Auctions",
      icon: <Trophy className="h-4 w-4" />,
    },
    {
      to: "/buyer/purchases",
      label: "Purchase History",
      icon: <ShoppingBag className="h-4 w-4" />,
    },
    {
      to: "/buyer/requirements",
      label: "Requirements",
      icon: <ClipboardList className="h-4 w-4" />,
    },
    {
      to: "/notifications",
      label: "Notifications",
      icon: <Bell className="h-4 w-4" />,
    },
    {
      to: "/profile",
      label: "Business Profile",
      icon: <UserCircle className="h-4 w-4" />,
    },
  ];

  const adminNav: NavItem[] = [
    {
      to: "/admin/dashboard",
      label: "Admin Dashboard",
      icon: <BarChart3 className="h-4 w-4" />,
    },
    {
      to: "/admin/users",
      label: "Users",
      icon: <Users className="h-4 w-4" />,
    },
    {
      to: "/admin/listings",
      label: "Listings",
      icon: <Package className="h-4 w-4" />,
    },
    {
      to: "/admin/auctions",
      label: "Auctions",
      icon: <Gavel className="h-4 w-4" />,
    },
    {
      to: "/admin/transactions",
      label: "Transactions",
      icon: <ClipboardList className="h-4 w-4" />,
    },
    {
      to: "/admin/reports",
      label: "Flagged & Reports",
      icon: <ShieldAlert className="h-4 w-4" />,
    },
    {
      to: "/notifications",
      label: "Notifications",
      icon: <Bell className="h-4 w-4" />,
    },
  ];

  const navItems =
    user?.role === "farmer"
      ? farmerNav
      : user?.role === "buyer"
      ? buyerNav
      : adminNav;

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0E3A20] text-white">
      <div>
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-lime text-brand-forest">
              <Sprout className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-base font-bold leading-none">
                FarmRescue AI
              </span>
              <span className="mt-0.5 block text-[11px] uppercase tracking-wider text-brand-lime">
                {user?.role} portal
              </span>
            </div>
          </Link>
          <button
            type="button"
            className="rounded-lg p-1 text-emerald-100 hover:bg-white/10 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1 px-3 py-4">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-brand-lime text-brand-forest font-semibold shadow-sm"
                    : "text-emerald-100/85 hover:bg-white/10 hover:text-white"
                )
              }
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {item.to === "/notifications" && unreadCount > 0 && (
                <span className="rounded-full bg-brand-warning px-2 py-0.5 text-[11px] font-bold text-brand-text">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="border-t border-white/10 p-4">
        <div className="mb-3 rounded-xl bg-white/10 p-3">
          <p className="truncate text-sm font-semibold">{user?.full_name}</p>
          <p className="truncate text-xs text-emerald-100/75">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-emerald-100 hover:bg-white/10 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-brand-bg">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[#E2E8E3] bg-white/90 px-4 py-3.5 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="rounded-lg border border-[#DCE5DE] p-2 text-brand-text lg:hidden"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open sidebar"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="font-display text-xl font-bold text-brand-forest sm:text-2xl">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-xs text-brand-muted sm:text-sm">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              {actions}
              <Link
                to="/notifications"
                className="relative rounded-xl border border-[#DCE5DE] bg-white p-2 text-brand-text hover:bg-brand-cream"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-danger px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
