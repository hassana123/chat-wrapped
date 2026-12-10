import type { Metadata } from "next"
import Studio from "./make/studio"

export const metadata: Metadata = { title: "Wrapped Studio · turn your chat into a Wrapped", referrer: "no-referrer" }
export default function Page() { return <Studio /> }
