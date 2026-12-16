import { Link } from "react-router-dom";
import { PlusCircle } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { MandiMarketDashboard } from "@/components/market/MandiMarketDashboard";
import { Button } from "@/components/ui/Button";

export function MarketPricesPage() {
  return (
    <AppShell
      title="Mandi Prices"
      subtitle="Check today's government mandi rates, compare nearby markets, and see price trends"
      actions={
        <Link to="/farmer/add-stock">
          <Button size="sm">
            <PlusCircle className="h-4 w-4" />
            Sell a Crop
          </Button>
        </Link>
      }
    >
      <MandiMarketDashboard />
    </AppShell>
  );
}
