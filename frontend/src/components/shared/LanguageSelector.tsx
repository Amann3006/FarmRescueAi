import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Globe, Loader2, Search } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { INDIAN_LANGUAGES } from "@/lib/indianLanguages";
import { api, getStoredTokens } from "@/services/api";

export function LanguageSelector({ compact = false }: { compact?: boolean }) {
  const { language, currentLanguage, setLanguage, isTranslating } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return INDIAN_LANGUAGES;
    return INDIAN_LANGUAGES.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.region.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [query]);

  const handleSelect = (code: string, name: string) => {
    setLanguage(code);
    setOpen(false);
    setQuery("");
    if (getStoredTokens()?.access) {
      void api
        .patch("/auth/profile/", {
          farmer_profile: { preferred_language: name },
        })
        .catch(() => {
          // Non-blocking preference sync (ignored for non-farmer accounts or offline)
        });
    }
  };

  return (
    <div ref={containerRef} className="relative" data-no-translate="true">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Change language (current: ${currentLanguage.name})`}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCE5DE] bg-white px-2.5 py-1.5 text-xs font-semibold text-brand-text transition hover:bg-brand-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-forest"
      >
        {isTranslating ? (
          <Loader2 className="h-4 w-4 animate-spin text-brand-green" />
        ) : (
          <Globe className="h-4 w-4 text-brand-forest" />
        )}
        <span className={compact ? "hidden sm:inline" : "inline"}>
          {currentLanguage.nativeName}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Choose Indian language"
          className="absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-2xl border border-[#DCE5DE] bg-white shadow-xl sm:w-80"
        >
          <div className="border-b border-[#EEF2EF] bg-brand-cream/70 p-2.5">
            <p className="mb-2 text-xs font-semibold text-brand-forest">
              Choose Language (All 22 Indian Languages + English)
            </p>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-brand-muted" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Hindi, Marathi, Tamil..."
                aria-label="Search Indian language"
                className="w-full rounded-lg border border-[#CBD6CE] bg-white py-1.5 pl-8 pr-3 text-xs text-brand-text placeholder:text-brand-muted/70 focus:border-brand-forest focus:outline-none"
              />
            </div>
          </div>

          <ul
            role="listbox"
            aria-label="Available Indian languages"
            className="max-h-72 divide-y divide-[#F2F5F2] overflow-y-auto p-1"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-brand-muted">
                No matching language found.
              </li>
            ) : (
              filtered.map((lang) => {
                const selected = lang.code === language;
                return (
                  <li key={lang.code} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      onClick={() => handleSelect(lang.code, lang.name)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
                        selected
                          ? "bg-emerald-50 font-semibold text-brand-forest"
                          : "text-brand-text hover:bg-brand-cream"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold">
                            {lang.nativeName}
                          </span>
                          <span className="text-brand-muted">
                            ({lang.name})
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-brand-muted">
                          {lang.region}
                          {!lang.liveTranslateSupported ? " • Core UI" : ""}
                        </p>
                      </div>
                      {selected && (
                        <Check className="h-4 w-4 shrink-0 text-brand-green" />
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
