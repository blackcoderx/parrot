import Markdown from "@/components/reader/Markdown";
import { Button } from "@/components/ui/Button";
import { ArrowIcon, PencilIcon } from "@/components/ui/icons";
import styles from "./Notes.module.css";

/** Another note, as a row to click. `current` marks one that's already on screen. */
export function NoteRow({
  id,
  title,
  why,
  depth = 0,
  current = false,
  onOpen,
  onEdit,
}: {
  id: string;
  title: string;
  /** Why it's linked. */
  why?: string;
  depth?: number;
  current?: boolean;
  onOpen: () => void;
  /** Change the link. */
  onEdit?: () => void;
}) {
  return (
    <li
      className={styles.link}
      data-open={current || undefined}
      style={depth ? { marginLeft: Math.min(depth, 5) * 14 } : undefined}
    >
      <button
        className={styles.linkMain}
        onClick={onOpen}
        aria-current={current || undefined}
        data-note-link={current ? undefined : id}
      >
        <span className={styles.linkText}>
          <span className={styles.linkTitle}>
            <Markdown inline>{title}</Markdown>
          </span>
          {why && <span className={styles.linkWhy}>{why}</span>}
        </span>
        {!current && <ArrowIcon size={14} />}
      </button>
      {onEdit && (
        <Button
          variant="ghost"
          size="sm"
          icon
          className={styles.linkEdit}
          onClick={onEdit}
          aria-label={`Edit link to ${title}`}
          title="Edit link"
        >
          <PencilIcon size={14} />
        </Button>
      )}
    </li>
  );
}
