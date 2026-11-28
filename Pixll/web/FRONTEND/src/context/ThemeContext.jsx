import { createContext, useContext, useEffect, useState } from "react";

const ThemeContext = createContext(null);

const ZOOM = { normal: 1, large: 1.1, xlarge: 1.2 };
const systemTheme = () =>
  window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";

export const ThemeProvider = ({ children }) => {
  // "system" follows the phone; "light"/"dark" are explicit choices.
  const [preference, setPreference] = useState(
    () => localStorage.getItem("medicine-theme") || "system"
  );
  const [textSize, setTextSize] = useState(
    () => localStorage.getItem("medione-text-size") || "normal"
  );
  const [system, setSystem] = useState(systemTheme);

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: light)");
    const onChange = () => setSystem(systemTheme());
    media?.addEventListener?.("change", onChange);
    return () => media?.removeEventListener?.("change", onChange);
  }, []);

  const theme = preference === "system" ? system : preference;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("medicine-theme", preference);
  }, [theme, preference]);

  useEffect(() => {
    // zoom scales everything, including the px sizes in the older styles.
    document.documentElement.style.zoom = ZOOM[textSize] ?? 1;
    localStorage.setItem("medione-text-size", textSize);
  }, [textSize]);

  const toggleTheme = () => setPreference(theme === "dark" ? "light" : "dark");

  return (
    <ThemeContext.Provider
      value={{ theme, preference, setPreference, toggleTheme, textSize, setTextSize }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
