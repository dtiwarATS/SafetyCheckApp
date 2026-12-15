import React, {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
} from "react";
import {
  Theme,
  teamsDarkTheme,
  teamsHighContrastTheme,
  teamsLightTheme,
} from "@fluentui/react-components";

const TeamsFluentThemeContext = createContext<Theme>(teamsLightTheme);

export function themeFromTeams(themeName?: string | null): Theme {
  if (themeName === "dark") {
    return teamsDarkTheme;
  }
  if (themeName === "contrast") {
    return teamsHighContrastTheme;
  }
  return teamsLightTheme;
  //return teamsDarkTheme;
}

function publishTeamsTheme(theme: Theme, themeName?: string | null) {
  const root = document.documentElement;
  const themeRecord = theme as unknown as Record<string, unknown>;
  Object.keys(themeRecord).forEach((key) => {
    const value = themeRecord[key];
    if (typeof value === "string") {
      root.style.setProperty(`--${key}`, value);
    }
  });

  const isContrast =
    themeName === "contrast" || theme === teamsHighContrastTheme;
  const isDark =
    !isContrast && (themeName === "dark" || theme === teamsDarkTheme);
  document.body.classList.toggle("theme-dark", isDark);
  document.body.classList.toggle("theme-contrast", isContrast);
}

export function TeamsFluentThemeProvider({
  themeName,
  children,
}: {
  themeName?: string | null;
  children: React.ReactNode;
}) {
  const userTheme = useMemo(() => themeFromTeams(themeName), [themeName]);

  useLayoutEffect(() => {
    publishTeamsTheme(userTheme, themeName);
  }, [userTheme, themeName]);

  return (
    <TeamsFluentThemeContext.Provider value={userTheme}>
      {children}
    </TeamsFluentThemeContext.Provider>
  );
}

export function useTeamsFluentTheme(): Theme {
  return useContext(TeamsFluentThemeContext);
}
