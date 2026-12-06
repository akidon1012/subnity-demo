import { useState } from "react";
import Dialog from "../../components/Dialog";
import Button from "../../components/Button";
import { formatDay, isoDay } from "./dates";
import { formatPlanPrice, type Delivery, type Plan } from "./model";
import PlanInput from "../services/PlanInput";
import { type PlanOption, type PlanSelection } from "../services/plans";
import styles from "./Deliveries.module.scss";

interface Props {
  saving: boolean;
  serviceName: string;
  delivery: Delivery;
  options: readonly PlanOption[];
  basePlans: readonly PlanSelection[];
  currentPlans: readonly PlanSelection[];
  prices?: readonly Pick<Plan, "id" | "price">[];
  trigger: HTMLButtonElement;
  onCancel: () => void;
  onConfirm: (plans: PlanSelection[], timestamp: number) => void;
}

export default function PlanDialog({
  saving,
  serviceName,
  delivery,
  options,
  basePlans,
  currentPlans,
  prices,
  trigger,
  onCancel,
  onConfirm,
}: Props) {
  const currentPlanId = currentPlans[0]?.planId ?? "";
  const [planId, setPlanId] = useState(currentPlanId);
  const canConfirm =
    options.some(({ id }) => id === planId) && planId !== currentPlanId;

  return (
    <Dialog
      title="プラン変更"
      trigger={trigger}
      onClose={onCancel}
      actions={
        <Button
          variant="primary"
          disabled={saving || !canConfirm}
          onClick={(event) => {
            if (canConfirm) onConfirm([{ planId }], event.timeStamp);
          }}
        >
          変更を確定
        </Button>
      }
    >
      <p>
        <strong>{serviceName}</strong>
        <br />
        対象配送日{" "}
        <time dateTime={isoDay(delivery.day)}>
          {formatDay(delivery.day, true)}
        </time>
      </p>
      {options.length === 0 ? (
        <p>選択できるプランが登録されていません。</p>
      ) : (
        <>
          <PlanInput
            className={styles.planOptions}
            legend="今回のプラン"
            options={options}
            value={planId}
            onChange={setPlanId}
            details={
              prices &&
              ((id) => {
                const price = prices.find((plan) => plan.id === id)?.price;
                const applied =
                  delivery.plan?.id === id ? delivery.plan : undefined;
                const amount =
                  applied?.priceOverride ?? applied?.price ?? price;
                return (
                  <>
                    {amount !== undefined && (
                      <strong>{formatPlanPrice(amount)}</strong>
                    )}
                    {basePlans.some((plan) => plan.planId === id) && (
                      <small>通常</small>
                    )}
                    {applied?.source === "override" && (
                      <small>個別変更済み</small>
                    )}
                  </>
                );
              })
            }
          />
          {delivery.planOverride && <p>今回の配送回は個別変更済みです。</p>}

          <p>
            今回の配送回に適用します。サービス側で変更を済ませてから確定してください。
          </p>
        </>
      )}
    </Dialog>
  );
}
