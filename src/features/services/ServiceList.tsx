import { useRef } from "react";
import { Link, useLocation, useNavigate, useOutletContext } from "react-router";
import { ButtonLink } from "../../components/Button";
import Dialog from "../../components/Dialog";
import DeadlineDetails from "../deliveries/DeadlineDetails";
import deliveryStyles from "../deliveries/Deliveries.module.scss";
import { formatCycle, plansForService, serviceCatalog } from "./catalog";
import type { AppSession } from "./contracts";
import { contractDisplayNames } from "./contractNames";
import { describePlans } from "./plans";
import styles from "./ServiceList.module.scss";

export default function ServiceList() {
  const { state, date, activeGroupId } = useOutletContext<AppSession>();
  const location = useLocation();
  const navigate = useNavigate();
  const heading = useRef<HTMLHeadingElement>(null);

  const contracts = state.contracts.filter(
    ({ groupId, deletedAt }) =>
      groupId === activeGroupId && deletedAt === undefined,
  );
  const displayNames = contractDisplayNames(contracts);

  return (
    <section className={styles.page} aria-labelledby="service-list-title">
      <div className={deliveryStyles.intro}>
        <h1 id="service-list-title" ref={heading} tabIndex={-1}>
          利用サービス
        </h1>
        <p>{contracts.length}件</p>
      </div>
      {location.state?.contractDeleted === true && (
        <Dialog
          title="契約を削除しました"
          cancelLabel="閉じる"
          restoreFocusRef={heading}
          onClose={() =>
            void navigate(location.pathname, { replace: true, state: null })
          }
        >
          <p>利用サービス一覧に反映されました。</p>
        </Dialog>
      )}
      <ul className={deliveryStyles.list} aria-labelledby="service-list-title">
        {contracts.map((contract) => {
          const service = serviceCatalog.get(contract.serviceId);
          if (!service) return null;
          const options = plansForService(contract.serviceId);
          const nearest = state.deliveries
            .filter(
              (delivery) =>
                delivery.status === "pending" &&
                contract.id === delivery.subscriptionId,
            )
            .sort((a, b) => a.deadline - b.deadline)
            .at(0);

          return (
            <li className={deliveryStyles.card} key={contract.id}>
              <div className={styles.contract}>
                <div className={deliveryStyles.cardTitle}>
                  <h2>{displayNames.get(contract.id)}</h2>
                  <span className={deliveryStyles.done}>利用中</span>
                </div>
                <dl className={styles.contractDetails}>
                  {options.length > 0 && (
                    <div>
                      <dt>基本プラン</dt>
                      <dd>
                        {describePlans(options, contract.plans) ?? "未設定"}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>配送間隔</dt>
                    <dd>{formatCycle(contract.cycle)}</dd>
                  </div>
                </dl>
                <Link
                  className={styles.contractLink}
                  to={`/services/${contract.id}/edit`}
                >
                  契約内容を確認・編集
                </Link>
              </div>
              <dl
                className={`${deliveryStyles.details} ${styles.deadlineDetails}`}
              >
                <DeadlineDetails
                  label="直近の変更期限"
                  deadline={nearest?.deadline}
                  deadlineTime={nearest?.deadlineTime}
                  remaining={nearest && nearest.deadline - date}
                  deliveryDay={nearest?.day}
                />
              </dl>
            </li>
          );
        })}
      </ul>
      <div className={styles.add}>
        <ButtonLink
          variant="primary"
          className={styles.entryButton}
          to="/services/new"
        >
          新しい契約を追加
        </ButtonLink>
      </div>
    </section>
  );
}
