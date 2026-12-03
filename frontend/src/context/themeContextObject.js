import { createContext } from "react";

export const ThemeContext = createContext({
  darkness: 0,
  isDark: false,
  setDarkness: () => {},
});
