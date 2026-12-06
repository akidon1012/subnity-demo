import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import styles from "./Deliveries.module.scss";

export default function ContractFilter({
  names,
  selected,
  onSelect,
}: {
  names: ReadonlyMap<string, string>;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const all = "すべての契約";
  const selectedName = names.get(selected) ?? all;

  function closeAndFocus() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    if (!open || !root.current || !menu.current) return;
    const bar = root.current;
    const popup = menu.current;
    function positionMenu() {
      const bottom = bar.getBoundingClientRect().bottom;
      popup.style.setProperty("--filter-bottom", `${bottom}px`);
    }
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !bar.contains(event.target)) {
        setOpen(false);
      }
    }
    positionMenu();
    const current = popup.querySelector<HTMLButtonElement>(
      '[aria-checked="true"]',
    );
    current?.focus({ preventScroll: true });
    if (current)
      popup.scrollTop = Math.max(
        0,
        current.offsetTop - popup.clientHeight + current.offsetHeight,
      );
    window.addEventListener("scroll", positionMenu, { passive: true });
    window.addEventListener("resize", positionMenu);
    document.addEventListener("pointerdown", dismissOutside);
    return () => {
      window.removeEventListener("scroll", positionMenu);
      window.removeEventListener("resize", positionMenu);
      document.removeEventListener("pointerdown", dismissOutside);
    };
  }, [open]);

  function navigateOptions(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      closeAndFocus();
      return;
    }
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (!open) {
      setOpen(true);
      return;
    }
    const options = Array.from(
      menu.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitemradio"]',
      ) ?? [],
    );
    const index = options.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? options.length - 1
          : (index + (event.key === "ArrowUp" ? -1 : 1) + options.length) %
            options.length;
    options[next]?.focus();
  }

  return (
    <div
      className={styles.deliveryFilterBar}
      ref={root}
      onKeyDown={navigateOptions}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={styles.filterToggle}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={id}
        aria-label={`契約で絞り込む。選択中：${selectedName}`}
        onClick={() => setOpen((current) => !current)}
      >
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        >
          <path d="M3 5h18l-7 8v5l-4 2v-7z" />
        </svg>
        <span className={styles.filterTitle}>{selectedName}</span>
        <span className={styles.filterChevron} aria-hidden="true" />
      </button>
      <div
        id={id}
        ref={menu}
        role="menu"
        aria-label="契約で絞り込む"
        className={styles.filterMenu}
        hidden={!open}
      >
        {[["", all], ...names].map(([contractId, label]) => (
          <button
            key={contractId}
            type="button"
            role="menuitemradio"
            aria-checked={contractId === selected}
            tabIndex={-1}
            onClick={() => {
              closeAndFocus();
              onSelect(contractId);
            }}
          >
            {label}
            {contractId === selected && <span aria-hidden="true">✓</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
