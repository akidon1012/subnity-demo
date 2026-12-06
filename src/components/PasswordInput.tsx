import { useState, type ComponentPropsWithoutRef } from "react";
import styles from "./PasswordInput.module.scss";

type Props = Omit<ComponentPropsWithoutRef<"input">, "type"> & {
  id: string;
  label: string;
};

export default function PasswordInput({
  id,
  label,
  className,
  ...input
}: Props) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={styles.field}>
      <input
        {...input}
        id={id}
        className={className ? `${styles.input} ${className}` : styles.input}
        type={visible ? "text" : "password"}
      />
      <button
        className={styles.toggle}
        type="button"
        aria-controls={id}
        aria-label={`${label}を${visible ? "非表示" : "表示"}`}
        onClick={() => setVisible((current) => !current)}
      >
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {visible ? (
            <>
              <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.4 5.3A11.3 11.3 0 0 1 12 5c5.5 0 9 7 9 7a16 16 0 0 1-2.2 3M6.3 6.3A16.8 16.8 0 0 0 3 12s3.5 7 9 7c1.6 0 3.1-.6 4.4-1.4" />
            </>
          ) : (
            <>
              <path d="M3 12s3.5-7 9-7 9 7 9 7-3.5 7-9 7-9-7-9-7Z" />
              <circle cx="12" cy="12" r="2.5" />
            </>
          )}
        </svg>
      </button>
    </div>
  );
}
