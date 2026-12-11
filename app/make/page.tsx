import type { Metadata } from "next"
import Studio from "./studio"

export const metadata: Metadata = {
  title: "Make your Wrapped · Wrapped Studio",
  description: "Add a chat export and get your Wrapped: stats, topics, best moments and awards, made on your device.",
  robots: { index: false, follow: true },
  referrer: "no-referrer",
}
export default function Page() { return <Studio /> }
