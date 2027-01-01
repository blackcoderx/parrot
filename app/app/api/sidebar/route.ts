import { sidebarData } from "@/lib/db";

// GET /api/sidebar — the subjects, deadlines and counts around every screen (SidebarData).
export async function GET() {
  return Response.json(sidebarData());
}
