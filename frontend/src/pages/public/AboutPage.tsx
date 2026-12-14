import { Link } from "react-router-dom";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent } from "@/components/ui/Card";
import { Leaf, Scale, ShieldCheck, Sprout } from "lucide-react";

export function AboutPage() {
  return (
    <div className="min-h-screen bg-brand-bg">
      <PublicNavbar />
      <main className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
        <Badge variant="green">About FarmRescue AI</Badge>
        <h1 className="mt-3 font-display text-4xl font-bold text-brand-forest">
          Turning post-harvest urgency into fair market opportunity.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-brand-muted">
          Across India, perishable harvests often lose value not because demand
          is absent, but because farmers lack fast price discovery and direct
          connections to bulk buyers before spoilage begins. FarmRescue AI
          bridges this gap with transparent urgency triage, mandi-referenced
          pricing, and competitive auctions.
        </p>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {[
            {
              icon: <Leaf className="h-5 w-5" />,
              title: "Reduce Avoidable Food Loss",
              desc: "Surface at-risk lots early to food processors, cold-chain buyers, and bulk aggregators who can pick up rapidly.",
            },
            {
              icon: <Scale className="h-5 w-5" />,
              title: "Fair, Transparent Price Discovery",
              desc: "Replace opaque distress quotes with reference mandi benchmarks and open multi-buyer bidding.",
            },
            {
              icon: <ShieldCheck className="h-5 w-5" />,
              title: "Honest AI & Data Provenance",
              desc: "Clearly separate Gemini AI recommendations, rule-based fallbacks, and sample market prices from verified facts.",
            },
            {
              icon: <Sprout className="h-5 w-5" />,
              title: "Built for Rural & Enterprise Usability",
              desc: "Mobile-first farmer workflows paired with structured procurement dashboards for processors and FPOs.",
            },
          ].map((item) => (
            <Card key={item.title}>
              <CardContent className="p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-forest/10 text-brand-forest">
                  {item.icon}
                </div>
                <h3 className="mt-4 font-display text-lg font-semibold text-brand-text">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm text-brand-muted">{item.desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link to="/register/farmer">
            <Button>Join as Farmer</Button>
          </Link>
          <Link to="/register/buyer">
            <Button variant="outline">Join as Bulk Buyer</Button>
          </Link>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
