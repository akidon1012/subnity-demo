import styles from "./PrototypeNotice.module.scss";

export default function PrototypeNotice() {
  return (
    <aside className={styles.notice} aria-labelledby="prototype-notice-title">
      <div className={styles.inner}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5m0-8h.01" />
        </svg>
        <div>
          <strong id="prototype-notice-title">開発中のプロトタイプ</strong>
          <p>
            サンプルデータで各機能をお試しいただけます。実際の認証、データの保存、家族間の同期は行いません。ページを再読み込みすると初期状態に戻ります。
          </p>
        </div>
      </div>
    </aside>
  );
}
