import { Badge } from "@/components/ui/Badge";

export function UrgencyBadge({ level }: { level?: string | null }) {
  if (!level) return <Badge variant="neutral">Not Analyzed</Badge>;
  const map: Record<
    string,
    { label: string; variant: "green" | "info" | "warning" | "danger" }
  > = {
    low: { label: "Low Urgency", variant: "green" },
    moderate: { label: "Moderate Urgency", variant: "info" },
    high: { label: "High Urgency", variant: "warning" },
    critical: { label: "Critical Urgency", variant: "danger" },
  };
  const cfg = map[level.toLowerCase()] || { label: level, variant: "info" };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<
    string,
    {
      label: string;
      variant: "default" | "green" | "lime" | "warning" | "danger" | "neutral" | "info";
    }
  > = {
    draft: { label: "Draft", variant: "neutral" },
    active: { label: "Active", variant: "green" },
    under_auction: { label: "Under Auction", variant: "lime" },
    sold: { label: "Sold", variant: "default" },
    expired: { label: "Expired", variant: "neutral" },
    cancelled: { label: "Cancelled", variant: "danger" },
    scheduled: { label: "Scheduled", variant: "info" },
    live: { label: "Live Auction", variant: "lime" },
    closed: { label: "Closed", variant: "warning" },
    accepted: { label: "Bid Accepted", variant: "green" },
    bid_accepted: { label: "Bid Accepted", variant: "info" },
    awaiting_confirmation: { label: "Awaiting Confirmation", variant: "warning" },
    pickup_scheduled: { label: "Pickup Scheduled", variant: "info" },
    in_transit: { label: "In Transit", variant: "warning" },
    delivered: { label: "Delivered", variant: "green" },
    completed: { label: "Completed", variant: "green" },
    disputed: { label: "Disputed", variant: "danger" },
  };
  const cfg = map[status] || { label: status, variant: "neutral" };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}
