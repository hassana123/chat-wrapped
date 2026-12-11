import type { Metadata } from "next"
import { loadSealed } from "@/lib/links"
import Viewer from "../viewer"

// A short link: /w/lagos-crew-k3f9#key. The page gets the encrypted Wrapped from
// storage; the key in the #fragment never reaches this server, so only the browser can open it.
export const metadata: Metadata = { title: "A private Wrapped", robots: { index: false, follow: false }, referrer: "no-referrer" }
export const dynamic = "force-dynamic"
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const sealed = await loadSealed(slug)
  return <Viewer sealed={sealed ?? ""} missing={!sealed} />
}
