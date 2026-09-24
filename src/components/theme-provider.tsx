import { useEffect, useMemo, useState } from "react";
import { ThemeContext, type Theme } from "./use-theme";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("dark");

  useEffect(() => {
    const stored = window.localStorage.getItem("mailpulse-theme");
    const next: Theme = stored === "light" ? "light" : "dark";
    setThemeState(next);
    document.documentElement.classList.toggle("dark", next === "dark");
  }, []);

  const api = useMemo(
    () => ({
      theme,
      setTheme: (next: Theme) => {
        setThemeState(next);
        window.localStorage.setItem("mailpulse-theme", next);
        document.documentElement.classList.toggle("dark", next === "dark");
      },
      toggle: () => {
        const next: Theme = theme === "dark" ? "light" : "dark";
        setThemeState(next);
        window.localStorage.setItem("mailpulse-theme", next);
        document.documentElement.classList.toggle("dark", next === "dark");
      },
    }),
    [theme],
  );

  return <ThemeContext.Provider value={api}>{children}</ThemeContext.Provider>;
}
