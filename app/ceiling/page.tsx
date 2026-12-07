import type { Metadata } from "next"
import { CeilingDisplay } from "../../components/display-shell"

export const metadata: Metadata = { title: "Ceiling projection" }

export default function Page() {
  return <CeilingDisplay />
}
