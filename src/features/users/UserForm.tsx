import { useId, useState, type ComponentPropsWithoutRef } from "react";
import { Link } from "react-router";
import Button, { ButtonLink } from "../../components/Button";
import PasswordInput from "../../components/PasswordInput";
import Dialog from "../../components/Dialog";
import { useFieldFeedback } from "../../components/useFieldFeedback";
import { useExecutionLock } from "../../components/useExecutionLock";
import { preventImplicitSubmit } from "../../components/preventImplicitSubmit";
import deliveryStyles from "../deliveries/Deliveries.module.scss";
import formStyles from "../services/ContractPage.module.scss";
import type { Profile } from "./session";
import {
  legalDocuments,
  type LegalDocumentKind,
  type RegistrationConsent,
} from "./legalDocuments";
import styles from "./UserForm.module.scss";

type Props =
  | { mode: "register"; onSave: (profile: Profile) => void }
  | { mode: "settings"; profile: Profile; onSave: (profile: Profile) => void };

type Field = "displayName" | "email" | "password" | "confirmation";
const minimumPasswordLength = 8;

export default function UserForm(props: Props) {
  const { start, pending } = useExecutionLock();
  const [saveError, setSaveError] = useState(false);
  const registering = props.mode === "register";
  const initial = props.mode === "settings" ? props.profile : undefined;
  const [values, setValues] = useState<Record<Field, string>>({
    displayName: initial?.displayName ?? "",
    email: initial?.email ?? "",
    password: "",
    confirmation: "",
  });
  const [emailMismatch, setEmailMismatch] = useState(false);
  const [consent, setConsent] = useState<RegistrationConsent>();
  const [openDocument, setOpenDocument] = useState<{
    kind: LegalDocumentKind;
    trigger: HTMLAnchorElement;
  }>();
  const feedback = useFieldFeedback<Field>();
  const id = useId();
  const profile = {
    displayName: values.displayName.trim(),
    email: values.email.trim(),
  };
  const errors: Record<Field, string> = {
    displayName: profile.displayName ? "" : "表示名を入力してください。",
    email: !profile.email
      ? "メールアドレスを入力してください。"
      : emailMismatch
        ? "メールアドレスの形式を確認してください。"
        : "",
    password: !values.password
      ? "パスワードを入力してください。"
      : values.password.length < minimumPasswordLength
        ? "パスワードは8文字以上で入力してください。"
        : "",
    confirmation: !values.confirmation
      ? "確認用のパスワードを入力してください。"
      : values.confirmation !== values.password
        ? "パスワードが一致していません。"
        : "",
  };
  const fields = [
    ["displayName", "表示名", "nickname"],
    ["email", "メールアドレス", "email"],
    ...(registering
      ? ([
          ["password", "パスワード", "new-password"],
          ["confirmation", "パスワード確認", "new-password"],
        ] as const)
      : []),
  ] as const;
  const valid = fields.every(([field]) => !errors[field]);
  const changed =
    registering ||
    profile.displayName !== initial?.displayName ||
    profile.email !== initial?.email;
  const agreed =
    consent?.terms === legalDocuments.terms.version &&
    consent.privacy === legalDocuments.privacy.version;
  const canSave = valid && changed && (!registering || agreed);

  function documentLink(kind: LegalDocumentKind) {
    return (
      <a
        href={`#registration-${kind}`}
        aria-haspopup="dialog"
        onClick={(event) => {
          event.preventDefault();
          setOpenDocument({ kind, trigger: event.currentTarget });
        }}
      >
        {legalDocuments[kind].title}
      </a>
    );
  }

  return (
    <section
      className={
        registering
          ? `${formStyles.page} ${styles.registration}`
          : formStyles.page
      }
      aria-labelledby={`${id}-title`}
    >
      <div className={deliveryStyles.intro}>
        <h1 id={`${id}-title`}>
          {registering ? "ユーザー登録" : "ユーザー設定"}
        </h1>
      </div>
      <form
        onKeyDown={preventImplicitSubmit}
        className={`${formStyles.form} ${deliveryStyles.card}${registering ? "" : ` ${styles.settings}`}`}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSave || !event.currentTarget.checkValidity()) return;
          const release = start("save");
          if (!release) return;
          try {
            props.onSave(profile);
          } catch {
            release();
            setSaveError(true);
          }
        }}
      >
        {fields.map(([field, label, autoComplete]) => {
          const secret = field === "password" || field === "confirmation";
          const error = feedback.message(field, errors[field]);
          const inputId = `${id}-${field}`;
          const hintId = `${inputId}-hint`;
          const errorId = `${inputId}-error`;
          const description = [field === "password" && hintId, error && errorId]
            .filter(Boolean)
            .join(" ");
          const inputProps = {
            id: inputId,
            autoComplete,
            required: true,
            minLength: field === "password" ? minimumPasswordLength : undefined,
            value: values[field],
            "aria-invalid": Boolean(error) || undefined,
            "aria-describedby": description || undefined,
            onChange: (event) => {
              const { value, validity } = event.currentTarget;
              if (field === "email") setEmailMismatch(validity.typeMismatch);
              feedback.edit(field);
              setValues((current) => ({ ...current, [field]: value }));
            },
            onBlur: () => feedback.blur(field),
          } satisfies ComponentPropsWithoutRef<"input">;
          return (
            <div className={formStyles.field} key={field}>
              <label htmlFor={inputId}>
                {label} <span className={formStyles.required}>必須</span>
              </label>
              {secret ? (
                <PasswordInput {...inputProps} label={label} />
              ) : (
                <input
                  {...inputProps}
                  type={field === "email" ? "email" : "text"}
                />
              )}
              {field === "password" && (
                <p className={styles.hint} id={hintId}>
                  8文字以上
                </p>
              )}
              {error && (
                <p className={formStyles.error} id={errorId} role="alert">
                  {error}
                </p>
              )}
            </div>
          );
        })}
        {registering && (
          <label className={styles.consent}>
            <input
              type="checkbox"
              required
              checked={agreed}
              aria-label="利用規約およびプライバシーポリシーを確認し、同意する"
              onChange={(event) =>
                setConsent(
                  event.currentTarget.checked
                    ? {
                        terms: legalDocuments.terms.version,
                        privacy: legalDocuments.privacy.version,
                      }
                    : undefined,
                )
              }
            />
            <span>
              {documentLink("terms")}および{documentLink("privacy")}
              を確認し、同意する
            </span>
          </label>
        )}
        {!registering && (
          <Link to="/settings/password" className={styles.passwordLink}>
            パスワード変更へ
          </Link>
        )}
        <div className={formStyles.actions}>
          <ButtonLink to={registering ? "/login" : "/home"}>
            キャンセル
          </ButtonLink>
          <Button
            variant="primary"
            type="submit"
            disabled={!canSave || pending.has("save")}
          >
            {registering ? "登録する" : "変更を保存"}
          </Button>
        </div>
        {saveError && <p role="alert">ユーザー情報を保存できませんでした。</p>}
      </form>
      {openDocument && (
        <Dialog
          title={legalDocuments[openDocument.kind].title}
          trigger={openDocument.trigger}
          onClose={() => setOpenDocument(undefined)}
          cancelLabel="閲覧を閉じる"
        >
          <p>
            <strong>プロトタイプ用の仮文書です。</strong>
          </p>
          <p>{legalDocuments[openDocument.kind].description}</p>
        </Dialog>
      )}
    </section>
  );
}

export function PasswordSettings() {
  return (
    <section
      className={formStyles.page}
      aria-labelledby="password-settings-title"
    >
      <div className={deliveryStyles.intro}>
        <h1 id="password-settings-title">パスワード変更</h1>
      </div>
      <div className={deliveryStyles.card}>
        <p className={styles.hint}>
          パスワード変更は認証機能の導入後に利用できます。
        </p>
        <Link to="/settings">ユーザー設定に戻る</Link>
      </div>
    </section>
  );
}
