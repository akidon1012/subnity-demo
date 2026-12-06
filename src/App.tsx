import { useLayoutEffect, useRef, useState } from "react";
import { useExecutionLock } from "./components/useExecutionLock";
import { preventImplicitSubmit } from "./components/preventImplicitSubmit";
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  Route,
  Routes,
  useLocation,
  useMatch,
  useNavigate,
} from "react-router";
import styles from "./App.module.scss";
import BrandLogo from "./components/BrandLogo";
import Button from "./components/Button";
import PrototypeNotice from "./components/PrototypeNotice";
import deliveryStyles from "./features/deliveries/Deliveries.module.scss";
import { undoChange } from "./features/deliveries/history";
import DeliveryHome from "./features/deliveries/DeliveryHome";
import { demoGroupId } from "./features/deliveries/demo";
import { useDeliverySession } from "./features/deliveries/useDeliverySession";
import ServiceList from "./features/services/ServiceList";
import ContractPage from "./features/services/ContractPage";
import type { AppSession } from "./features/services/contracts";
import UserForm, { PasswordSettings } from "./features/users/UserForm";
import { createUserSession, type UserSession } from "./features/users/session";

function demoSession(email = "demo@example.com") {
  return createUserSession({ displayName: "デモユーザー", email }, demoGroupId);
}

function Login({
  onLogin,
  onTryDemo,
}: {
  onLogin: (email: string) => void;
  onTryDemo: () => void;
}) {
  const { start, pending } = useExecutionLock(true);
  return (
    <main className={styles.login}>
      <div className={styles.loginCard}>
        <h1>ログイン</h1>
        <p>
          ログイン画面を試す場合は、架空のメールアドレスとパスワードを入力してください。
        </p>
        <Button className={styles.demoEntry} onClick={onTryDemo}>
          サンプルデータで試す
        </Button>
        <form
          onKeyDown={preventImplicitSubmit}
          onSubmit={(event) => {
            event.preventDefault();
            const email = new FormData(event.currentTarget).get("email");
            if (typeof email === "string" && email.trim() && start("login"))
              onLogin(email.trim());
          }}
        >
          <label htmlFor="demo-email">メールアドレス</label>
          <input
            id="demo-email"
            name="email"
            type="email"
            placeholder="demo@example.com"
            required
          />
          <label htmlFor="demo-password">パスワード</label>
          <input id="demo-password" type="password" required />
          <Button
            type="submit"
            variant="primary"
            disabled={pending.has("login")}
          >
            ログイン
          </Button>
        </form>
        <Link className={styles.registerLink} to="/register">
          新規ユーザー登録
        </Link>
      </div>
    </main>
  );
}

function AppHeader({ onLogout }: { onLogout?: () => void }) {
  const { start, pending } = useExecutionLock(true);
  const accountActive = useMatch("/settings/*");
  const location = useLocation();
  const headerRef = useRef<HTMLElement>(null);
  const accountMenu = useRef<HTMLDetailsElement>(null);

  function closeAccountMenu() {
    if (accountMenu.current) accountMenu.current.open = false;
  }

  useLayoutEffect(() => {
    closeAccountMenu();
  }, [location]);

  useLayoutEffect(() => {
    function dismissOutside(event: PointerEvent) {
      const menu = accountMenu.current;
      if (
        menu?.open &&
        event.target instanceof Node &&
        !menu.contains(event.target)
      ) {
        menu.open = false;
      }
    }
    function dismissOnEscape(event: KeyboardEvent) {
      const menu = accountMenu.current;
      if (event.key !== "Escape" || !menu?.open || event.defaultPrevented)
        return;
      menu.open = false;
      menu.querySelector("summary")?.focus({ preventScroll: true });
    }
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, []);
  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const root = document.documentElement;
    const updateHeight = () => {
      root.style.setProperty(
        "--app-header-height",
        `${header.getBoundingClientRect().height}px`,
      );
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--app-header-height");
    };
  }, []);

  return (
    <header className={styles.header} ref={headerRef}>
      <div className={styles.headerInner}>
        <div className={styles.headerBrand}>
          <BrandLogo />
        </div>
        {onLogout && (
          <nav aria-label="メインメニュー" className={styles.nav}>
            <NavLink
              className={styles.navItem}
              to="/home"
              end
              onClick={closeAccountMenu}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M7 3v4m10-4v4M3 10h18M8 14h.01m4 0h.01m4 0h.01M8 17h.01m4 0h.01m4 0h.01" />
              </svg>
              <span>配送予定</span>
            </NavLink>
            <NavLink
              className={styles.navItem}
              to="/services"
              onClick={closeAccountMenu}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 18V6a2 2 0 0 1 2-2h4l2 3h6a2 2 0 0 1 2 2v2M3 18l2.5-5.8A2 2 0 0 1 7.3 11H20a1 1 0 0 1 .9 1.4l-2.7 6.4A2 2 0 0 1 16.4 20H5a2 2 0 0 1-2-2Z" />
              </svg>
              <span>利用サービス</span>
            </NavLink>
            <details className={styles.menu} ref={accountMenu}>
              <summary
                className={styles.navItem}
                aria-current={accountActive ? "true" : undefined}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="7" r="3.5" />
                  <path d="M3.5 20.5a8.5 8.5 0 0 1 17 0" />
                </svg>
                <span>アカウント</span>
              </summary>
              <div className={styles.menuPanel}>
                <NavLink to="/settings" onClick={closeAccountMenu}>
                  ユーザー設定
                </NavLink>
                <button
                  type="button"
                  disabled={pending.has("logout")}
                  onClick={() => {
                    if (start("logout")) {
                      closeAccountMenu();
                      onLogout();
                    }
                  }}
                >
                  ログアウト
                </button>
              </div>
            </details>
          </nav>
        )}
      </div>
    </header>
  );
}

