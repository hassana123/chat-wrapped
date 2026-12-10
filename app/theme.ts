"use client"
import { createContext, useContext, useEffect } from "react"

/** Lets the active slide tell the top bar which palette it is using. */
export const ThemeContext = createContext<(theme: string) => void>(() => {})
export function useReportTheme(theme: string) {
  const report = useContext(ThemeContext)
  useEffect(() => report(theme), [report, theme])
}
