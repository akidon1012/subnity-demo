import { useId, type ReactNode } from "react";
import type { PlanOption } from "./plans";
import styles from "./PlanInput.module.scss";

export default function PlanInput({
  options,
  value,
  onChange,
  legend,
  className,
  details,
}: {
  options: readonly PlanOption[];
  value: string;
  onChange: (planId: string) => void;
  legend: string;
  className?: string;
  details?: (id: string) => ReactNode;
}) {
  const name = useId();

  return (
    <fieldset className={`${styles.group} ${className ?? ""}`}>
      <legend>
        {legend} <span className={styles.required}>必須</span>
      </legend>
      {options.map((option) => {
        return (
          <div className={styles.option} key={option.id}>
            <label className={styles.choice}>
              <input
                type="radio"
                name={name}
                checked={value === option.id}
                required
                onChange={() => onChange(option.id)}
              />
              <span>{option.name}</span>
              {details && (
                <span className={styles.details}>{details(option.id)}</span>
              )}
            </label>
          </div>
        );
      })}
    </fieldset>
  );
}
