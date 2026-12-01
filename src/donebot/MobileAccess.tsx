import { useEffect, useState } from "react";
import { RefreshCw, Smartphone } from "lucide-react";
import { api } from "@/state/api";
import { Card } from "@/components/SettingsPrimitives";
import { dtSettingsAuth } from "./i18n/settings-auth";

interface Status { authenticated: boolean; registered: boolean; relay: string; node: string | null; problem: string }
export function DoneBotMobileAccess() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try { const next = await api<Status>("/api/donebot/mobile/status"); if (active) { setStatus(next); setError(""); } }
      catch { if (active) setError(dtSettingsAuth("mobile.statusError")); }
    };
    void refresh(); const timer = setInterval(() => void refresh(), 5_000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  const ready = !error && status?.registered && status.relay === "connected";
  const title = dtSettingsAuth(
    !status
      ? "mobile.checking"
      : !status.authenticated
        ? "mobile.signInFirst"
        : ready
          ? "mobile.ready"
          : status.problem === "unavailable"
            ? "mobile.unavailable"
            : status.problem === "login"
              ? "mobile.signInAgain"
              : "mobile.connecting",
  );
  return <Card title={dtSettingsAuth("mobile.title")} subtitle={dtSettingsAuth("mobile.subtitle")}>
    <div className="flex items-start gap-3" data-phone-pairing="computer">
      <Smartphone size={20} className={ready ? "text-accent" : "text-ink-secondary"} />
      <div className="space-y-2 text-[13px]">
        <p role="status" className="font-medium text-ink">{title}</p>
        <p className="text-ink-secondary">{dtSettingsAuth(ready ? "mobile.keepRunning" : status?.problem === "unavailable" ? "mobile.deployRequired" : "mobile.connectingHint")}</p>
        {error && <p role="alert" className="text-red-500">{error}</p>}
        {!ready && status?.authenticated && !status.problem && <RefreshCw size={14} className="animate-spin text-ink-secondary" />}
      </div>
    </div>
  </Card>;
}
