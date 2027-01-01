"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Dialog } from "@base-ui/react/dialog";
import { Button, buttonClass } from "./Button";
import { CloseIcon } from "./icons";
import styles from "./Modal.module.css";

/**
 * A centred window over a dimmed page, with a title bar and a close button. Its content is
 * unmounted while closed, so forms inside start fresh every time.
 */
export function Modal({
  open,
  onOpenChange,
  title,
  actions,
  className,
  initialFocus,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  /** Extra controls in the title bar, before the close button. */
  actions?: React.ReactNode;
  className?: string;
  initialFocus?: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className={styles.backdrop} />
        <Dialog.Popup className={`${styles.popup} ${className ?? ""}`} initialFocus={initialFocus}>
          <div className={styles.header}>
            <Dialog.Title className={styles.title}>{title}</Dialog.Title>
            {actions}
            <Dialog.Close
              className={buttonClass({ variant: "ghost", size: "sm", icon: true })}
              aria-label="Close"
            >
              <CloseIcon />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** "Remove this?": a small dialog that must be answered. `children` says what will happen. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  confirmLabel = "Remove",
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  confirmLabel?: string;
  onConfirm: () => void;
  children: React.ReactNode;
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className={`${styles.backdrop} ${styles.above}`} />
        <AlertDialog.Popup className={`${styles.popup} ${styles.confirm} ${styles.above}`}>
          <AlertDialog.Title className={styles.title}>{title}</AlertDialog.Title>
          <AlertDialog.Description className={styles.description}>{children}</AlertDialog.Description>
          <div className={styles.actions}>
            <AlertDialog.Close render={<Button size="sm" />}>Cancel</AlertDialog.Close>
            <AlertDialog.Close render={<Button size="sm" variant="danger" />} onClick={onConfirm}>
              {confirmLabel}
            </AlertDialog.Close>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
