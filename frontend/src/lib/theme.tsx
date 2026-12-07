import React, { createContext, useContext, useEffect, useState } from "react";

export type FontScaleOption = "standard" | "large" | "xl";
export type FontStyleOption = "fintech" | "editorial" | "system";

const FONT_SCALE_PX: Record<FontScaleOption, string> = {
  standard: "20px",
  large: "22px",
  xl: "24px",
};

interface WorkspacePreferences {
  compactTables: boolean;
  emailDigestAlerts: boolean;
  criticalPushToast: boolean;
  defaultDateWindow: "24h" | "7d" | "30d" | "all";
  fontScale: FontScaleOption;
  fontStyle: FontStyleOption;
}

interface ThemeContextValue {
  preferences: WorkspacePreferences;
  updatePreferences: (patch: Partial<WorkspacePreferences>) => void;
}

const DEFAULT_PREFS: WorkspacePreferences = {
  compactTables: false,
  emailDigestAlerts: true,
  criticalPushToast: true,
  defaultDateWindow: "30d",
  fontScale: "large",
  fontStyle: "fintech",
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [preferences, setPreferences] = useState<WorkspacePreferences>(() => {
    try {
      const saved = localStorage.getItem("sf_workspace_prefs");
      return saved ? { ...DEFAULT_PREFS, ...JSON.parse(saved) } : DEFAULT_PREFS;
    } catch {
      return DEFAULT_PREFS;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--sf-root-font-size", FONT_SCALE_PX[preferences.fontScale] || "22px");
    root.dataset.fontStyle = preferences.fontStyle || "fintech";
  }, [preferences.fontScale, preferences.fontStyle]);

  const updatePreferences = (patch: Partial<WorkspacePreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem("sf_workspace_prefs", JSON.stringify(next));
      return next;
    });
  };

  return (
    <ThemeContext.Provider value={{ preferences, updatePreferences }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
