import type { Metadata } from "next"
import Studio from "./make/studio"

const title = "Wrapped Studio · turn any chat into a Wrapped"
const description = "Turn any chat into a Wrapped: WhatsApp, Instagram, Messenger, Telegram, Discord, Snapchat, LINE or SMS. Your stats, slang, best moments and awards, made from your own messages. Nothing is stored."
// The public home page: unlike /ours and shared Wrappeds (/w), it can be found by search engines.
export const metadata: Metadata = {
  title, description,
  robots: { index: true, follow: true },
  referrer: "no-referrer",
  openGraph: { title, description, type: "website", siteName: "Wrapped Studio" },
  twitter: { card: "summary", title, description },
}
export default function Page() { return <Studio /> }
