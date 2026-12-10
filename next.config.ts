import type { NextConfig } from "next"

const config: NextConfig = {
  devIndicators: false,
  // The private archive and memory records are read at request time, never bundled.
  outputFileTracingExcludes: { "/*": ["./data/**/*", "./.qa/**/*"] },
  images: { unoptimized: true },
}
export default config
