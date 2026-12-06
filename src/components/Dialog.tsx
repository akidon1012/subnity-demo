import {
  useId,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import Button from "./Button";
import styles from "./Dialog.module.scss";

interface Props {
  title: string;
  variant?: "default" | "warning";
  onClose: () => void;
  closeOnBackdrop?: boolean;
  trigger?: HTMLElement;
  restoreFocusRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
  actions?: ReactNode;
  cancelLabel?: string;
}

export default function Dialog({
  title,
  variant = "default",
  onClose,
  closeOnBackdrop = true,
  trigger,
  restoreFocusRef,
  children,
  actions,
  cancelLabel = "キャンセル",
}: Props) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const startedOnBackdrop = useRef(false);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    const focusTarget = trigger ?? restoreFocusRef?.current;
    element.showModal();
    return () => {
      element.close();
      root.style.overflow = overflow;
      if (focusTarget?.isConnected) focusTarget.focus();
    };
  }, [trigger, restoreFocusRef]);

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        startedOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (
          closeOnBackdrop &&
          startedOnBackdrop.current &&
          event.target === event.currentTarget
        ) {
          onClose();
        }
      }}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const focusable = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            "button, a[href], input, select, textarea, [tabindex]",
          ),
        ).filter(
          (item) =>
            item.tabIndex >= 0 &&
            !item.matches(":disabled") &&
            item.getClientRects().length > 0 &&
            getComputedStyle(item).visibility === "visible",
        );
        const first = focusable.at(0);
        const last = focusable.at(-1);
        const boundary = event.shiftKey ? first : last;
        if (document.activeElement === boundary) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        }
      }}
    >
      <div className={styles.surface}>
        <header className={styles.header}>
          <h2
            id={titleId}
            className={variant === "warning" ? styles.warningTitle : undefined}
          >
            {variant === "warning" && (
              <svg
                aria-hidden="true"
                focusable="false"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M10.3 4.6a2 2 0 0 1 3.4 0l8 13.8a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3z" />
                <path d="M12 9v4m0 4h.01" />
              </svg>
            )}
            <span>{title}</span>
          </h2>
          <button type="button" aria-label="閉じる" onClick={onClose}>
            <span aria-hidden="true">×</span>
          </button>
        </header>
        <div className={styles.body}>{children}</div>
        <footer className={styles.actions}>
          <Button onClick={onClose}>{cancelLabel}</Button>
          {actions}
        </footer>
      </div>
    </dialog>
  );
}
