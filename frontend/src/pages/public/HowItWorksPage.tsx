import { Link } from "react-router-dom";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

const STEPS = [
  {
    num: "Step 1",
    title: "Farmer lists harvested stock",
    detail:
      "Enter crop type, grade, quantity, storage method, harvest date, expected/minimum price, and upload real produce photos.",
  },
  {
    num: "Step 2",
    title: "AI Stock Rescue Engine evaluates urgency & price",
    detail:
      "Backend Gemini AI (or transparent rule-based fallback) scores spoilage risk from Low to Critical and compares against mandi reference data.",
  },
  {
    num: "Step 3",
    title: "Smart matching alerts relevant buyers",
    detail:
      "Food processors, wholesalers, retailers, hotels, and exporters receive ranked match alerts based on crop, quantity, grade, and location.",
  },
  {
    num: "Step 4",
    title: "Competitive live auction runs on atomic rules",
    detail:
      "Buyers place validated bids above reserve/current highest. Real-time updates arrive via WebSocket or polling fallback.",
  },
  {
    num: "Step 5",
    title: "Farmer accepts the best bid & tracks delivery",
    detail:
      "Accepting an eligible bid creates a single verified transaction showing gross sale, transport deductions, net earnings, and dispatch milestones.",
  },
];

export function HowItWorksPage() {
  return (
    <div className="min-h-screen bg-brand-bg">
      <PublicNavbar />
      <main className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
        <Badge variant="lime">Workflow Architecture</Badge>
        <h1 className="mt-3 font-display text-4xl font-bold text-brand-forest">
          How FarmRescue AI Works
        </h1>
        <p className="mt-3 text-brand-muted">
          A transparent five-stage rescue pipeline connecting harvest supply to
          verified bulk demand.
        </p>

        <div className="mt-10 space-y-5">
          {STEPS.map((s) => (
            <div
              key={s.num}
              className="rounded-2xl border border-[#E2E8E3] bg-white p-6 shadow-soft"
            >
              <span className="text-xs font-bold uppercase tracking-wider text-brand-green">
                {s.num}
              </span>
              <h2 className="mt-1 font-display text-xl font-semibold text-brand-text">
                {s.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-brand-muted">
                {s.detail}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-10 flex gap-3">
          <Link to="/marketplace">
            <Button>Explore Live Marketplace</Button>
          </Link>
          <Link to="/register/farmer">
            <Button variant="outline">List Your Stock</Button>
          </Link>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
