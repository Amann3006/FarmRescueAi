import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  Clock,
  Gavel,
  IndianRupee,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Truck,
  Users,
} from "lucide-react";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent } from "@/components/ui/Card";
import { assetUrl } from "@/lib/utils";

const DEMO_STATS = [
  {
    label: "Simulated Produce Rescued",
    value: "420+ Tons",
    note: "Demo simulation metric",
  },
  {
    label: "Average Bid Turnaround",
    value: "< 4 Hours",
    note: "Demo benchmark",
  },
  {
    label: "Verified Buyer Categories",
    value: "6 Channels",
    note: "Processors, Wholesalers, Retailers & more",
  },
  {
    label: "Price Guidance Coverage",
    value: "25+ Mandis",
    note: "Sample & Agmarknet adapter",
  },
];

const DEMO_TESTIMONIALS = [
  {
    quote:
      "When unexpected rain hit our Nashik tomato harvest, listing 3.5 tons with a Critical urgency score brought 4 bulk food processors into an auction within hours.",
    author: "Ramesh Patil (Sample Farmer Story)",
    role: "Vegetable Grower, Nashik — Demo Scenario",
  },
  {
    quote:
      "Our dehydration unit needs consistent Grade-B onions before spoilage sets in. FarmRescue's matching engine cuts our procurement cycle in half.",
    author: "Ananya Deshmukh (Sample Buyer Story)",
    role: "Food Processing Procurement — Demo Scenario",
  },
];

const FAQS = [
  {
    q: "How does the AI Stock Rescue Engine estimate spoilage urgency?",
    a: "Our backend AI service evaluates crop perishability, harvest date, storage conditions (ambient vs. cold storage), temperature/humidity when provided, and stock quantity. It assigns transparent urgency tiers (Low, Moderate, High, Critical) with explicit confidence notes—and never fabricates exact remaining shelf-life hours from incomplete data.",
  },
  {
    q: "Are the mandi prices live or simulated?",
    a: "FarmRescue AI includes a modular Market Data Provider abstraction supporting Agmarknet / e-NAM APIs when configured. When live keys are unavailable, it uses clearly labelled sample mandi reference prices with source name and timestamp shown beside every recommendation.",
  },
  {
    q: "How are simultaneous bids handled in auctions?",
    a: "Every bid is validated on the backend inside an atomic database transaction using row-level locking (SELECT FOR UPDATE), enforcing minimum bid rules, auction expiry checks, ownership validation, and an immutable bid ledger.",
  },
  {
    q: "Does a farmer have to accept the highest bid automatically?",
    a: "No. Farmers review active and closed bids, inspect buyer profiles and offered pickup schedules, and explicitly accept the best eligible bid to generate a verified transaction record.",
  },
];

