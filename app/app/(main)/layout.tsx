import { Shell } from "@/components/shell/Shell";
import { sidebarData } from "@/lib/db";

// The sidebar's subjects and counts come straight from SQLite, so render per request.
export const dynamic = "force-dynamic";

/** Every screen but the PDF reader and the extension's panel: the sidebar, and the page beside it. */
export default function MainLayout({ children }: { children: React.ReactNode }) {
  return <Shell initial={sidebarData()}>{children}</Shell>;
}
