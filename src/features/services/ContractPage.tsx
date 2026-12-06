import { lazy, Suspense, useState, type FormEvent } from "react";
import {
  Link,
  Navigate,
  useNavigate,
  useOutletContext,
  useParams,
} from "react-router";
import Dialog from "../../components/Dialog";
import { useExecutionLock } from "../../components/useExecutionLock";
import { preventImplicitSubmit } from "../../components/preventImplicitSubmit";
import Button, { ButtonLink } from "../../components/Button";
import {
  dayToDate,
  formatDay,
  isoDay,
  parseIsoDay,
  today,
} from "../deliveries/dates";
import deliveryStyles from "../deliveries/Deliveries.module.scss";
import MonthCalendar from "../deliveries/MonthCalendar";
import { formatCycle, plansForService, serviceCatalog } from "./catalog";
import { deliveryWeekdays, type AppSession, type Contract } from "./contracts";
import {
  contractDeliveriesToDelete,
  deleteContract,
  saveContract,
} from "../deliveries/contractUpdate";
import {
  contractDisplayNames,
  contractNameLength,
  contractNameLimit,
} from "./contractNames";
import PlanInput from "./PlanInput";
import styles from "./ContractPage.module.scss";

const DeliverySchedulePreview = import.meta.env.DEV
  ? lazy(() => import("./DeliverySchedulePreview"))
  : null;

const emptyDraft = {
  planId: "",
  cycle: "",
  nextDate: "",
  weekday: "",
};

function Required() {
  return <span className={styles.required}>必須</span>;
}

export default function ContractPage() {
  const { contractId } = useParams();
  const { activeGroupId, state, setState, date, clock } =
    useOutletContext<AppSession>();
  const navigate = useNavigate();
  const { start, pending } = useExecutionLock();
  const [deleteTrigger, setDeleteTrigger] = useState<HTMLButtonElement>();
  const [deletionComplete, setDeletionComplete] = useState(false);
  const activeContracts = state.contracts.filter(
    ({ groupId, deletedAt }) =>
      groupId === activeGroupId && deletedAt === undefined,
  );
  const contract = activeContracts.find(({ id }) => id === contractId);
  // Let the success navigation carry its notification state to the list.
  if (deletionComplete) return null;
  if (contractId && !contract) return <Navigate to="/services" replace />;

  const removable =
    contract && deleteTrigger
      ? contractDeliveriesToDelete(state.deliveries, contract.id, clock).sort(
          (a, b) => a.day - b.day,
        )
      : [];
  const first = removable.at(0);
  const last = removable.at(-1);

  return (
    <>
      <ContractForm
        key={contract?.id ?? "new"}
        contract={contract}
        saving={pending.has("save")}
        onRequestDelete={contract ? setDeleteTrigger : undefined}
        nextDelivery={
          state.deliveries
            .filter(
              (row) =>
                row.subscriptionId === contract?.id &&
                row.day >= date &&
                !row.skip,
            )
            .sort((a, b) => a.day - b.day)[0]?.day
        }
        onSave={(values, timestamp, now) => {
          const release = start("save");
          if (!release) return;
          try {
            const saved = {
              ...values,
              id: contract?.id ?? crypto.randomUUID(),
              groupId: contract?.groupId ?? activeGroupId,
            };
            const result = saveContract(state, saved, timestamp, now);
            if (result.error) {
              release();
              const error = result.error;
              setState((current) => ({ ...current, error }));
              return;
            }
            setState({ ...result, error: state.error });
            void navigate("/services");
          } catch {
            release();
            setState((current) => ({
              ...current,
              error: "契約を保存できませんでした。",
            }));
          }
        }}
      />
      {contract && deleteTrigger && (
        <Dialog
          title="契約を削除しますか？"
          trigger={deleteTrigger}
          onClose={() => setDeleteTrigger(undefined)}
          actions={
            <button
              type="button"
              className={styles.confirmDelete}
              disabled={pending.has("delete")}
              onClick={() => {
                const release = start("delete");
                if (!release) return;
                try {
                  const result = deleteContract(
                    state,
                    contract.id,
                    activeGroupId,
                    Date.now(),
                  );
                  setDeleteTrigger(undefined);
                  setState(result);
                  if (result.contracts !== state.contracts) {
                    setDeletionComplete(true);
                    void navigate("/services", {
                      replace: true,
                      state: { contractDeleted: true },
                    });
                  } else {
                    release();
                  }
                } catch {
                  release();
                  setState((current) => ({
                    ...current,
                    error: "契約を削除できませんでした。",
                  }));
                }
              }}
            >
              削除する
            </button>
          }
        >
          <p>対象：{contractDisplayNames(activeContracts).get(contract.id)}</p>
          <p>
            削除する配送予定：
            {first && last
              ? `${formatDay(first.day, true)}${first.day === last.day ? "" : `〜${formatDay(last.day, true)}`}（${removable.length}件）`
              : "なし"}
          </p>
          <p>
            変更期限を過ぎていない配送予定を削除します。変更期限を過ぎた配送は残ります。
          </p>
          <p>削除後は元に戻せません。</p>
        </Dialog>
      )}
    </>
  );
}

