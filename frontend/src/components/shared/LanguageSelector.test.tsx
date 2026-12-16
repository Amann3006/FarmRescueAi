import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider, useLanguage } from "@/context/LanguageContext";
import { INDIAN_LANGUAGES } from "@/lib/indianLanguages";
import { LanguageSelector } from "./LanguageSelector";

vi.mock("@/services/api", () => ({
  api: { patch: vi.fn().mockResolvedValue({}) },
  getStoredTokens: () => null,
}));

function SampleTranslatedView() {
  const { t, language } = useLanguage();
  return (
    <div>
      <LanguageSelector />
      <p data-testid="greeting">{t("Sell Harvest")}</p>
      <span data-testid="lang-code">{language}</span>
    </div>
  );
}

describe("All-India Language Translation", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = "en";
    document.documentElement.dir = "ltr";
    vi.restoreAllMocks();
  });

  it("lists English plus all 22 Eighth Schedule Indian languages and searches cleanly", () => {
    expect(INDIAN_LANGUAGES.length).toBe(23);

    render(
      <LanguageProvider>
        <SampleTranslatedView />
      </LanguageProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Change language/i }));
    expect(screen.getAllByText(/Marathi/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/தமிழ்/i)).toBeInTheDocument();
    expect(screen.getByText(/Santali/i)).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/Search Indian language/i);
    fireEvent.change(searchInput, { target: { value: "Telugu" } });
    expect(screen.getByText(/తెలుగు/i)).toBeInTheDocument();
  });

  it("switches to Hindi and Urdu (RTL) and restores English cleanly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [[["नमस्ते", "Hello"]]],
      })
    );

    render(
      <LanguageProvider>
        <SampleTranslatedView />
      </LanguageProvider>
    );

    // Switch to Hindi
    fireEvent.click(screen.getByRole("button", { name: /Change language/i }));
    fireEvent.click(screen.getByText(/हिन्दी/i));

    await waitFor(() => {
      expect(screen.getByTestId("lang-code")).toHaveTextContent("hi");
    });
    expect(document.documentElement.lang).toBe("hi");
    expect(document.documentElement.dir).toBe("ltr");
    expect(screen.getByTestId("greeting")).toHaveTextContent("फसल बेचें");

    // Switch to Urdu (RTL)
    fireEvent.click(screen.getByRole("button", { name: /Change language/i }));
    fireEvent.click(screen.getByText(/اردو/i));
    expect(document.documentElement.lang).toBe("ur");
    expect(document.documentElement.dir).toBe("rtl");
    expect(screen.getByTestId("greeting")).toHaveTextContent("فصل بیچیں");

    // Switch back to English
    fireEvent.click(screen.getByRole("button", { name: /Change language/i }));
    fireEvent.click(screen.getByText(/^English$/i));
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
    expect(screen.getByTestId("greeting")).toHaveTextContent("Sell Harvest");
  });
});
