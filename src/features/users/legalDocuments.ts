export const legalDocuments = {
  terms: {
    title: "利用規約",
    version: "prototype-1",
    description:
      "SUBNITYは、配送予定や契約情報を確認するためのプロトタイプです。この画面では登録の流れを試せます。",
  },
  privacy: {
    title: "プライバシーポリシー",
    version: "prototype-1",
    description:
      "このプロトタイプの登録では、表示名とメールアドレスをセッション中だけ使用します。入力したパスワードは登録情報に保存されません。",
  },
} as const;

export type LegalDocumentKind = keyof typeof legalDocuments;

export interface RegistrationConsent {
  terms: string;
  privacy: string;
}
