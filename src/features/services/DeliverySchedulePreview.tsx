import {
  calculateDeliveryDeadline,
  type DeadlineRule,
  type DeliveryDeadline,
} from "../deliveries/deadline";
import {
  formatCalendarDate,
  formatDay,
  isoDay,
  parseIsoDay,
} from "../deliveries/dates";
import { calculateDeliveryDates, type Cycle } from "../deliveries/schedule";
import styles from "./DeliverySchedulePreview.module.scss";

const previewDays = 90;

function getPreview(
  startDay: number | undefined,
  cycle: Cycle | undefined,
  deadlineRule: DeadlineRule | undefined,
) {
  if (startDay === undefined || !cycle || !deadlineRule) return undefined;
  const endDay = startDay + previewDays;
  try {
    const dates = calculateDeliveryDates(
      isoDay(startDay),
      cycle,
      isoDay(endDay),
    );
    const rows = dates.map((date) => ({
      date,
      deadline: calculateDeliveryDeadline(date, deadlineRule),
    }));
    return { startDay, endDay, rows };
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return undefined;
  }
}

function Deadline({ date, time }: DeliveryDeadline) {
  return (
    <>
      <time dateTime={time === null ? date : `${date}T${time}`}>
        {formatDay(parseIsoDay(date)!, true)}
        {time && ` ${time}`}
      </time>
      {time === null && <small>時刻未確認</small>}
      {time === "00:00" && <small>日付が変わる時点</small>}
    </>
  );
}

export default function DeliverySchedulePreview({
  startDay,
  cycle,
  deadlineRule,
}: {
  startDay?: number;
  cycle?: Cycle;
  deadlineRule?: DeadlineRule;
}) {
  const preview = getPreview(startDay, cycle, deadlineRule);
  return (
    <section
      className={styles.schedulePreview}
      aria-labelledby="schedule-preview-title"
    >
      <h2 id="schedule-preview-title">配送予定プレビュー（開発用）</h2>
      {preview ? (
        <>
          <p>
            <time dateTime={isoDay(preview.startDay)}>
              {formatCalendarDate(preview.startDay, true)}
            </time>
            {"〜"}
            <time dateTime={isoDay(preview.endDay)}>
              {formatCalendarDate(preview.endDay, true)}
            </time>
            <br />全{preview.rows.length}件
          </p>
          <table aria-labelledby="schedule-preview-title">
            <thead>
              <tr>
                <th scope="col">配送予定日</th>
                <th scope="col">変更期限</th>
              </tr>
            </thead>
            <tbody>
              {preview.rows.map(({ date, deadline }, index) => (
                <tr key={date}>
                  <td>
                    <small>{index + 1}回目</small>
                    <time dateTime={date}>
                      {formatDay(parseIsoDay(date)!, true)}
                    </time>
                  </td>
                  <td>
                    <Deadline {...deadline} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p>
          {startDay === undefined || !cycle
            ? "配送サイクルと次回配送日が揃うと表示されます。"
            : "この配送サイクルと日付では算出できません。"}
        </p>
      )}
    </section>
  );
}
