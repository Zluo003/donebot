import { useCallback, useEffect, useRef, useState } from "react";
import { dtSettings } from "./i18n/settings";
import { DONEBOT_CLOUD_URL } from "./services";

export function DoneBotCloudSessionEnded() {
  const workspaces = window.ogb?.workspaces;
  const reconnect = workspaces?.reconnectCloud;
  const open = workspaces?.open;
  const returnLocal = workspaces?.returnLocal ?? (open ? () => open("local") : undefined);
  const flight = useRef(false);
  const [connecting, setConnecting] = useState(Boolean(reconnect));
  const [error, setError] = useState("");
  const restore = useCallback(async () => {
    if (!reconnect || flight.current) return;
    flight.current = true; setConnecting(true); setError("");
    try { await reconnect(); }
    catch { setError(dtSettings("cloud.session.connectError")); }
    finally { flight.current = false; setConnecting(false); }
  }, [reconnect]);
  const leave = () => {
    setError("");
    void returnLocal?.().catch(() => setError(dtSettings("cloud.session.returnLocalError")));
  };
  useEffect(() => { void restore(); }, [restore]);
  return <main className="flex min-h-screen items-center justify-center bg-app p-6 text-ink">
    <section className="max-w-md rounded-2xl border border-hairline bg-panel p-8 text-center">
      <h1 className="text-xl font-semibold">{connecting ? dtSettings("cloud.session.reconnectingTitle") : dtSettings("cloud.session.endedTitle")}</h1>
      <p className="mt-3 text-sm text-ink-secondary">{error || (connecting ? dtSettings("cloud.session.reconnectingBody") : dtSettings("cloud.session.endedBody"))}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {returnLocal && <button className="ui-button" onClick={leave}>{dtSettings("cloud.session.returnLocal")}</button>}
        {reconnect ? <button className="ui-button" disabled={connecting} onClick={() => void restore()}>{dtSettings("cloud.session.retryConnect")}</button>
          : !returnLocal && <a className="ui-button inline-flex" href={DONEBOT_CLOUD_URL}>{dtSettings("cloud.session.backToConsole")}</a>}
      </div>
    </section>
  </main>;
}
