import type { Metadata } from "next"
import { DisplayPreview } from "../../components/display-shell"

export const metadata: Metadata = { title: "Display preview" }

export default function Page() {
  return <DisplayPreview />
}
