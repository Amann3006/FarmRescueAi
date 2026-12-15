import { Link } from "react-router-dom";
import { PlusCircle } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { MandiMarketDashboard } from "@/components/market/MandiMarketDashboard";
import { Button } from "@/components/ui/Button";

export function MarketPricesPage() {
  return (
    <AppShell
      title="Government Mandi Prices & Trends"
      subtitle="Search live AGMARKNET commodity rates, compare nearby mandis, and analyze price trends"
      actions={
        <Link to="/farmer/add-stock">
          <Button size="sm">
            <PlusCircle className="h-4 w-4" />
            List Stock with Price Advice
          </Button>
        </Link>
      }
    >
      <MandiMarketDashboard />
    </AppShell>
  );
}
