import { MemoryRouter } from "react-router-dom";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LandingPage } from "./LandingPage";
import { formatCountdown, formatINR } from "@/lib/utils";

describe("LandingPage", () => {
  it("renders headline, CTAs, and clearly labelled demo metrics", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(
      screen.getByText(/Don't Let Your Harvest Become a Loss/i)
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Sell Your Stock/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Explore Marketplace/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Demo \/ Simulated Metrics/i)).toBeInTheDocument();
    expect(screen.getByText(/Sample \/ Demo Content/i)).toBeInTheDocument();
  });
});

describe("Formatting utilities", () => {
  it("formats INR values accurately", () => {
    expect(formatINR(18500)).toContain("18,500");
    expect(formatINR(null)).toBe("—");
  });

  it("identifies expired auction timestamps", () => {
    const past = new Date(Date.now() - 60000).toISOString();
    expect(formatCountdown(past).isExpired).toBe(true);
  });
});
