import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Gavel, MapPin, Search, SlidersHorizontal } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/services/api";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { AppShell } from "@/components/layout/AppShell";
import { UrgencyBadge, StatusBadge } from "@/components/shared/UrgencyBadge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";
import { EmptyState, ErrorState, LoadingState, Pagination } from "@/components/ui/States";
import { assetUrl, formatDate, formatINR } from "@/lib/utils";
import type { PaginatedResponse, StockListing } from "@/types";

export function MarketplacePage({ embeddedInShell = false }: { embeddedInShell?: boolean }) {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [quality, setQuality] = useState("");
  const [urgency, setUrgency] = useState("");
  const [district, setDistrict] = useState("");
  const [debouncedDistrict, setDebouncedDistrict] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [debouncedMaxPrice, setDebouncedMaxPrice] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
      setDebouncedDistrict(district);
      setDebouncedMaxPrice(maxPrice);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search, district, maxPrice]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [
      "marketplace",
      debouncedSearch,
      quality,
      urgency,
      debouncedDistrict,
      debouncedMaxPrice,
      page,
    ],
    queryFn: async () => {
      const params: Record<string, string | number> = { page };
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (quality) params.quality_grade = quality;
      if (urgency) params.urgency = urgency;
      if (debouncedDistrict.trim()) params.district = debouncedDistrict.trim();
      if (debouncedMaxPrice) params.max_price = debouncedMaxPrice;
      const resp = await api.get<PaginatedResponse<StockListing>>("/marketplace/", {
        params,
      });
      return resp.data;
    },
  });

  const content = (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#DCE5DE] bg-white p-4 shadow-soft">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-muted">
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Filter Available Farm Stock
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-brand-muted" />
            <Input
              placeholder="Search crop, district, or location..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            value={quality}
            onChange={(e) => {
              setQuality(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Quality Grades</option>
            <option value="grade_a">Grade A (Premium)</option>
            <option value="grade_b">Grade B (Standard)</option>
            <option value="processing">Processing Grade</option>
          </Select>
          <Select
            value={urgency}
            onChange={(e) => {
              setUrgency(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Urgency Tiers</option>
            <option value="critical">Critical Urgency</option>
            <option value="high">High Urgency</option>
            <option value="moderate">Moderate Urgency</option>
            <option value="low">Low Urgency</option>
          </Select>
          <Input
            type="number"
            placeholder="Max ₹/kg"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Input
              placeholder="Filter district (e.g. Nashik)"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="h-9 w-52 text-xs"
            />
            {(search || quality || urgency || district || maxPrice) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setDebouncedSearch("");
                  setQuality("");
                  setUrgency("");
                  setDistrict("");
                  setDebouncedDistrict("");
                  setMaxPrice("");
                  setDebouncedMaxPrice("");
                  setPage(1);
                }}
              >
                Reset
              </Button>
            )}
          </div>
          <span className="text-xs text-brand-muted">
            {data?.count ?? 0} verified stock lot(s) available
          </span>
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading live farm stock..." />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.results?.length ? (
        <EmptyState
          title="No matching stock lots found"
          description="Try clearing filters or check back as farmers list new harvests."
        />
      ) : (
        <div className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.results.map((lot) => {
              const imgUrl =
                lot.images?.[0]?.image_url || assetUrl("images/crops-crates.jpg");
              return (
                <Card key={lot.id} className="overflow-hidden transition-shadow hover:shadow-lg">
                  <div className="relative h-44 w-full bg-stone-100">
                    <img
                      src={imgUrl}
                      alt={lot.crop_name}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                      <StatusBadge status={lot.status} />
                      <UrgencyBadge level={lot.latest_analysis?.urgency_level} />
                    </div>
                  </div>
                  <CardContent className="space-y-3 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-lg font-bold text-brand-forest">
                          {lot.crop_name}
                        </h3>
                        <p className="flex items-center gap-1 text-xs text-brand-muted">
                          <MapPin className="h-3.5 w-3.5" />
                          {lot.location_name}, {lot.district}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-brand-forest">
                          {formatINR(lot.expected_price_per_kg)}/kg
                        </p>
                        <p className="text-[11px] text-brand-muted">
                          Min: {formatINR(lot.minimum_acceptable_price)}/kg
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-brand-cream/70 p-2.5 text-xs">
                      <div>
                        <span className="text-brand-muted">Quantity:</span>
                        <p className="font-semibold text-brand-text">
                          {lot.quantity} {lot.unit} ({lot.quantity_in_kg} kg)
                        </p>
                      </div>
                      <div>
                        <span className="text-brand-muted">Harvested:</span>
                        <p className="font-semibold text-brand-text">
                          {formatDate(lot.harvest_date)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <Link to={`/stock/${lot.id}`} className="flex-1">
                        <Button variant="outline" size="sm" className="w-full">
                          View Details
                        </Button>
                      </Link>
                      {lot.active_auction_id && (
                        <Link to={`/auctions/${lot.active_auction_id}`} className="flex-1">
                          <Button variant="secondary" size="sm" className="w-full">
                            <Gavel className="h-3.5 w-3.5" />
                            Join Auction
                          </Button>
                        </Link>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
          <Pagination
            page={page}
            totalCount={data.count}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );

  if (embeddedInShell && user) {
    return (
      <AppShell
        title="Explore Marketplace"
        subtitle="Discover graded agricultural stock and live rescue auctions"
      >
        {content}
      </AppShell>
    );
  }

  return (
    <div className="min-h-screen bg-brand-bg">
      <PublicNavbar />
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-brand-forest">
              Agricultural Stock Marketplace
            </h1>
            <p className="mt-1 text-sm text-brand-muted">
              Browse active farm lots prioritized by AI spoilage-urgency scoring.
            </p>
          </div>
          {!user && (
            <Link to="/register/buyer">
              <Button size="sm">Register as Buyer to Bid</Button>
            </Link>
          )}
        </div>
        {content}
      </main>
      <PublicFooter />
    </div>
  );
}
