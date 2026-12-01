import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Loader2, RefreshCw } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { DoneBotAccountState } from "../../shared/donebot";
import type { DoneBotAuthProof, DoneBotAuthSettings, DoneBotEmailDelivery } from "../../shared/donebot-auth";
import brandMark from "../../branding/donebot/donebot-mark-black.svg";
import { api } from "@/state/api";
import { useStore, type ConfigStatus } from "@/state/store";
import { dtSettingsAuth } from "./i18n/settings-auth";
import "./auth.css";

type AuthView = "login" | "register" | "forgot";
const post = <T,>(path: string, body: object) => api<T>(`/api/donebot/${path}`, { method: "POST", body: JSON.stringify(body) });
const errorText = (error: unknown) => error instanceof Error ? error.message : dtSettingsAuth("auth.requestFailed");
const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

function PasswordField({ label, value, onChange, current = false }: { label: string; value: string; onChange(value: string): void; current?: boolean }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const toggleLabel = dtSettingsAuth(visible ? "auth.hideField" : "auth.showField", { label });
  return <label className="db-auth-field" htmlFor={id}>{label}<span className="db-auth-password">
    <input id={id} aria-label={label} required type={visible ? "text" : "password"} autoComplete={current ? "current-password" : "new-password"} minLength={current ? 1 : 6} maxLength={1000} value={value} onChange={event => onChange(event.target.value)} />
    <button type="button" className="db-auth-icon" aria-label={toggleLabel} title={toggleLabel} aria-pressed={visible} onClick={() => setVisible(value => !value)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button>
  </span></label>;
}

export function DoneBotSignIn() {
  const { state, dispatch } = useStore();
  const [view, setView] = useState<AuthView>("login");
  const [settings, setSettings] = useState<DoneBotAuthSettings | null>(null);
  const [settingsError, setSettingsError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [verification, setVerification] = useState("");
  const [invitation, setInvitation] = useState("");
  const [promo, setPromo] = useState("");
  const [totp, setTotp] = useState("");
  const [pending2fa, setPending2fa] = useState(state.config?.donebot?.requires2fa === true);
  const [busy, setBusy] = useState<"submit" | "code" | "cancel" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deadlines, setDeadlines] = useState<Record<string, number>>({});
  const [now, setNow] = useState(Date.now());
  const [agreed, setAgreed] = useState(false);
  const alive = useRef(true);
  const flight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const cleanEmail = email.trim();
  const deliveryKey = `${view}:${cleanEmail.toLowerCase()}`;
  const deadline = deadlines[deliveryKey] ?? 0;
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  const sent = deadlines[deliveryKey] !== undefined;
  const captchaRequired = settings?.turnstile_enabled || settings?.tencent_captcha_enabled || settings?.aliyun_captcha_enabled;
  const documents = settings?.login_agreement_documents ?? [];
  const agreementRequired = settings?.login_agreement_enabled === true && documents.length > 0;
  const registerEnabled = settings?.registration_enabled === true;
  const recoveryEnabled = settings?.password_reset_enabled === true && settings?.email_verify_enabled === true;

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setSettings(null); setSettingsError(false);
    void api<DoneBotAuthSettings>("/api/donebot/settings", { signal: controller.signal }).then(value => {
      if (!controller.signal.aborted) setSettings(value);
    }).catch(() => { if (!controller.signal.aborted) setSettingsError(true); });
    return () => controller.abort();
  }, [attempt]);
  useEffect(() => {
    setNow(Date.now());
    if (deadline <= Date.now()) return;
    const timer = window.setInterval(() => { const time = Date.now(); setNow(time); if (time >= deadline) window.clearInterval(timer); }, 1000);
    return () => window.clearInterval(timer);
  }, [deadline]);
  useEffect(() => { heading.current?.focus(); }, [view, pending2fa]);

  const clearSecrets = () => { setPassword(""); setConfirmation(""); setTotp(""); setVerification(""); setInvitation(""); setPromo(""); };
  const changeView = (next: AuthView) => {
    if (flight.current) return;
    clearSecrets(); setView(next); setError(""); setNotice("");
  };
  const run = async (kind: NonNullable<typeof busy>, action: () => Promise<void>) => {
    if (flight.current) return;
    flight.current = true; setBusy(kind); setError(""); setNotice("");
    try { await action(); }
    catch (error) { if (alive.current) setError(errorText(error)); }
    finally { flight.current = false; if (alive.current) setBusy(null); }
  };
  const challenge = async (): Promise<DoneBotAuthProof> => {
    if (!captchaRequired) return {};
    if (!window.ogb?.donebotAuth) throw new Error(dtSettingsAuth("auth.captchaUnsupported"));
    const result = await window.ogb.donebotAuth.verify();
    if (!result.ok) throw new Error(result.error);
    if (!result.proof) throw new Error(dtSettingsAuth("auth.captchaCancelled"));
    return result.proof;
  };
  const accept = async (account: DoneBotAccountState) => {
    if (!alive.current) return;
    setPending2fa(account.requires2fa === true);
    if (account.authenticated) {
      const config = await api<ConfigStatus>("/api/config");
      if (alive.current) dispatch({ type: "configStatus", config });
    }
  };
  const sendCode = () => void run("code", async () => {
    if (!settings || seconds > 0) return;
    if (!validEmail(cleanEmail)) throw new Error(dtSettingsAuth("auth.invalidEmail"));
    if (view === "forgot" ? !recoveryEnabled : !registerEnabled) throw new Error(dtSettingsAuth("auth.actionUnavailable"));
    const proof = await challenge();
    if (!alive.current) return;
    const result = await post<DoneBotEmailDelivery>(view === "forgot" ? "forgot-password" : "verification", { email: cleanEmail, ...proof });
    if (!alive.current) return;
    const cooldown = Number.isSafeInteger(result.countdown) && result.countdown! >= 0 && result.countdown! <= 3600 ? result.countdown! : 60;
    setNow(Date.now()); setDeadlines(current => ({ ...current, [deliveryKey]: Date.now() + cooldown * 1000 }));
    setNotice(dtSettingsAuth(view === "forgot" ? "auth.resetCodeSent" : "auth.verifyCodeSent"));
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!pending2fa && view === "forgot" && !sent) { sendCode(); return; }
    void run("submit", async () => {
      if (!settings) return;
      if (pending2fa) {
        if (!/^\d{6}$/.test(totp.trim())) throw new Error(dtSettingsAuth("auth.invalidTotp"));
        try { await accept(await post<DoneBotAccountState>("2fa", { totp_code: totp.trim() })); }
        finally { if (alive.current) setTotp(""); }
        return;
      }
      if (!validEmail(cleanEmail)) throw new Error(dtSettingsAuth("auth.invalidEmail"));
      if (view !== "login" && password !== confirmation) throw new Error(dtSettingsAuth("auth.passwordMismatch"));
      if (view !== "login" && password.length < 6) throw new Error(dtSettingsAuth("auth.passwordTooShort"));
      if (view === "forgot") {
        if (!recoveryEnabled || !sent) throw new Error(dtSettingsAuth("auth.requestCodeFirst"));
        if (!/^\d{6}$/.test(verification.trim())) throw new Error(dtSettingsAuth("auth.invalidEmailCode"));
        await post("reset-password", { email: cleanEmail, email_code: verification.trim(), new_password: password });
        if (alive.current) { clearSecrets(); setView("login"); setNotice(dtSettingsAuth("auth.passwordUpdated")); }
        return;
      }
      if (agreementRequired && !agreed) throw new Error(dtSettingsAuth("auth.agreementRequired"));
      if (view === "register") {
        if (!registerEnabled) throw new Error(dtSettingsAuth("auth.registrationClosed"));
        if (settings.email_verify_enabled && !/^\d{6}$/.test(verification.trim())) throw new Error(dtSettingsAuth("auth.invalidEmailCode"));
      }
      const proof = await challenge();
      if (!alive.current) return;
      try {
        await accept(await post<DoneBotAccountState>(view, { email: cleanEmail, password, ...proof,
          ...(view === "register" ? { verify_code: verification.trim(), invitation_code: invitation.trim(), ...(settings.promo_code_enabled ? { promo_code: promo.trim() } : {}) } : {}),
        }));
      } finally { if (alive.current) { setPassword(""); setConfirmation(""); } }
    });
  };
  const backToLogin = () => pending2fa ? void run("cancel", async () => {
    await post("cancel-login", {});
    if (alive.current) { clearSecrets(); setPending2fa(false); setView("login"); }
  }) : changeView("login");
  const title = dtSettingsAuth(
    pending2fa ? "auth.title.verify" : view === "forgot" ? "auth.title.forgot" : view === "register" ? "auth.title.register" : "auth.title.login",
  );
  const totpLabel = dtSettingsAuth("auth.field.totp");
  const emailLabel = dtSettingsAuth("auth.field.email");
  const emailCodeLabel = dtSettingsAuth("auth.field.emailCode");
  const invitationLabel = dtSettingsAuth("auth.field.invitation");

  return <section data-donebot-sign-in className="db-auth" aria-label={dtSettingsAuth("auth.sectionAria")}>
    <aside className="db-auth-brand">
      <div className="db-auth-wordmark"><img src="/app-icon-192.png" alt="" width="42" height="42" /><span>DoneBot</span></div>
      <div className="db-auth-intro"><span className="db-auth-mark" aria-hidden style={{ maskImage: `url("${brandMark}")` }} /><h1>{dtSettingsAuth("auth.brand.headline")}</h1><p>{dtSettingsAuth("auth.brand.tagline")}</p></div>
      <a className="db-auth-site" href="https://donebot.cn" target="_blank" rel="noreferrer">donebot.cn<ArrowRight size={13} aria-hidden /></a>
    </aside>
    <div className="db-auth-form-area"><div className="db-auth-form">
      {!settings ? <div className="db-auth-loading">{settingsError ? <><p role="alert">{dtSettingsAuth("auth.settingsLoadFailed")}</p><button className="db-auth-secondary" type="button" onClick={() => setAttempt(value => value + 1)}><RefreshCw size={16} />{dtSettingsAuth("auth.reload")}</button></> : <p role="status"><Loader2 size={18} className="animate-spin" />{dtSettingsAuth("auth.connecting")}</p>}</div> : <>
        {!pending2fa && view !== "forgot" && <nav className="db-auth-tabs" aria-label={dtSettingsAuth("auth.tabsAria")}><button type="button" aria-current={view === "login" ? "page" : undefined} disabled={Boolean(busy)} onClick={() => changeView("login")}>{dtSettingsAuth("auth.tab.login")}</button>{registerEnabled && <button type="button" aria-current={view === "register" ? "page" : undefined} disabled={Boolean(busy)} onClick={() => changeView("register")}>{dtSettingsAuth("auth.tab.register")}</button>}</nav>}
        {(pending2fa || view === "forgot") && <button type="button" className="db-auth-back" disabled={Boolean(busy)} onClick={backToLogin}><ArrowLeft size={16} />{dtSettingsAuth("auth.backToLogin")}</button>}
        <h2 ref={heading} tabIndex={-1} className="db-auth-title">{title}</h2>
        <p className="db-auth-description">{dtSettingsAuth(pending2fa ? "auth.desc.2fa" : view === "forgot" ? (sent ? "auth.desc.forgotSent" : "auth.desc.forgot") : view === "register" ? "auth.desc.register" : "auth.desc.login")}</p>
        {view === "forgot" && !recoveryEnabled && <p role="status" className="db-auth-hint">{dtSettingsAuth("auth.recoveryDisabled")}</p>}
        <form onSubmit={submit} className="db-auth-fields">
          <fieldset disabled={Boolean(busy)}>
            {pending2fa ? <label className="db-auth-field">{totpLabel}<input aria-label={totpLabel} autoFocus required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" value={totp} onChange={event => setTotp(event.target.value)} maxLength={6} /></label> : <>
              <label className="db-auth-field">{emailLabel}<input aria-label={emailLabel} name="email" required autoComplete="username" type="email" placeholder="you@example.com" maxLength={320} value={email} onChange={event => { setEmail(event.target.value); setVerification(""); setNotice(""); }} /></label>
              {(view === "register" && settings.email_verify_enabled || view === "forgot" && sent) && <label className="db-auth-field">{emailCodeLabel}<span className="db-auth-code"><input aria-label={emailCodeLabel} required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={verification} onChange={event => setVerification(event.target.value)} /><button type="button" className="db-auth-code-send" disabled={!cleanEmail || seconds > 0} onClick={sendCode}>{busy === "code" ? dtSettingsAuth("auth.code.sending") : seconds ? dtSettingsAuth("auth.code.resendIn", { seconds }) : dtSettingsAuth(sent ? "auth.code.resend" : "auth.code.send")}</button></span></label>}
              {(view !== "forgot" || sent) && <PasswordField key={view} label={dtSettingsAuth(view === "forgot" ? "auth.field.newPassword" : "auth.field.password")} value={password} onChange={setPassword} current={view === "login"} />}
              {(view === "register" || view === "forgot" && sent) && <PasswordField label={dtSettingsAuth(view === "forgot" ? "auth.field.confirmNewPassword" : "auth.field.confirmPassword")} value={confirmation} onChange={setConfirmation} />}
              {view === "register" && settings.invitation_code_enabled && <label className="db-auth-field">{invitationLabel}<input aria-label={invitationLabel} required maxLength={100} value={invitation} onChange={event => setInvitation(event.target.value)} autoComplete="off" /></label>}
              {view === "register" && settings.promo_code_enabled && <label className="db-auth-field">{dtSettingsAuth("auth.field.promoOptional")}<input aria-label={dtSettingsAuth("auth.field.promoAria")} maxLength={100} value={promo} onChange={event => setPromo(event.target.value)} autoComplete="off" /></label>}
            </>}
          </fieldset>
          {!pending2fa && view === "register" && Boolean(settings.registration_email_suffix_whitelist?.length) && <p className="db-auth-hint">{dtSettingsAuth("auth.supportedEmails", { domains: settings.registration_email_suffix_whitelist!.join(dtSettingsAuth("auth.listSeparator")) })}</p>}
          {!pending2fa && view !== "forgot" && agreementRequired && <div className="db-auth-agreement"><label><input type="checkbox" checked={agreed} onChange={event => setAgreed(event.target.checked)} disabled={Boolean(busy)} /><span>{dtSettingsAuth("auth.agreementAccept")}</span></label><details><summary>{dtSettingsAuth("auth.agreementView")}</summary>{documents.map(doc => <section key={doc.id}><h3>{doc.title}</h3><pre>{doc.content_md}</pre></section>)}</details></div>}
          {error && <p role="alert" className="db-auth-error">{error}</p>}
          {notice && <p role="status" className="db-auth-notice"><CheckCircle2 size={16} aria-hidden /><span>{notice}</span></p>}
          {!pending2fa && view === "forgot" && !sent ? <button type="submit" className="db-auth-primary" disabled={Boolean(busy) || !cleanEmail || !recoveryEnabled || seconds > 0}>{busy && <Loader2 size={17} className="animate-spin" />}{seconds ? dtSettingsAuth("auth.code.resendIn", { seconds }) : dtSettingsAuth("auth.submit.sendEmailCode")}{!busy && <ArrowRight size={17} />}</button> : <button type="submit" className="db-auth-primary" disabled={Boolean(busy) || !pending2fa && view !== "forgot" && agreementRequired && !agreed}>{busy && <Loader2 size={17} className="animate-spin" />}{dtSettingsAuth(pending2fa ? "auth.submit.verifyAndLogin" : view === "register" ? "auth.title.register" : view === "forgot" ? "auth.submit.saveNewPassword" : "auth.tab.login")}{!busy && <ArrowRight size={17} />}</button>}
        </form>
        <div className="db-auth-actions">
          {!pending2fa && view === "login" && (
            <>
              <button type="button" disabled={Boolean(busy)} onClick={() => changeView("forgot")}>{dtSettingsAuth("auth.action.forgot")}</button>
              {registerEnabled && <button type="button" disabled={Boolean(busy)} onClick={() => changeView("register")}>{dtSettingsAuth("auth.action.register")}</button>}
            </>
          )}
          {!pending2fa && view === "register" && (
            <button type="button" disabled={Boolean(busy)} onClick={() => changeView("login")}>{dtSettingsAuth("auth.action.hasAccount")}</button>
          )}
        </div>
        {!pending2fa && view === "login" && !registerEnabled && <p className="db-auth-hint">{dtSettingsAuth("auth.registrationClosed")}</p>}
      </>}
    </div></div>
  </section>;
}
