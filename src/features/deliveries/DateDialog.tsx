import { useLayoutEffect, useRef, useState } from "react";
import Dialog from "../../components/Dialog";
import Button from "../../components/Button";
import { formatDay } from "./dates";
import MonthCalendar from "./MonthCalendar";
import type { Delivery } from "./model";
import styles from "./Deliveries.module.scss";

interface Props {
  saving: boolean;
  serviceName: string;
  initialDay: number;
  allowedRange?: { first: number; last: number };
  trigger: HTMLButtonElement;
  onCancel: () => void;
  getWarnings?: (day: number) => Delivery[];
  onConfirm: (day: number, timestamp: number, approved?: Delivery[]) => void;
}

export default function DateDialog({
  saving,
  serviceName,
  initialDay,
  allowedRange,
  trigger,
  onCancel,
  getWarnings,
  onConfirm,
}: Props) {
  const [selected, setSelected] = useState(initialDay);
  const [warnings, setWarnings] = useState<Delivery[]>();
  const warningText = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    if (warnings) warningText.current?.focus();
  }, [warnings]);
  function isAllowed(day: number) {
    return (
      !allowedRange || (day >= allowedRange.first && day <= allowedRange.last)
    );
  }
  return (
    <Dialog
      title={warnings ? "変更期限の超過を確認" : "配送日を変更"}
      trigger={trigger}
      onClose={onCancel}
      actions={
        <Button
          variant="primary"
          disabled={saving || !isAllowed(selected)}
          onClick={(event) => {
            if (!isAllowed(selected)) return;
            if (warnings) {
              onConfirm(selected, event.timeStamp, warnings);
              return;
            }
            const affected = getWarnings?.(selected);
            if (affected?.length) setWarnings(affected);
            else onConfirm(selected, event.timeStamp);
          }}
        >
          {warnings ? "了承して登録" : "配送日を確定"}
        </Button>
      }
    >
      {warnings ? (
        <>
          <p ref={warningText} tabIndex={-1}>
            配送日の変更により、以下の配送回の変更期限を過ぎます。サービス側で変更済みであることを確認してから登録してください。
          </p>
          <ul>
            {warnings.map((row) => (
              <li key={row.id}>
                配送予定日 {formatDay(row.day, true)}
                <div className={styles.expiredDeadlineText}>
                  変更期限 {formatDay(row.deadline, true)}
                  {row.deadlineTime ? ` ${row.deadlineTime}` : ""}
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <p>{serviceName}の配送予定を更新します。</p>
          {allowedRange && (
            <p>
              選択可能な配送日（月曜〜日曜）
              <br />
              <strong>
                {formatDay(allowedRange.first, true)}〜
                {formatDay(allowedRange.last, true)}
              </strong>
            </p>
          )}
          <MonthCalendar
            initialDay={initialDay}
            selected={selected}
            onSelect={setSelected}
            isAllowed={isAllowed}
          />
          <p>
            選択した配送日 <strong>{formatDay(selected, true)}</strong>
          </p>
        </>
      )}
    </Dialog>
  );
}
