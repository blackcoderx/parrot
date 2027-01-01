import { exportNotes } from "@/lib/exportNotes";

// GET /api/notes/export — every linked note and quick thought as Markdown files, in a zip.
export async function GET() {
  const { name, zip } = exportNotes();
  return new Response(zip, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