function ContractForm({
  contract,
  saving,
  onRequestDelete,
  onSave,
  nextDelivery,
}: {
  contract?: Contract;
  saving: boolean;
  onRequestDelete?: (trigger: HTMLButtonElement) => void;
  nextDelivery?: number;
  onSave: (
    values: Omit<Contract, "id" | "groupId" | "deletedAt">,
    timestamp: number,
    now: number,
  ) => void;
}) {
  const [serviceId, setServiceId] = useState(contract?.serviceId ?? "");
  const [name, setName] = useState(contract?.name ?? "");
  const [composingName, setComposingName] = useState(false);
  const nameLength = contractNameLength(name);
  const nameTooLong = !composingName && nameLength > contractNameLimit;
  const service = serviceCatalog.get(serviceId);
  const [draft, setDraft] = useState(() => {
    if (!contract) return emptyDraft;
    const cycle = service?.cycles.findIndex(
      ({ every, unit }) =>
        every === contract.cycle.every && unit === contract.cycle.unit,
    );
    return {
      planId: contract.plans[0]?.planId ?? "",
      cycle: cycle === undefined || cycle < 0 ? "" : String(cycle),
      nextDate: contract.nextDate,
      weekday: contract.weekday ?? "",
    };
  });
  const [calendar, setCalendar] = useState<{
    trigger: HTMLButtonElement;
    initialDay: number;
    selected?: number;
  }>();
  const availablePlans = plansForService(serviceId);
  const needsPlan = availablePlans.length > 0;
  const selectedPlan = availablePlans.find(({ id }) => id === draft.planId);
  const waitingForPlan = needsPlan && !selectedPlan;
  const cycle =
    service?.cycles.length === 1
      ? service.cycles[0]
      : draft.cycle === ""
        ? undefined
        : service?.cycles[Number(draft.cycle)];
  const selectedDay = parseIsoDay(draft.nextDate);
  const editablePlan = !contract || service?.operations.planChange;
  const weekdays = service?.weekdays;
  const canSave = Boolean(
    service &&
    !composingName &&
    !nameTooLong &&
    !waitingForPlan &&
    cycle &&
    selectedDay !== undefined &&
    (!contract || !weekdays?.length || weekdays.includes(draft.weekday)),
  );

  function updateField(field: "cycle" | "nextDate" | "weekday", value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || !cycle || !event.currentTarget.checkValidity()) return;
    onSave(
      {
        serviceId,
        name: name.trim() || undefined,
        plans: selectedPlan ? [{ planId: selectedPlan.id }] : [],
        cycle,
        nextDate: draft.nextDate,
        weekday: weekdays?.length
          ? contract
            ? draft.weekday
            : deliveryWeekdays[dayToDate(selectedDay!).getUTCDay()]
          : undefined,
      },
      event.timeStamp,
      performance.timeOrigin + event.timeStamp,
    );
  }

  return (
    <section className={styles.page} aria-labelledby="contract-title">
      <div className={deliveryStyles.intro}>
        <Link to="/services">← 利用サービス</Link>
        <h1 id="contract-title">
          {contract ? "契約内容の確認・編集" : "新しい契約を登録"}
        </h1>
      </div>
      <form
        className={styles.form}
        onKeyDown={preventImplicitSubmit}
        onSubmit={submit}
      >
        <fieldset className={deliveryStyles.card}>
          <legend>
            サービス名 <Required />
          </legend>
          {contract ? (
            <strong>{service?.name}</strong>
          ) : (
            <select
              aria-label="サービス名"
              required
              value={serviceId}
              onChange={(event) => {
                setServiceId(event.currentTarget.value);
                setDraft(emptyDraft);
              }}
            >
              <option value="">選択してください</option>
              {[...serviceCatalog.values()].map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </fieldset>
        <div className={`${deliveryStyles.card} ${styles.field}`}>
          <label htmlFor="contract-name">契約名</label>
          <input
            id="contract-name"
            type="text"
            value={name}
            placeholder="例：母用、自分用"
            aria-invalid={nameTooLong || undefined}
            aria-describedby={
              nameTooLong
                ? "contract-name-hint contract-name-error"
                : "contract-name-hint"
            }
            onChange={(event) => setName(event.currentTarget.value)}
            onCompositionStart={() => setComposingName(true)}
            onCompositionEnd={(event) => {
              setName(event.currentTarget.value);
              setComposingName(false);
            }}
          />
          <span
            className={styles.nameCount}
            aria-label={`${nameLength}文字、最大${contractNameLimit}文字`}
          >
            {nameLength}/{contractNameLimit}
          </span>
          <p id="contract-name-hint" className={styles.hint}>
            同じサービスを複数契約している場合など、契約を区別するために設定できます。
          </p>
          {nameTooLong && (
            <p
              id="contract-name-error"
              className={styles.nameError}
              role="alert"
            >
              契約名は{contractNameLimit}文字以内で入力してください。
            </p>
          )}
        </div>
        {needsPlan && editablePlan && (
          <PlanInput
            key={serviceId}
            className={deliveryStyles.card}
            legend="プラン"
            options={availablePlans}
            value={draft.planId}
            onChange={(planId) =>
              setDraft((current) => ({ ...current, planId }))
            }
          />
        )}
        {service && (
          <fieldset className={deliveryStyles.card} disabled={waitingForPlan}>
            <legend>配送設定</legend>
            {waitingForPlan && (
              <p className={styles.hint}>先にプランを選択してください。</p>
            )}
            {service.cycles.length === 1 ? (
              <div className={styles.field}>
                <span>配送サイクル</span>
                <strong>{formatCycle(service.cycles[0])}</strong>
              </div>
            ) : (
              <label className={styles.field}>
                <span>
                  配送サイクル <Required />
                </span>
                <select
                  required
                  value={draft.cycle}
                  onChange={(event) =>
                    updateField("cycle", event.currentTarget.value)
                  }
                >
                  <option value="">選択してください</option>
                  {service.cycles.map((cycle, index) => (
                    <option key={index} value={index}>
                      {formatCycle(cycle)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className={styles.field}>
              <span id="next-delivery-label">
                次回配送日 <Required />
              </span>
              {contract ? (
                <strong>
                  {nextDelivery === undefined
                    ? "予定なし"
                    : formatDay(nextDelivery, true)}
                </strong>
              ) : (
                <button
                  className={styles.dateButton}
                  type="button"
                  aria-haspopup="dialog"
                  aria-labelledby="next-delivery-label next-delivery-value"
                  onClick={(event) =>
                    setCalendar({
                      trigger: event.currentTarget,
                      initialDay: selectedDay ?? today(),
                      selected: selectedDay,
                    })
                  }
                >
                  <span id="next-delivery-value">
                    {selectedDay === undefined
                      ? "選択してください"
                      : formatDay(selectedDay, true)}
                  </span>
                </button>
              )}
            </div>
            {contract && weekdays?.length && (
              <label className={styles.field}>
                <span>
                  配送曜日 <Required />
                </span>
                <select
                  required
                  value={draft.weekday}
                  onChange={(event) =>
                    updateField("weekday", event.currentTarget.value)
                  }
                >
                  {weekdays.map((weekday) => (
                    <option key={weekday}>{weekday}</option>
                  ))}
                </select>
              </label>
            )}
          </fieldset>
        )}
        {DeliverySchedulePreview && !contract && (
          <Suspense fallback={null}>
            <DeliverySchedulePreview
              cycle={cycle}
              startDay={selectedDay}
              deadlineRule={service?.deadlineRule}
            />
          </Suspense>
        )}
        <div className={styles.actions}>
          <ButtonLink to="/services">キャンセル</ButtonLink>
          <Button variant="primary" type="submit" disabled={!canSave || saving}>
            {contract ? "変更を保存" : "登録する"}
          </Button>
        </div>
        {onRequestDelete && (
          <button
            type="button"
            className={styles.deleteContract}
            onClick={(event) => onRequestDelete(event.currentTarget)}
          >
            契約を削除
          </button>
        )}
      </form>
      {calendar && (
        <Dialog
          title="次回配送日を選択"
          trigger={calendar.trigger}
          onClose={() => setCalendar(undefined)}
          actions={
            <Button
              variant="primary"
              disabled={calendar.selected === undefined}
              onClick={() => {
                if (calendar.selected === undefined) return;
                updateField("nextDate", isoDay(calendar.selected));
                setCalendar(undefined);
              }}
            >
              日付を確定
            </Button>
          }
        >
          <MonthCalendar
            initialDay={calendar.initialDay}
            selected={calendar.selected}
            onSelect={(selected) => setCalendar({ ...calendar, selected })}
          />
          {calendar.selected !== undefined && (
            <p>
              選択した配送日{" "}
              <strong>{formatDay(calendar.selected, true)}</strong>
            </p>
          )}
        </Dialog>
      )}
    </section>
  );
}