export function LandingPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-brand-bg text-brand-text">
      <PublicNavbar />

      {/* HERO */}
      <section className="relative overflow-hidden border-b border-[#E2E8E3] bg-gradient-to-b from-brand-cream via-white to-brand-bg">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="space-y-6 lg:col-span-6"
          >
            <Badge variant="lime" className="px-3 py-1 text-xs">
              <Sparkles className="h-3.5 w-3.5" />
              Save the Harvest. Connect the Market. Empower Farmers.
            </Badge>

            <h1 className="font-display text-4xl font-bold tracking-tight text-brand-forest sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
              Don&apos;t Let Your Harvest Become a Loss.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-brand-muted sm:text-lg">
              FarmRescue AI helps Indian farmers rescue perishable agricultural
              stock before spoilage strikes—combining AI urgency scoring,
              transparent mandi price guidance, smart buyer matching, and live
              competitive auctions.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link to="/register/farmer">
                <Button size="lg" className="gap-2">
                  Sell Your Stock
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/marketplace">
                <Button variant="outline" size="lg">
                  Explore Marketplace
                </Button>
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-[#E2E8E3] pt-5 text-sm">
              <div>
                <p className="font-semibold text-brand-forest">AI Triage</p>
                <p className="text-xs text-brand-muted">
                  Urgency &amp; spoilage risk assessment
                </p>
              </div>
              <div>
                <p className="font-semibold text-brand-forest">Direct Bulk Bids</p>
                <p className="text-xs text-brand-muted">
                  Processors, FPOs &amp; wholesalers
                </p>
              </div>
              <div>
                <p className="font-semibold text-brand-forest">Atomic Ledger</p>
                <p className="text-xs text-brand-muted">
                  Verified bids &amp; net earnings
                </p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="relative lg:col-span-6"
          >
            <div className="overflow-hidden rounded-3xl border border-[#DCE5DE] bg-white p-2 shadow-card">
              <img
                src={assetUrl("images/hero-harvest.jpg")}
                alt="Freshly harvested Indian produce prepared for direct bulk auction dispatch"
                className="h-[340px] w-full rounded-2xl object-cover sm:h-[420px]"
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:absolute sm:-bottom-5 sm:left-6 sm:right-6 sm:mt-0">
              <div className="rounded-2xl border border-[#E2E8E3] bg-white/95 p-3.5 shadow-soft backdrop-blur">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-700">
                  <Clock className="h-4 w-4 text-brand-warning" />
                  Urgency Alert Engine
                </div>
                <p className="mt-1 text-xs text-brand-muted">
                  Prioritizes perishable lots before market window closes
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8E3] bg-white/95 p-3.5 shadow-soft backdrop-blur">
                <div className="flex items-center gap-2 text-xs font-semibold text-brand-forest">
                  <Gavel className="h-4 w-4 text-brand-green" />
                  Live Competitive Auctions
                </div>
                <p className="mt-1 text-xs text-brand-muted">
                  Transparent highest bid, history &amp; farmer acceptance
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* DEMO IMPACT STATS */}
      <section className="border-b border-[#E2E8E3] bg-white py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
              Platform Impact Benchmarks
            </span>
            <Badge variant="neutral">Demo / Simulated Metrics</Badge>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {DEMO_STATS.map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-[#E6ECE7] bg-brand-cream/60 p-5"
              >
                <p className="font-display text-2xl font-bold text-brand-forest">
                  {stat.value}
                </p>
                <p className="mt-1 text-sm font-semibold text-brand-text">
                  {stat.label}
                </p>
                <p className="mt-0.5 text-xs text-brand-muted">{stat.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <Badge variant="green">End-to-End Rescue Workflow</Badge>
            <h2 className="mt-3 font-display text-3xl font-bold text-brand-forest sm:text-4xl">
              From harvest gate to verified buyer dispatch
            </h2>
            <p className="mt-3 text-brand-muted">
              Built for speed when crops are perishable and clarity when prices
              matter most.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-4">
            {[
              {
                step: "01",
                icon: <Truck className="h-5 w-5" />,
                title: "List Harvest Stock",
                desc: "Add crop grade, quantity, storage conditions, harvest date, and lot photos in minutes.",
              },
              {
                step: "02",
                icon: <BrainCircuit className="h-5 w-5" />,
                title: "AI Urgency & Price Guide",
                desc: "Receive spoilage urgency scoring and mandi-referenced suggested listing price ranges.",
              },
              {
                step: "03",
                icon: <Gavel className="h-5 w-5" />,
                title: "Smart Match & Auction",
                desc: "Matched bulk buyers compete in time-boxed auctions with real-time highest bid updates.",
              },
              {
                step: "04",
                icon: <IndianRupee className="h-5 w-5" />,
                title: "Accept & Track Payout",
                desc: "Farmer selects the best offer, generating a transaction and delivery status timeline.",
              },
            ].map((item) => (
              <Card key={item.step} className="relative overflow-hidden">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-forest/10 text-brand-forest">
                      {item.icon}
                    </div>
                    <span className="font-display text-2xl font-bold text-brand-forest/20">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-lg font-semibold text-brand-text">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-brand-muted">
                    {item.desc}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* FARMER & BUYER BENEFITS */}
      <section className="border-y border-[#E2E8E3] bg-white py-16">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div className="rounded-3xl border border-[#DCE5DE] bg-brand-cream p-8">
            <Badge variant="default">For Farmers &amp; FPOs</Badge>
            <h3 className="mt-3 font-display text-2xl font-bold text-brand-forest">
              Protect harvest value before distress selling
            </h3>
            <ul className="mt-5 space-y-3 text-sm text-brand-text">
              {[
                "Instant spoilage-risk triage (Low to Critical urgency) with clear reasoning",
                "Transparent price benchmark ranges referencing available mandi data",
                "Direct access to processors, wholesalers, retailers & exporters",
                "Full visibility into gross sale, transport deductions, and net earnings",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-green" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6">
              <Link to="/register/farmer">
                <Button>Create Farmer Account</Button>
              </Link>
            </div>
          </div>

          <div className="rounded-3xl border border-[#DCE5DE] bg-[#103D22] p-8 text-white">
            <Badge variant="lime">For Agricultural Buyers</Badge>
            <h3 className="mt-3 font-display text-2xl font-bold">
              Source graded bulk produce directly from farms
            </h3>
            <ul className="mt-5 space-y-3 text-sm text-emerald-50/90">
              {[
                "Filter lots by crop, grade, location, quantity, urgency, and price",
                "Smart match recommendations aligned with your procurement profile",
                "Real-time competitive bidding with instant outbid alerts",
                "Structured purchase orders and transparent pickup scheduling",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-lime" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6">
              <Link to="/register/buyer">
                <Button variant="accent">Register as Bulk Buyer</Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* AI ENGINE & SMART AUCTION DEEP DIVE */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl space-y-12 px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="overflow-hidden rounded-3xl border border-[#DCE5DE] bg-white p-2 shadow-card lg:col-span-5">
              <img
                src={assetUrl("images/crops-crates.jpg")}
                alt="Graded tomatoes, onions, mangoes, and green chilies in harvest crates"
                className="h-72 w-full rounded-2xl object-cover"
              />
            </div>
            <div className="space-y-4 lg:col-span-7">
              <Badge variant="warning">Honest, Explainable AI</Badge>
              <h2 className="font-display text-3xl font-bold text-brand-forest">
                AI Stock Rescue Engine — Built with Agricultural Honesty
              </h2>
              <p className="text-brand-muted">
                Powered on the backend by Google Gemini (with an explicit,
                clearly labelled rule-based fallback when API credentials are
                absent), FarmRescue AI evaluates harvest age, crop sensitivity,
                storage conditions, and ambient weather context to recommend:
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E2E8E3] bg-white p-4">
                  <p className="text-sm font-semibold text-brand-forest">
                    Urgency &amp; Spoilage Risk
                  </p>
                  <p className="mt-1 text-xs text-brand-muted">
                    Clear Low / Moderate / High / Critical tiers with stated
                    confidence levels—never fabricated shelf-life claims.
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8E3] bg-white p-4">
                  <p className="text-sm font-semibold text-brand-forest">
                    Target Buyer Channels
                  </p>
                  <p className="mt-1 text-xs text-brand-muted">
                    Suggests food processors for urgent lots or fresh retailers
                    and exporters for cold-stored Grade-A stock.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <Badge variant="default">Atomic Auction Infrastructure</Badge>
              <h2 className="font-display text-3xl font-bold text-brand-forest">
                Smart Auctions Engineered for Fairness &amp; Concurrency
              </h2>
              <p className="text-brand-muted">
                Farmers set reserve and starting prices along with auction
                windows. Competing buyers bid in real time over WebSockets (with
                automatic polling fallback), backed by database transactions and
                row-level locking so duplicate or late bids are always rejected.
              </p>
              <div className="flex flex-wrap gap-4 pt-2 text-sm font-medium text-brand-forest">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-brand-green" />
                  Immutable Bid History
                </span>
                <span className="flex items-center gap-1.5">
                  <TrendingUp className="h-4 w-4 text-brand-green" />
                  Instant Outbid Notifications
                </span>
                <span className="flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-brand-green" />
                  Farmer-Controlled Acceptance
                </span>
              </div>
            </div>
            <div className="overflow-hidden rounded-3xl border border-[#DCE5DE] bg-white p-2 shadow-card lg:col-span-5">
              <img
                src={assetUrl("images/mandi-logistics.jpg")}
                alt="Modern agricultural aggregation hub and produce dispatch"
                className="h-72 w-full rounded-2xl object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* SAMPLE / DEMO TESTIMONIALS */}
      <section className="border-y border-[#E2E8E3] bg-brand-cream/70 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-bold text-brand-forest">
                Sample Rescue Scenarios
              </h2>
              <p className="text-sm text-brand-muted">
                Illustrative stories showing how farmers and bulk buyers use
                FarmRescue AI.
              </p>
            </div>
            <Badge variant="neutral">Sample / Demo Content</Badge>
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            {DEMO_TESTIMONIALS.map((item) => (
              <Card key={item.author}>
                <CardContent className="p-6">
                  <p className="text-sm italic leading-relaxed text-brand-text">
                    &ldquo;{item.quote}&rdquo;
                  </p>
                  <div className="mt-4 border-t border-[#E2E8E3] pt-3">
                    <p className="text-sm font-semibold text-brand-forest">
                      {item.author}
                    </p>
                    <p className="text-xs text-brand-muted">{item.role}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center font-display text-3xl font-bold text-brand-forest">
            Frequently Asked Questions
          </h2>
          <div className="mt-8 space-y-3">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={faq.q}
                  className="rounded-2xl border border-[#E2E8E3] bg-white"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-brand-text"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-brand-muted transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-[#F0F4F1] px-5 py-4 text-sm leading-relaxed text-brand-muted">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
