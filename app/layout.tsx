import type { Metadata, Viewport } from "next"
import { Bricolage_Grotesque, Fraunces } from "next/font/google"
import "./globals.css"

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--nf-display", display: "swap" })
const serif = Fraunces({ subsets: ["latin"], variable: "--nf-serif", style: ["normal", "italic"], display: "swap" })

export const metadata: Metadata = {
  title: "Wrapped Studio",
  description: "Turn any chat into a Wrapped: WhatsApp, Instagram, Messenger, Telegram, Discord, Snapchat, LINE or SMS. Your stats, slang, best moments and awards, made from your own messages. Nothing is stored.",
  applicationName: "Wrapped Studio",
  keywords: ["chat wrapped", "WhatsApp wrapped", "Instagram DM wrapped", "Telegram wrapped", "Discord wrapped", "Snapchat wrapped", "texting stats", "relationship wrapped", "friendship wrapped"],
  robots: { index: false, follow: false },
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#21152F" }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${display.variable} ${serif.variable}`}><body>{children}</body></html>
}
