import type { Metadata } from "next"
import Viewer from "./viewer"

// Older fragment-only links cannot enforce an expiration.
export const metadata: Metadata = { title: "A private Wrapped", robots: { index: false, follow: false }, referrer: "no-referrer" }
export default function Page() { return <Viewer link={null} /> }
