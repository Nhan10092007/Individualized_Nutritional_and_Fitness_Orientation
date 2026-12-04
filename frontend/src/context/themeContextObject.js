import { createContext } from "react";

export const ThemeContext = createContext({
  darkness: 0,
  isDark: false,
  setDarkness: () => {},
  uiMode: "classic",
  isMap3D: false,
  setUiMode: () => {},
  mapOverviewOpen: false,
  setMapOverviewOpen: () => {},
  openMapOverview: () => {},
});
