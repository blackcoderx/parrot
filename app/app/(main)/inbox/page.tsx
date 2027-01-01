import { InboxPage } from "@/components/notes/InboxPage";
import { listInbox } from "@/lib/notes";

// The list comes straight from SQLite, so render per request.
export const dynamic = "force-dynamic";

/** Everything waiting to be turned into a note or dismissed. */
export default function Page() {
  return <InboxPage initialItems={listInbox()} />;
}