function AppLayout({ activeGroupId }: { activeGroupId: string }) {
  const { start, pending } = useExecutionLock(true);
  const deliveryHome = useMatch("/home");
  const isDemo = activeGroupId === demoGroupId;
  const deliverySession = useDeliverySession(isDemo);
  const { notice, state, setState } = deliverySession;
  const errorNotice = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = errorNotice.current;
    if (!state.error || !element) return;
    const root = document.documentElement;
    const measure = () => {
      root.style.setProperty(
        "--app-error-offset",
        `calc(${element.getBoundingClientRect().height}px + var(--error-notice-gap))`,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--app-error-offset");
    };
  }, [state.error]);
  const session: AppSession = {
    ...deliverySession,
    activeGroupId,
  };
  return (
    <main
      className={
        deliveryHome ? `${styles.main} ${styles.deliveryMain}` : styles.main
      }
    >
      <Outlet context={session} />
      <div
        ref={errorNotice}
        className={state.error ? styles.errorNotice : undefined}
        data-error-notice={state.error ? "" : undefined}
      >
        <div role="alert" className={styles.errorMessage}>
          {state.error && (
            <>
              <p>
                <strong>操作を完了できませんでした</strong>
              </p>
              <p>{state.error}</p>
            </>
          )}
        </div>
        {state.error && (
          <button
            type="button"
            aria-label="エラー通知を閉じる"
            onClick={() =>
              setState((current) => ({ ...current, error: undefined }))
            }
          >
            ×
          </button>
        )}
      </div>
      <div className={deliveryStyles.snackbarArea}>
        <div
          role="status"
          className={notice ? deliveryStyles.snackbar : undefined}
        >
          {notice && (
            <>
              <span>{notice.message}</span>
              <button
                key={notice.id}
                type="button"
                disabled={pending.has(String(notice.id))}
                onClick={(event) => {
                  // A multi-click can land on the previous Undo notice after it replaces this one.
                  if (event.detail > 1) return;
                  if (!start(String(notice.id))) return;
                  const timestamp = event.timeStamp;
                  const now = Date.now();
                  setState((current) =>
                    undoChange(current, notice.id, timestamp, now),
                  );
                }}
              >
                元に戻す
              </button>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

export default function App() {
  const { pathname } = useLocation();
  const [session, setSession] = useState<UserSession | undefined>(() =>
    /^\/(login|register)\/?$/i.test(pathname) ? undefined : demoSession(),
  );
  const navigate = useNavigate();
  function logout() {
    setSession(undefined);
    void navigate("/login", { replace: true });
  }
  return (
    <>
      <AppHeader onLogout={session ? logout : undefined} />
      <PrototypeNotice />
      <Routes>
        <Route
          path="/"
          element={<Navigate to={session ? "/home" : "/login"} replace />}
        />
        <Route
          path="/login"
          element={
            session ? (
              <Navigate to="/home" replace />
            ) : (
              <Login
                onLogin={(email) => setSession(demoSession(email))}
                onTryDemo={() => setSession(demoSession())}
              />
            )
          }
        />
        <Route
          path="/register"
          element={
            session ? (
              <Navigate to="/home" replace />
            ) : (
              <main className={styles.main}>
                <UserForm
                  mode="register"
                  onSave={(profile) =>
                    setSession(createUserSession(profile, crypto.randomUUID()))
                  }
                />
              </main>
            )
          }
        />
        <Route
          element={
            session ? (
              <AppLayout
                key={session.activeGroupId}
                activeGroupId={session.activeGroupId}
              />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        >
          <Route path="/home" element={<DeliveryHome />} />
          <Route path="/services" element={<ServiceList />} />
          <Route path="/services/new" element={<ContractPage />} />
          <Route path="/services/:contractId/edit" element={<ContractPage />} />
          <Route
            path="/settings"
            element={
              session && (
                <UserForm
                  mode="settings"
                  profile={session.user}
                  onSave={(profile) => {
                    setSession(
                      (current) =>
                        current && {
                          ...current,
                          user: { ...current.user, ...profile },
                        },
                    );
                    void navigate("/home");
                  }}
                />
              )
            }
          />
          <Route path="/settings/password" element={<PasswordSettings />} />
        </Route>
      </Routes>
    </>
  );
}
