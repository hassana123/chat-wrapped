import type { Metadata } from "next"
import Rater from "./rater"

export const metadata: Metadata = {
  title: "Rate moments · Wrapped Studio",
  description: "Mark which moments you'd keep, to measure how well the generator picks.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}
export default function Page() { return <Rater /> }
