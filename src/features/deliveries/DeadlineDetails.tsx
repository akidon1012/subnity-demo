import { formatDay, isoDay } from "./dates";
import styles from "./Deliveries.module.scss";

interface Props {
  label?: string;
  deadline?: number;
  remaining?: number;
  deadlineTime?: string | null;
  expired?: boolean;
  deliveryDay?: number;
}

function remainingText(days: number) {
  if (days < 0) return `${-days}日超過`;
  if (days === 0) return "本日まで";
  return days <= 3 ? `期限間近・あと${days}日` : `あと${days}日`;
}

export default function DeadlineDetails({
  label = "変更期限",
  deadline,
  remaining,
  deadlineTime,
  expired,
  deliveryDay,
}: Props) {
  const urgency =
    remaining === undefined
      ? ""
      : remaining <= 0
        ? styles.overdue
        : remaining <= 3
          ? styles.dueSoon
          : "";
  return (
    <div className={`${styles.deadline} ${urgency}`}>
      <dt>{label}</dt>
      <dd>
        {deadline === undefined ? (
          "予定なし"
        ) : (
          <time
            dateTime={
              deadlineTime
                ? isoDay(deadline) + "T" + deadlineTime
                : isoDay(deadline)
            }
          >
            {formatDay(deadline)}
            {deadlineTime && " " + deadlineTime}
          </time>
        )}
        {remaining !== undefined && (
          <span className={styles.remaining}>
            {expired && remaining === 0 ? "期限超過" : remainingText(remaining)}
          </span>
        )}
        {deliveryDay !== undefined && (
          <span className={styles.deadlineTarget}>
            対象の配送予定日{" "}
            <time dateTime={isoDay(deliveryDay)}>{formatDay(deliveryDay)}</time>
          </span>
        )}
      </dd>
    </div>
  );
}
