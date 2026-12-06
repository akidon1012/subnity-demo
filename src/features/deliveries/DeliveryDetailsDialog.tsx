import { useLayoutEffect, useRef, useState } from "react";
import Button from "../../components/Button";
import Dialog from "../../components/Dialog";
import type { Delivery } from "./model";
import {
  editAmountInput,
  formatAmountDigits,
  parseAmountInput,
} from "./amountInput";
import styles from "./Deliveries.module.scss";

export default function DeliveryDetailsDialog({
  saving,
  delivery,
  trigger,
  onClose,
  onSave,
}: {
  saving: boolean;
  delivery: Delivery;
  trigger: HTMLButtonElement;
  onClose: () => void;
  onSave: (amount: number | undefined, note: string, timestamp: number) => void;
}) {
  const originalAmount = delivery.amountOverride ?? delivery.planAmount;
  const [amount, setAmount] = useState(() => ({
    value: formatAmountDigits(originalAmount?.toString() ?? ""),
    caret: undefined as number | undefined,
  }));
  const amountRef = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState(delivery.note ?? "");
  const parsedAmount = parseAmountInput(amount.value);
  const valid = !Number.isNaN(parsedAmount);
  useLayoutEffect(() => {
    if (amount.caret !== undefined) {
      amountRef.current?.setSelectionRange(amount.caret, amount.caret);
    }
  }, [amount]);
  return (
    <Dialog
      title="金額・メモ"
      trigger={trigger}
      onClose={onClose}
      actions={
        <Button
          variant="primary"
          disabled={saving || !valid}
          onClick={(event) => {
            if (valid)
              onSave(
                parsedAmount === originalAmount
                  ? delivery.amountOverride
                  : parsedAmount === delivery.planAmount
                    ? undefined
                    : parsedAmount,
                note,
                event.timeStamp,
              );
          }}
        >
          保存
        </Button>
      }
    >
      <div className={styles.deliveryRecord}>
        <label>
          合計金額（円）
          <input
            ref={amountRef}
            className={styles.amountInput}
            inputMode="numeric"
            value={amount.value}
            aria-invalid={!valid}
            onChange={(event) => {
              const { value, selectionStart } = event.currentTarget;
              const inputType =
                event.nativeEvent instanceof InputEvent
                  ? event.nativeEvent.inputType
                  : "";
              setAmount(
                editAmountInput(
                  amount.value,
                  value,
                  selectionStart ?? value.length,
                  inputType,
                ),
              );
            }}
          />
        </label>
        {!valid && <p role="alert">0以上の整数を入力してください。</p>}
        <label>
          メモ
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
      </div>
    </Dialog>
  );
}
