import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  CORE_UI_GLOSSARY,
  getLanguageInfo,
  resolveLanguageCode,
  type IndianLanguage,
} from "@/lib/indianLanguages";

const STORAGE_KEY = "farmrescue_language";

interface LanguageContextValue {
  language: string;
  currentLanguage: IndianLanguage;
  setLanguage: (code: string) => void;
  t: (text: string) => string;
  isTranslating: boolean;
  translationError: string | null;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(
  undefined
);

function loadPhraseCache(lang: string): Record<string, string> {
  if (lang === "en") return {};
  try {
    const raw = localStorage.getItem(`farmrescue_tr_${lang}`);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function savePhraseCache(lang: string, cache: Record<string, string>) {
  if (lang === "en") return;
  try {
    const entries = Object.entries(cache);
    const bounded = entries.length > 800 ? Object.fromEntries(entries.slice(-600)) : cache;
    localStorage.setItem(`farmrescue_tr_${lang}`, JSON.stringify(bounded));
  } catch {
    // Ignore storage quota errors
  }
}

function shouldSkipText(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length < 2) return true;
  // Skip numbers, currency, symbols, and text that is already in a non-Latin Indian script
  if (!/[A-Za-z]/.test(trimmed)) return true;
  if (/^[\d₹$€£%,.+\-:/\s—•()]+$/.test(trimmed)) return true;
  if (trimmed === "FarmRescue AI" || trimmed === "FarmRescue" || trimmed === "AGMARKNET") {
    return true;
  }
  return false;
}

function isEligibleTextNode(node: Text): boolean {
  const parent = node.parentElement;
  if (!parent) return false;
  if (parent.closest("[data-no-translate='true']")) return false;
  const tag = parent.tagName;
  if (
    tag === "SCRIPT" ||
    tag === "STYLE" ||
    tag === "NOSCRIPT" ||
    tag === "CODE" ||
    tag === "PRE" ||
    tag === "TEXTAREA" ||
    tag === "INPUT" ||
    tag === "OPTION"
  ) {
    return false;
  }
  return true;
}

async function fetchSingleTranslation(
  text: string,
  targetLang: string
): Promise<string | null> {
  try {
    const url = new URL("https://translate.googleapis.com/translate_a/single");
    url.searchParams.set("client", "gtx");
    url.searchParams.set("sl", "en");
    url.searchParams.set("tl", targetLang);
    url.searchParams.set("dt", "t");
    url.searchParams.set("q", text);

    const resp = await fetch(url.toString());
    if (!resp.ok) return null;
    const data = (await resp.json()) as unknown[];
    const segments = Array.isArray(data?.[0]) ? (data[0] as unknown[][]) : [];
    const translated = segments
      .map((seg) => (typeof seg?.[0] === "string" ? seg[0] : ""))
      .join("")
      .trim();
    return translated || null;
  } catch {
    return null;
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return resolveLanguageCode(saved);
    } catch {
      return "en";
    }
  });
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);

  // Maps live DOM Text nodes -> original English text so React never sees DOM node insertions/removals
  const originalsRef = useRef<WeakMap<Text, string>>(new WeakMap());
  const appliedRef = useRef<WeakMap<Text, string>>(new WeakMap());
  const cacheRef = useRef<Record<string, Record<string, string>>>({});
  const inFlightRef = useRef<Set<string>>(new Set());

  const currentLanguage = useMemo(() => getLanguageInfo(language), [language]);

  const setLanguage = useCallback((code: string) => {
    const resolved = resolveLanguageCode(code);
    setLanguageState(resolved);
    setTranslationError(null);
    try {
      localStorage.setItem(STORAGE_KEY, resolved);
    } catch {
      // ignore
    }
  }, []);

  // Sync <html lang> and <html dir>
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = currentLanguage.dir;
  }, [language, currentLanguage.dir]);

  const getCached = useCallback(
    (lang: string, phrase: string): string | undefined => {
      const glossaryHit = CORE_UI_GLOSSARY[lang]?.[phrase];
      if (glossaryHit) return glossaryHit;
      if (!cacheRef.current[lang]) {
        cacheRef.current[lang] = loadPhraseCache(lang);
      }
      return cacheRef.current[lang][phrase];
    },
    []
  );

  const t = useCallback(
    (text: string): string => {
      if (language === "en") return text;
      const trimmed = text.trim();
      return getCached(language, trimmed) || text;
    },
    [language, getCached]
  );

  // React-safe in-place Text node translator + MutationObserver
  useEffect(() => {
    const root = document.getElementById("root") || document.body;
    if (!root) return;

    const restoreEnglish = () => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode() as Text | null;
      while (node) {
        if (appliedRef.current.has(node)) {
          const orig = originalsRef.current.get(node);
          if (orig !== undefined && node.nodeValue !== orig) {
            node.nodeValue = orig;
          }
          appliedRef.current.delete(node);
          originalsRef.current.delete(node);
        }
        node = walker.nextNode() as Text | null;
      }
    };

    if (language === "en") {
      restoreEnglish();
      setIsTranslating(false);
      return;
    }

    let cancelled = false;
    let timer: number | null = null;

    const translateTree = async () => {
      if (cancelled) return;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const pendingNodes: { node: Text; orig: string; trimmed: string }[] = [];
      const missingPhrases = new Set<string>();

      let curr = walker.nextNode() as Text | null;
      while (curr) {
        if (isEligibleTextNode(curr)) {
          const currentVal = curr.nodeValue || "";
          const prevApplied = appliedRef.current.get(curr);
          const candidateOrig =
            prevApplied !== undefined && currentVal === prevApplied
              ? originalsRef.current.get(curr) ?? currentVal
              : currentVal;

          const trimmed = candidateOrig.trim();
          if (!shouldSkipText(trimmed)) {
            originalsRef.current.set(curr, candidateOrig);
            const hit = getCached(language, trimmed);
            if (hit) {
              const leading = candidateOrig.match(/^\s*/)?.[0] || "";
              const trailing = candidateOrig.match(/\s*$/)?.[0] || "";
              const nextVal = `${leading}${hit}${trailing}`;
              if (curr.nodeValue !== nextVal) {
                curr.nodeValue = nextVal;
              }
              appliedRef.current.set(curr, nextVal);
            } else if (currentLanguage.liveTranslateSupported) {
              pendingNodes.push({ node: curr, orig: candidateOrig, trimmed });
              if (!inFlightRef.current.has(`${language}:${trimmed}`)) {
                missingPhrases.add(trimmed);
              }
            }
          }
        }
        curr = walker.nextNode() as Text | null;
      }

      if (missingPhrases.size === 0 || !currentLanguage.liveTranslateSupported) {
        return;
      }

      const toFetch = Array.from(missingPhrases).slice(0, 40);
      toFetch.forEach((p) => inFlightRef.current.add(`${language}:${p}`));
      setIsTranslating(true);

      let anyFailed = false;
      try {
        // Bounded concurrency (5 at a time)
        const chunkSize = 5;
        for (let i = 0; i < toFetch.length; i += chunkSize) {
          if (cancelled) break;
          const batch = toFetch.slice(i, i + chunkSize);
          const results = await Promise.all(
            batch.map(async (phrase) => ({
              phrase,
              translated: await fetchSingleTranslation(phrase, language),
            }))
          );
          if (!cacheRef.current[language]) {
            cacheRef.current[language] = loadPhraseCache(language);
          }
          for (const { phrase, translated } of results) {
            if (translated) {
              cacheRef.current[language][phrase] = translated;
            } else {
              anyFailed = true;
            }
          }
        }
        if (cacheRef.current[language]) {
          savePhraseCache(language, cacheRef.current[language]);
        }

        if (!cancelled) {
          for (const item of pendingNodes) {
            const hit = getCached(language, item.trimmed);
            if (hit) {
              const leading = item.orig.match(/^\s*/)?.[0] || "";
              const trailing = item.orig.match(/\s*$/)?.[0] || "";
              const nextVal = `${leading}${hit}${trailing}`;
              if (item.node.isConnected && item.node.nodeValue !== nextVal) {
                item.node.nodeValue = nextVal;
                appliedRef.current.set(item.node, nextVal);
              }
            }
          }
          if (anyFailed) {
            setTranslationError(
              "Some phrases could not be live-translated right now; core labels remain translated."
            );
          }
        }
      } finally {
        toFetch.forEach((p) => inFlightRef.current.delete(`${language}:${p}`));
        if (!cancelled) setIsTranslating(false);
      }
    };

    const scheduleScan = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void translateTree();
      }, 120);
    };

    void translateTree();

    const observer = new MutationObserver(() => {
      scheduleScan();
    });
    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      cancelled = true;
      observer.disconnect();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [language, currentLanguage.liveTranslateSupported, getCached]);

  const value = useMemo(
    () => ({
      language,
      currentLanguage,
      setLanguage,
      t,
      isTranslating,
      translationError,
    }),
    [language, currentLanguage, setLanguage, t, isTranslating, translationError]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      language: "en",
      currentLanguage: getLanguageInfo("en"),
      setLanguage: () => {},
      t: (text: string) => text,
      isTranslating: false,
      translationError: null,
    };
  }
  return ctx;
}
