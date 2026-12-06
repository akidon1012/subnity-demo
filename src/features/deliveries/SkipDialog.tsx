import Dialog from "../../components/Dialog";
import Button from "../../components/Button";
import { formatDay, isoDay } from "./dates";
import type { Delivery } from "./model";
import styles from "./Deliveries.module.scss";

interface Props {
  saving: boolean;
  serviceName: string;
  current: Delivery;
  isUnskip: boolean;
  trigger: HTMLButtonElement;
  onCancel: () => void;
  onConfirm: (timestamp: number) => void;
}

export default function SkipDialog({
  saving,
  serviceName,
  current,
  isUnskip,
  trigger,
  onCancel,
  onConfirm,
}: Props) {
  return (
    <Dialog
      title={isUnskip ? "スキップ解除を確認" : "スキップを確認"}
      trigger={trigger}
      onClose={onCancel}
      actions={
        <Button
          variant="primary"
          disabled={saving}
          onClick={(event) => onConfirm(event.timeStamp)}
        >
          {isUnskip ? "スキップを解除" : "スキップを確定"}
        </Button>
      }
    >
      <p>
        <strong>{serviceName}</strong>
      </p>
      <dl className={styles.skipDates}>
        <div>
          <dt>対象の配送予定日</dt>
          <dd>
            <time dateTime={isoDay(current.day)}>
              {formatDay(current.day, true)}
            </time>
          </dd>
        </div>
      </dl>
      <p>
        {isUnskip
          ? "サービス側でスキップ解除を済ませてから確定してください。"
          : "サービス側でスキップ手続きを済ませてから確定してください。"}
      </p>
    </Dialog>
  );
}
