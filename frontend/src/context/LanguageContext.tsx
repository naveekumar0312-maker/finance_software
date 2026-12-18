import { createContext, useContext, useState, type ReactNode } from "react";

export type Lang = "en" | "ta";

interface LanguageContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  isTa: boolean;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: "en",
  setLang: () => {},
  isTa: false,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(
    () => (localStorage.getItem("fb100_lang") as Lang) || "en"
  );

  const setLang = (next: Lang) => {
    setLangState(next);
    localStorage.setItem("fb100_lang", next);
  };

  return (
    <LanguageContext.Provider value={{ lang, setLang, isTa: lang === "ta" }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
