import type { Metadata } from "next"
import Viewer from "./viewer"

// The Wrapped lives entirely in the link's #fragment, which never reaches this server.
export const metadata: Metadata = { title: "A private Wrapped", robots: { index: false, follow: false }, referrer: "no-referrer" }
export default function Page() { return <Viewer /> }
