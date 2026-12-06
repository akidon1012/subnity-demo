import { useLayoutEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router";
import ContractFilter from "./ContractFilter";
import Button from "../../components/Button";
import Dialog from "../../components/Dialog";
import { useExecutionLock } from "../../components/useExecutionLock";
import {
  formatCycle,
  planPrice,
  plansForService,
  serviceCatalog,
} from "../services/catalog";
import type { AppSession } from "../services/contracts";
import { contractDisplayNames } from "../services/contractNames";
import { describePlans } from "../services/plans";
import DeliveryDetailsDialog from "./DeliveryDetailsDialog";
import { selectDeliveryLists } from "./deliveryList";
import ScrollToTop from "./ScrollToTop";
import DateDialog from "./DateDialog";
import DeadlineDetails from "./DeadlineDetails";
import PlanDialog from "./PlanDialog";
import SkipDialog from "./SkipDialog";
import { deliveryWeekBounds, formatDay, isoDay } from "./dates";
import { demoGroupId, services, subscriptions } from "./demo";
import { recordChange } from "./history";
import {
  formatPlanPrice,
  updateDeliveries,
  type Delivery,
  type DeliveryAction,
  type Subscription,
} from "./model";
import {
  deadlinePassed,
  newlyExpiredDeliveries,
  rescheduleDelivery,
} from "./recalculate";
import styles from "./Deliveries.module.scss";

const demoSubscriptions = new Map(
  subscriptions
    .filter((subscription) => subscription.groupId === demoGroupId)
    .map((subscription) => [subscription.id, subscription]),
);
const serviceById = new Map(services.map((service) => [service.id, service]));
const currentTime = () => Date.now();

export default function DeliveryHome() {
  const { start, pending: pendingOperations } = useExecutionLock(true);
  const { state, setState, date, clock } = useOutletContext<AppSession>();
  const [dialog, setDialog] = useState<{
    type: "reschedule" | "skip" | "plan" | "details";
    id: string;
    trigger: HTMLButtonElement;
  }>();
  const [lateChange, setLateChange] = useState<{
    action: DeliveryAction;
    message: string;
    trigger: HTMLButtonElement;
    approved?: Delivery[];
  }>();
  const { contracts } = state;
  const [filter, setFilter] = useState("");
  const previousFilter = useRef(filter);
  const nextFocusId = useRef<string>(undefined);
  const lastEvent = state.events.at(-1);
  const handledEventId = useRef(lastEvent?.id);

  useLayoutEffect(() => {
    if (!lastEvent || lastEvent.id === handledEventId.current) return;
    handledEventId.current = lastEvent.id;
    if (!lastEvent.deliveryId) return;

    const card = document.getElementById(
      `delivery-card-${lastEvent.deliveryId}`,
    );
    if (!card) return;

    const movesBetweenLists =
      lastEvent.type === "complete" ||
      lastEvent.type === "reopen" ||
      lastEvent.type === "skip" ||
      lastEvent.type === "unskip";
    const collapsedSection = card.closest("details:not([open])");
    if (collapsedSection) {
      if (!movesBetweenLists) return;
      collapsedSection.setAttribute("open", "");
    }

    if (lastEvent.type === "undo") card.focus({ preventScroll: true });
    if (
      movesBetweenLists ||
      lastEvent.type === "undo" ||
      lastEvent.type === "reschedule" ||
      lastEvent.type === "changePlan" ||
      lastEvent.type === "editDetails"
    ) {
      const bounds = card.getBoundingClientRect();
      const headerBottom =
        document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
      const filterBounds = document
        .querySelector(`.${styles.deliveryFilterBar}`)
        ?.getBoundingClientRect();
      const errorBounds = document
        .querySelector("[data-error-notice]")
        ?.getBoundingClientRect();
      const top = Math.max(
        headerBottom,
        errorBounds?.bottom ?? 0,
        filterBounds?.bottom ?? 0,
      );
      const bottom =
        document.querySelector(`.${styles.snackbar}`)?.getBoundingClientRect()
          .top ?? window.innerHeight;

      if (movesBetweenLists || bounds.top < top || bounds.bottom > bottom) {
        // Keep room for the filter after it reaches its sticky position.
        const stickyBottom =
          Math.max(headerBottom, errorBounds?.bottom ?? 0) +
          (filterBounds?.height ?? 0);
        window.scrollBy({
          top: bounds.top - stickyBottom - 8,
          behavior: "instant",
        });
      }
    }
    card.classList.add(styles.operationHighlight);
    const timeout = window.setTimeout(
      () => card.classList.remove(styles.operationHighlight),
      2000,
    );
    return () => {
      window.clearTimeout(timeout);
      card.classList.remove(styles.operationHighlight);
    };
  }, [lastEvent]);

  useLayoutEffect(() => {
    if (previousFilter.current === filter) return;
    previousFilter.current = filter;
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [filter]);

  useLayoutEffect(() => {
    if (nextFocusId.current) {
      const target = document.getElementById(nextFocusId.current);
      const collapsedSection = target?.closest("details:not([open])");
      if (collapsedSection) {
        collapsedSection
          .querySelector("summary")
          ?.focus({ preventScroll: true });
      } else {
        target?.focus({ preventScroll: true });
      }
      nextFocusId.current = undefined;
    }
  }, [state.deliveries]);

  function apply(
    action: DeliveryAction,
    message: string,
    now: number,
    createdAt: number,
    approved?: Delivery[],
  ) {
    if (!start(`${action.type}:${action.id}`)) return;
    if (
      action.type === "complete" ||
      action.type === "reopen" ||
      action.type === "skip" ||
      action.type === "unskip"
    ) {
      nextFocusId.current = `status-${action.id}`;
    }
    setState((current) => {
      const delivery = current.deliveries.find((item) => item.id === action.id);
      if (!delivery) return current;
      const contract = current.contracts.find(
        ({ id }) => id === delivery.subscriptionId,
      );
      const demo = demoSubscriptions.get(delivery.subscriptionId);
      const subscription: Subscription | undefined = contract
        ? { ...contract, contents: delivery.contents }
        : demo;
      const service = subscription && serviceById.get(subscription.serviceId);
      if (!delivery || !subscription || !service) return current;
      if (
        action.type !== "editDetails" &&
        action.type !== "complete" &&
        action.type !== "reopen" &&
        action.type !== "unskip" &&
        delivery.status !== "pending"
      ) {
        return current;
      }
      const operations = serviceCatalog.get(service.id)?.operations;
      if (
        (action.type === "skip" && operations && !operations.skip) ||
        (action.type === "unskip" && operations && !operations.unskip) ||
        (action.type === "changePlan" && operations && !operations.planChange)
      )
        return current;
      const schedule =
        contract && action.type === "reschedule"
          ? rescheduleDelivery(
              current.deliveries,
              contract,
              action.id,
              action.day,
              createdAt,
            )
          : undefined;
      if (schedule?.error !== undefined)
        return { ...current, error: schedule.error };
      if (schedule?.deliveries && operations?.confirmNewlyExpiredOnDateChange) {
        const warnings = newlyExpiredDeliveries(
          current.deliveries,
          schedule.deliveries,
          createdAt,
        );
        if (
          warnings.some(
            (row) =>
              !approved?.some(
                (item) =>
                  item.id === row.id &&
                  item.day === row.day &&
                  item.deadline === row.deadline &&
                  item.deadlineTime === row.deadlineTime,
              ),
          )
        ) {
          return {
            ...current,
            error:
              "変更期限を過ぎる配送予定を確認できませんでした。配送日変更を開き直してください。",
          };
        }
      }
      const deliveries =
        schedule?.deliveries ??
        updateDeliveries(
          current.deliveries,
          action,
          subscription,
          service,
          contract?.plans,
        );
      return recordChange(
        current,
        deliveries,
        `${service.name}${message}`,
        current.events.length + 1,
        now,
        action,
        createdAt,
      );
    });
  }

  function confirmChange(
    delivery: Delivery,
    action: DeliveryAction,
    message: string,
    timestamp: number,
    trigger: HTMLButtonElement,
    approved?: Delivery[],
  ) {
    const now = currentTime();
    setDialog(undefined);
    if (deadlinePassed(delivery, now)) {
      setLateChange({ action, message, trigger, approved });
      return;
    }
    apply(action, message, timestamp, now, approved);
  }

  const demoOptions = [...demoSubscriptions.values()].filter(
    ({ id }) =>
      state.deliveries.some((delivery) => delivery.subscriptionId === id) &&
      !contracts.some((contract) => contract.id === id),
  );
  const visibleArchivedContracts = contracts.filter(
    ({ id, deletedAt }) =>
      deletedAt !== undefined &&
      state.deliveries.some(
        (row) => row.subscriptionId === id && row.day >= date,
      ),
  );
  const displayNames = contractDisplayNames([
    ...contracts.filter(({ deletedAt }) => deletedAt === undefined),
    ...demoOptions,
  ]);
  const archivedNames = contractDisplayNames(contracts);
  for (const { id } of visibleArchivedContracts) {
    displayNames.set(id, `${archivedNames.get(id)}（削除済み）`);
  }
  const activeFilter = displayNames.has(filter) ? filter : "";
  const { pending, done } = selectDeliveryLists(
    state.deliveries,
    date,
    activeFilter,
  );
  const matchingDeliveries = pending.length + done.length;

  function renderCard(delivery: Delivery) {
    const contract = contracts.find(({ id }) => id === delivery.subscriptionId);
    const demo = demoSubscriptions.get(delivery.subscriptionId);
    const subscription = contract ?? demo;
    const service = subscription && serviceById.get(subscription.serviceId);
    if (!subscription || !service) return null;
    const displayName =
      displayNames.get(delivery.subscriptionId) ?? service.name;

    const operations = serviceCatalog.get(service.id)?.operations;
    const basePlans = contract?.plans;
    const catalogOptions = plansForService(service.id);
    const options = basePlans
      ? catalogOptions
      : (service.plans?.map(({ id, name }) => ({
          id,
          name,
        })) ?? []);
    const currentPlans = basePlans
      ? (delivery.planOverride ?? delivery.basePlanSnapshot ?? basePlans)
      : delivery.plan
        ? [{ planId: delivery.plan.id }]
        : [];
    const done = delivery.status === "done";
    const expired = deadlinePassed(delivery, clock);
    const canChange = !done;
    const canEditPlanOrDate = canChange && !delivery.skip;
    const hasPlan = options.length > 0 && (operations?.planChange ?? true);
    const hasDate = operations?.dateChange !== "none";
    const hasSkip = operations?.skip ?? true;
    const canUnskip = operations?.unskip ?? true;
    const canMove = delivery.skip ? canUnskip : canChange;
    const amount =
      delivery.amountOverride ??
      delivery.planAmount ??
      delivery.plan?.priceOverride ??
      delivery.plan?.price;
    const cycleLabel = contract
      ? formatCycle(contract.cycle)
      : demo?.intervalDays
        ? formatCycle({ unit: "week", every: demo.intervalDays / 7 })
        : undefined;
    const statusButton = (
      <Button
        variant={done ? "secondary" : "primary"}
        id={`status-${delivery.id}`}
        disabled={pendingOperations.has(
          `${done ? "reopen" : "complete"}:${delivery.id}`,
        )}
        className={styles.fullWidth}
        onClick={(event) => {
          confirmChange(
            delivery,
            { type: done ? "reopen" : "complete", id: delivery.id },
            done ? "を未対応に戻しました。" : "を対応済みにしました。",
            event.timeStamp,
            event.currentTarget,
          );
        }}
      >
        {done ? "未対応に戻す" : "対応完了"}
      </Button>
    );
    return (
      <li
        key={delivery.id}
        id={`delivery-card-${delivery.id}`}
        tabIndex={-1}
        className={
          done ? `${styles.card} ${styles.completedCard}` : styles.card
        }
      >
        <div className={styles.cardTitle}>
          <h3>{displayName}</h3>
          <span className={done ? styles.done : styles.pending}>
            {done ? "✓ 対応済み" : "未対応"}
            {delivery.skip && " · スキップ済み"}
          </span>
        </div>
        {cycleLabel && (
          <p className={styles.cycle}>
            基本の配送周期：{cycleLabel}
            {contract?.weekday &&
              `${contract.cycle.every === 1 && contract.cycle.unit === "week" ? "" : "・"}${contract.weekday}曜日`}
          </p>
        )}
        <dl className={styles.details}>
          <DeadlineDetails
            deadline={delivery.deadline}
            remaining={done ? undefined : delivery.deadline - date}
            deadlineTime={delivery.deadlineTime}
            expired={!done && expired}
          />
          <div>
            <dt>配送予定日</dt>
            <dd>
              <time dateTime={isoDay(delivery.day)}>
                {formatDay(delivery.day)}
              </time>
            </dd>
          </div>
          <div>
            <dt>配送内容</dt>
            <dd>
              <span className={styles.contents}>
                {describePlans(catalogOptions, currentPlans) ||
                  delivery.contents}
              </span>
              {delivery.planOverride && (
                <span className={styles.planPrice}>個別変更</span>
              )}
              {amount !== undefined && (
                <span className={styles.planPrice}>
                  {formatPlanPrice(amount)}
                  {delivery.plan?.source === "override" && " · 個別変更"}
                </span>
              )}
            </dd>
          </div>
        </dl>
        {delivery.note && <p className={styles.contents}>{delivery.note}</p>}
        <div
          className={styles.actions}
          role="group"
          aria-label={`${displayName}の予定を操作`}
        >
          {(hasPlan || hasDate || hasSkip) && (
            <div className={styles.serviceActions}>
              {hasPlan && (
                <Button
                  disabled={!canEditPlanOrDate}
                  onClick={(event) =>
                    setDialog({
                      type: "plan",
                      id: delivery.id,
                      trigger: event.currentTarget,
                    })
                  }
                >
                  プラン変更
                </Button>
              )}
              {hasDate && (
                <Button
                  id={`reschedule-${delivery.id}`}
                  disabled={!canEditPlanOrDate}
                  onClick={(event) =>
                    setDialog({
                      type: "reschedule",
                      id: delivery.id,
                      trigger: event.currentTarget,
                    })
                  }
                >
                  配送日変更
                </Button>
              )}
              {hasSkip && (
                <Button
                  id={`skip-${delivery.id}`}
                  disabled={!canMove}
                  onClick={(event) =>
                    setDialog({
                      type: "skip",
                      id: delivery.id,
                      trigger: event.currentTarget,
                    })
                  }
                >
                  {delivery.skip && canUnskip ? "スキップ解除" : "スキップ"}
                </Button>
              )}
            </div>
          )}
          {contract && (
            <Button
              className={styles.fullWidth}
              onClick={(event) =>
                setDialog({
                  type: "details",
                  id: delivery.id,
                  trigger: event.currentTarget,
                })
              }
            >
              金額・メモ
            </Button>
          )}
          {!delivery.skip && statusButton}
        </div>
        {dialog?.id === delivery.id && dialog.type === "details" && (
          <DeliveryDetailsDialog
            saving={pendingOperations.has(`editDetails:${delivery.id}`)}
            delivery={delivery}
            trigger={dialog.trigger}
            onClose={() => setDialog(undefined)}
            onSave={(amount, note, timestamp) => {
              confirmChange(
                delivery,
                { type: "editDetails", id: delivery.id, amount, note },
                "の金額・メモを更新しました。",
                timestamp,
                dialog.trigger,
              );
            }}
          />
        )}
        {dialog?.id === delivery.id && dialog.type === "plan" && (
          <PlanDialog
            saving={pendingOperations.has(`changePlan:${delivery.id}`)}
            serviceName={service.name}
            delivery={delivery}
            options={options}
            basePlans={
              basePlans ??
              (demo?.defaultPlanId ? [{ planId: demo?.defaultPlanId }] : [])
            }
            currentPlans={currentPlans}
            prices={basePlans ? catalogOptions : service.plans}
            trigger={dialog.trigger}
            onCancel={() => setDialog(undefined)}
            onConfirm={(plans, timestamp) => {
              confirmChange(
                delivery,
                basePlans
                  ? {
                      type: "changePlan",
                      id: delivery.id,
                      plans,
                      planAmount: planPrice(service.id, plans[0]?.planId),
                    }
                  : {
                      type: "changePlan",
                      id: delivery.id,
                      planId: plans[0].planId,
                    },
                "の今回のプランを更新しました。",
                timestamp,
                dialog.trigger,
              );
            }}
          />
        )}
        {dialog?.id === delivery.id && dialog.type === "reschedule" && (
          <DateDialog
            saving={pendingOperations.has(`reschedule:${delivery.id}`)}
            serviceName={service.name}
            initialDay={delivery.day}
            allowedRange={
              operations?.dateChange === "sameWeek"
                ? deliveryWeekBounds(delivery.day)
                : undefined
            }
            trigger={dialog.trigger}
            onCancel={() => setDialog(undefined)}
            getWarnings={
              contract && operations?.confirmNewlyExpiredOnDateChange
                ? (day) => {
                    const now = Date.now();
                    const result = rescheduleDelivery(
                      state.deliveries,
                      contract,
                      delivery.id,
                      day,
                      now,
                    );
                    return result.deliveries
                      ? newlyExpiredDeliveries(
                          state.deliveries,
                          result.deliveries,
                          now,
                        )
                      : [];
                  }
                : undefined
            }
            onConfirm={(day, timestamp, approved) => {
              confirmChange(
                delivery,
                { type: "reschedule", id: delivery.id, day },
                "の配送日を更新しました。",
                timestamp,
                dialog.trigger,
                approved,
              );
            }}
          />
        )}
        {dialog?.id === delivery.id && dialog.type === "skip" && (
          <SkipDialog
            saving={pendingOperations.has(
              `${delivery.skip ? "unskip" : "skip"}:${delivery.id}`,
            )}
            serviceName={service.name}
            current={delivery}
            isUnskip={Boolean(delivery.skip)}
            trigger={dialog.trigger}
            onCancel={() => setDialog(undefined)}
            onConfirm={(timestamp) => {
              confirmChange(
                delivery,
                delivery.skip
                  ? { type: "unskip", id: delivery.id }
                  : { type: "skip", id: delivery.id, skippedAt: Date.now() },
                delivery.skip
                  ? "のスキップを解除しました。"
                  : "をスキップしました。",
                timestamp,
                dialog.trigger,
              );
            }}
          />
        )}
      </li>
    );
  }

  return (
    <>
      {lateChange && (
        <Dialog
          title="変更期限を過ぎています"
          variant="warning"
          trigger={lateChange.trigger}
          onClose={() => setLateChange(undefined)}
          actions={
            <Button
              variant="primary"
              disabled={pendingOperations.has(
                `${lateChange.action.type}:${lateChange.action.id}`,
              )}
              onClick={(event) => {
                const now = currentTime();
                const { action, message, approved } = lateChange;
                apply(
                  action.type === "skip"
                    ? { ...action, skippedAt: now }
                    : action,
                  message,
                  event.timeStamp,
                  now,
                  approved,
                );
                setLateChange(undefined);
              }}
            >
              確認して反映
            </Button>
          }
        >
          <p>
            変更期限を過ぎているため、サービス側では変更できない場合があります。
          </p>
          <p>
            サービス側での実際の変更状況を確認してから、SUBNITYに反映してください。
          </p>
        </Dialog>
      )}
      <section className={styles.intro} aria-labelledby="delivery-title">
        <div className={styles.introTitle}>
          <h1 id="delivery-title" tabIndex={-1}>
            配送予定
          </h1>
          <time className={styles.today} dateTime={isoDay(date)}>
            {formatDay(date, true)}
          </time>
        </div>
        <p>注文変更・スキップの手続きは各サービスで行ってください。</p>
      </section>
      <ContractFilter
        names={displayNames}
        selected={activeFilter}
        onSelect={setFilter}
      />
      <section
        className={styles.deliverySection}
        aria-labelledby="pending-title"
      >
        <h2 id="pending-title">未対応（{pending.length}件）</h2>
        {pending.length > 0 ? (
          <>
            <p id="pending-order" className={styles.order}>
              変更期限が近い順
            </p>
            <ul
              className={styles.list}
              aria-labelledby="pending-title"
              aria-describedby="pending-order"
            >
              {pending.map(renderCard)}
            </ul>
          </>
        ) : (
          <p className={styles.empty}>
            {matchingDeliveries === 0
              ? "配送予定はまだありません。"
              : "すべて対応済みです"}
          </p>
        )}
      </section>
      <details className={styles.deliverySection} open>
        <summary className={styles.doneSummary}>
          <h2 id="done-title">対応済み（{done.length}件）</h2>
        </summary>
        {done.length > 0 && (
          <>
            <p id="done-order" className={styles.order}>
              配送予定日が近い順
            </p>
            <ul
              className={styles.list}
              aria-labelledby="done-title"
              aria-describedby="done-order"
            >
              {done.map(renderCard)}
            </ul>
          </>
        )}
      </details>
      <ScrollToTop target="delivery-title" />
    </>
  );
}
