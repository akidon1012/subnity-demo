import { useState } from "react";
import { calendarDay, dayToDate, isoDay } from "./dates";
import styles from "./Deliveries.module.scss";

const weekdays = ["日", "月", "火", "水", "木", "金", "土"];

interface Props {
  initialDay: number;
  selected?: number;
  isAllowed?: (day: number) => boolean;
  onSelect: (day: number) => void;
}

export default function MonthCalendar({
  initialDay,
  selected,
  isAllowed,
  onSelect,
}: Props) {
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const date = dayToDate(initialDay);
    return calendarDay(date.getUTCFullYear(), date.getUTCMonth(), 1);
  });

  const date = dayToDate(visibleMonth);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const firstColumn = date.getUTCDay();
  const days = calendarDay(year, month + 1, 1) - visibleMonth;

  return (
    <>
      <div className={styles.monthBar}>
        <button
          type="button"
          aria-label="前の月"
          onClick={() => setVisibleMonth(calendarDay(year, month - 1, 1))}
        >
          ‹
        </button>
        <strong aria-live="polite">
          {year}年{month + 1}月
        </strong>
        <button
          type="button"
          aria-label="次の月"
          onClick={() => setVisibleMonth(calendarDay(year, month + 1, 1))}
        >
          ›
        </button>
      </div>
      <div className={styles.calendar} role="group" aria-label="配送日の候補">
        {weekdays.map((weekday) => (
          <span key={weekday} aria-hidden="true">
            {weekday}
          </span>
        ))}
        {Array.from({ length: days }, (_, index) => {
          const day = visibleMonth + index;
          return (
            <button
              key={day}
              type="button"
              aria-label={isoDay(day)}
              disabled={isAllowed && !isAllowed(day)}
              aria-pressed={selected === day}
              style={
                index === 0 ? { gridColumnStart: firstColumn + 1 } : undefined
              }
              onClick={() => onSelect(day)}
            >
              {index + 1}
            </button>
          );
        })}
      </div>
    </>
  );
}
