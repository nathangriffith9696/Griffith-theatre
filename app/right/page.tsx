import type { Metadata } from "next"
import { PhysicalDisplay } from "../../components/display-shell"

export const metadata: Metadata = { title: "Right display" }

export default function Page() {
  return <PhysicalDisplay display="right" />
}
