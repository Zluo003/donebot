import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Store,
  X,
} from "lucide-react";
import type {
  McpMarketField,
  McpMarketInstalledInstance,
  McpMarketItemDetailResponse,
  McpMarketMode,
  McpMarketProbeDiagnostic,
} from "../../shared/donebot-mcp-market";
import { openExternalLink } from "@/lib/app-links";
import { cn } from "@/lib/cn";
import { useStore } from "@/state/store";
import { formatInstanceDisplayName, mcpMarketApi, runtimeModeLabel } from "./mcp-market-api";
import { dtMcpMarket } from "./i18n/mcp-market";
import { dtMcpMarketConnect, type McpMarketConnectMessageKey } from "./i18n/mcp-market-connect";
import { McpConnectAuthorizeStep, McpConnectDoneStep, McpConnectProbeStep } from "./McpMarketConnectSteps";
import { isEphemeralTokenValue, McpMarketAuthWidget } from "./McpMarketAuthWidgets";
import { useNativeModalDialog } from "./mcp-market-dialog";
import { resolveDefaultMcpBotSelection, sameMcpBotSelection } from "./mcp-market-bot-scope";
import { McpMarketIcon } from "./McpMarketIcon";
import "./mcp-market.css";

type WizardStep = "credentials" | "probe" | "authorize" | "done";

const STEPS: ReadonlyArray<{ key: Exclude<WizardStep, "done">; num: number; labelKey: McpMarketConnectMessageKey }> = [
  { key: "credentials", num: 1, labelKey: "connect.stepCredentials" },
  { key: "probe", num: 2, labelKey: "connect.stepProbe" },
  { key: "authorize", num: 3, labelKey: "connect.stepAuthorize" },
];

function pickInitialMode(
  modes: McpMarketMode[],
  editingInstance?: McpMarketInstalledInstance | null,
): string {
  if (editingInstance && modes.some((m) => m.id === editingInstance.modeId)) {
    return editingInstance.modeId;
  }
  return modes.find((m) => m.recommended)?.id ?? modes[0]?.id ?? "";
}

function buildInitialFields(
  mode: McpMarketMode | undefined,
  editingInstance?: McpMarketInstalledInstance | null,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!mode) return out;
  for (const field of mode.fields) {
    if (field.secret) {
      out[field.key] = "";
    } else if (editingInstance && typeof editingInstance.publicFields[field.key] === "string") {
      out[field.key] = editingInstance.publicFields[field.key]!;
    } else {
      out[field.key] = field.default ?? "";
    }
  }
  return out;
}

function validateField(
  field: McpMarketField,
  rawValue: string,
  hasSavedSecret: boolean,
): string {
  const value = rawValue.trim();
  if (field.required && !value && !(field.secret && hasSavedSecret)) {
    return dtMcpMarketConnect("connect.validateRequired", { label: field.label });
  }
  if (value && field.input_type === "url") {
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return dtMcpMarketConnect("connect.validateUrlProtocol");
      }
    } catch {
      return dtMcpMarketConnect("connect.validateUrlFormat");
    }
  }
  return "";
}

export function McpMarketConnectModal({
  slug,
  initialDetail,
  editingInstance,
  onClose,
  onCompleted,
  onGoInstalled,
  onChanged,
}: {
  slug: string;
  initialDetail?: McpMarketItemDetailResponse | null;
  editingInstance?: McpMarketInstalledInstance | null;
  onClose: () => void;
  onCompleted: (instance: McpMarketInstalledInstance) => void;
  onGoInstalled: () => void;
  onChanged?: () => void;
}) {
  const { state } = useStore();
  const titleId = useId();
  const aliasId = useId();
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const [detail, setDetail] = useState<McpMarketItemDetailResponse | null>(initialDetail ?? null);
  const [loadingDetail, setLoadingDetail] = useState(!initialDetail);
  const [loadError, setLoadError] = useState("");

  const [step, setStep] = useState<WizardStep>("credentials");
  const [modeId, setModeId] = useState<string>(() =>
    pickInitialMode(initialDetail?.item.modes ?? [], editingInstance),
  );
  const [alias, setAlias] = useState<string>(editingInstance?.alias ?? "");
  const [fields, setFields] = useState<Record<string, string>>(() => {
    const modes = initialDetail?.item.modes ?? [];
    const selected = modes.find((m) => m.id === pickInitialMode(modes, editingInstance));
    return buildInitialFields(selected, editingInstance);
  });
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [touchedKeys, setTouchedKeys] = useState<Record<string, boolean>>({});

  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<McpMarketProbeDiagnostic | null>(null);
  const [probeError, setProbeError] = useState("");
  const [rolledBack, setRolledBack] = useState(false);
  const [stagedServerName, setStagedServerName] = useState<string | null>(
    editingInstance?.serverName ?? null,
  );
  const [stagedInstance, setStagedInstance] = useState<McpMarketInstalledInstance | null>(
    editingInstance ?? null,
  );

  const botSelectionTouchedRef = useRef(false);
  const [botSelection, setBotSelection] = useState(() =>
    resolveDefaultMcpBotSelection(state.bots ?? [], initialDetail?.item, editingInstance),
  );
  const { botScope, selectedBotIds } = botSelection;
  const [riskAck, setRiskAck] = useState(false);
  const [savingAuth, setSavingAuth] = useState(false);
  const [authError, setAuthError] = useState("");
  const [copiedIp, setCopiedIp] = useState(false);

  const busy = probing || savingAuth;
  const { dialogRef, closedByProps } = useNativeModalDialog({
    open: true,
    busy,
    onClose,
  });

  useEffect(() => {
    if (initialDetail) return;
    let alive = true;
    setLoadingDetail(true);
    setLoadError("");
    mcpMarketApi
      .getItem(slug)
      .then((res) => {
        if (!alive) return;
        setDetail(res);
        const nextModeId = pickInitialMode(res.item.modes, editingInstance);
        setModeId(nextModeId);
        const nextMode = res.item.modes.find((m) => m.id === nextModeId);
        setFields(buildInitialFields(nextMode, editingInstance));
      })
      .catch((cause) => {
        if (alive) {
          setLoadError(cause instanceof Error ? cause.message : dtMcpMarketConnect("connect.loadError"));
        }
      })
      .finally(() => {
        if (alive) setLoadingDetail(false);
      });
    return () => {
      alive = false;
    };
  }, [slug, initialDetail, editingInstance]);

  useEffect(() => {
    stepHeadingRef.current?.focus();
  }, [step]);

  const item = detail?.item;
  const envHint = detail?.environmentHint;
  const activeMode = useMemo(
    () => item?.modes.find((m) => m.id === modeId) ?? item?.modes[0],
    [item, modeId],
  );
  const visibleBots = useMemo(
    () => (state.bots ?? []).filter((b) => !b.hidden),
    [state.bots],
  );

  useEffect(() => {
    if (editingInstance || botSelectionTouchedRef.current || step === "done") return;
    const next = resolveDefaultMcpBotSelection(visibleBots, item, editingInstance);
    setBotSelection((prev) => (sameMcpBotSelection(prev, next) ? prev : next));
  }, [editingInstance, item, visibleBots, step]);
  const fundsTools = useMemo(
    () => (item?.tools ?? []).filter((t) => t.risk_level === "L2_FUNDS"),
    [item],
  );
  const hasFundsRisk = Boolean(
    item && (item.max_risk_level === "L2_FUNDS" || fundsTools.length > 0),
  );

  const savedSecretKeys = useMemo(() => {
    const source = stagedInstance ?? editingInstance;
    return new Set(source?.secretKeys ?? []);
  }, [stagedInstance, editingInstance]);

  const handleModeChange = (nextModeId: string) => {
    if (nextModeId === modeId || !item) return;
    setModeId(nextModeId);
    const nextMode = item.modes.find((m) => m.id === nextModeId);
    setFields((prev) => {
      const defaults = buildInitialFields(nextMode, editingInstance);
      const merged: Record<string, string> = { ...defaults };
      for (const f of nextMode?.fields ?? []) {
        if (prev[f.key]) merged[f.key] = prev[f.key]!;
      }
      return merged;
    });
    setFieldErrors({});
    setTouchedKeys({});
  };

  const buildSubmittedFields = useCallback((): Record<string, string> => {
    const payload: Record<string, string> = {};
    for (const field of activeMode?.fields ?? []) {
      const value = (fields[field.key] ?? "").trim();
      if (field.secret && !value && savedSecretKeys.has(field.key)) {
        continue;
      }
      if (value || !field.secret) {
        payload[field.key] = value;
      }
    }
    return payload;
  }, [activeMode, fields, savedSecretKeys]);

  const runProbe = useCallback(async () => {
    if (!item || !activeMode) return;
    setProbing(true);
    setProbeError("");
    setProbeResult(null);
    setRolledBack(false);
    try {
      const submittedFields = buildSubmittedFields();
      const trimmedAlias = item.supports_multi_instance ? alias.trim() || undefined : undefined;
      if (stagedServerName) {
        const res = await mcpMarketApi.update(stagedServerName, {
          alias: trimmedAlias,
          modeId: activeMode.id,
          fields: submittedFields,
          enabled: editingInstance ? editingInstance.enabled : false,
          retest: true,
        });
        setStagedInstance(res.instance);
        setProbeResult(
          res.probe ?? {
            ok: res.ok,
            code: res.ok ? "ok" : "unknown",
            title: dtMcpMarketConnect(res.ok ? "connect.probeOkTitle" : "connect.probeFailTitle"),
            message: dtMcpMarketConnect(res.ok ? "connect.probeOkFallback" : "connect.probeFailFallback"),
            suggestions: [],
            probedAt: Date.now(),
          },
        );
        onChanged?.();
      } else {
        const res = await mcpMarketApi.install({
          slug: item.slug,
          modeId: activeMode.id,
          alias: trimmedAlias,
          fields: submittedFields,
          botIds: [],
          rollbackOnFail: true,
          enableOnSuccess: false,
        });
        setProbeResult(res.probe);
        setRolledBack(Boolean(res.rolledBack));
        if (res.ok && res.serverName) {
          setStagedServerName(res.serverName);
          if (res.instance) setStagedInstance(res.instance);
          onChanged?.();
        }
      }
    } catch (cause) {
      setProbeError(cause instanceof Error ? cause.message : dtMcpMarketConnect("connect.probeRequestError"));
    } finally {
      setProbing(false);
    }
  }, [item, activeMode, buildSubmittedFields, alias, stagedServerName, editingInstance, onChanged]);

  const handleStep1Submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeMode) return;
    const errors: Record<string, string> = {};
    let firstInvalidKey: string | null = null;
    for (const field of activeMode.fields) {
      const err = validateField(field, fields[field.key] ?? "", savedSecretKeys.has(field.key));
      if (err) {
        errors[field.key] = err;
        if (!firstInvalidKey) firstInvalidKey = field.key;
      }
    }
    setFieldErrors(errors);
    if (firstInvalidKey) {
      inputRefs.current[firstInvalidKey]?.focus();
      return;
    }
    setStep("probe");
    void runProbe();
  };

  const handleToggleBot = (botId: string) => {
    botSelectionTouchedRef.current = true;
    setBotSelection((prev) => ({
      ...prev,
      selectedBotIds: prev.selectedBotIds.includes(botId)
        ? prev.selectedBotIds.filter((id) => id !== botId)
        : [...prev.selectedBotIds, botId],
    }));
    setAuthError("");
  };

  const handleFinishAuthorization = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!item || !stagedServerName) return;
    if (botScope === "selected" && selectedBotIds.length === 0) {
      setAuthError(dtMcpMarketConnect("connect.authSelectBotError"));
      return;
    }
    if (hasFundsRisk && !riskAck) {
      setAuthError(dtMcpMarketConnect("connect.authFundsAckError"));
      return;
    }
    setSavingAuth(true);
    setAuthError("");
    try {
      const trimmedAlias = item.supports_multi_instance ? alias.trim() || undefined : undefined;
      const res = await mcpMarketApi.update(stagedServerName, {
        alias: trimmedAlias,
        botIds: botScope === "all" ? "all" : selectedBotIds,
        enabled: true,
        retest: false,
        acknowledgeHighRisk: hasFundsRisk ? true : undefined,
      });
      setStagedInstance(res.instance);
      onCompleted(res.instance);
      setStep("done");
    } catch (cause) {
      setAuthError(cause instanceof Error ? cause.message : dtMcpMarketConnect("connect.authSaveError"));
    } finally {
      setSavingAuth(false);
    }
  };

  const copyOutboundIp = async (ip: string) => {
    try {
      await navigator.clipboard?.writeText(ip);
      setCopiedIp(true);
      setTimeout(() => setCopiedIp(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const currentStepIdx = step === "credentials" ? 0 : step === "probe" ? 1 : 2;
  const isEditing = Boolean(editingInstance);

  return (
    <dialog
      ref={dialogRef}
      {...closedByProps}
      aria-labelledby={titleId}
      data-mcp-connect-modal=""
      className="mcp-market-dialog w-[calc(100vw-2rem)] max-w-xl"
    >
      <div className="flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-2xl border border-hairline bg-panel text-ink shadow-2xl">
        <header className="border-b border-hairline px-5 py-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <McpMarketIcon
                iconKey={item?.icon_key ?? editingInstance?.iconKey}
                iconUrl={item?.icon_url ?? editingInstance?.iconUrl}
                slug={item?.slug ?? slug}
                name={item?.name ?? editingInstance?.name ?? slug}
                size={40}
              />
              <div className="min-w-0">
                <h1 id={titleId} className="truncate text-[16px] font-semibold text-ink">
                  {isEditing
                    ? dtMcpMarketConnect("connect.titleEdit", { name: formatInstanceDisplayName(item?.name ?? editingInstance!.name, editingInstance!.alias) })
                    : dtMcpMarketConnect("connect.titleNew", { name: item?.name || slug })}
                </h1>
                <p className="mt-0.5 flex items-center gap-1 text-[12px] text-ink-secondary">
                  <Lock size={11} className="text-success" aria-hidden="true" />
                  {dtMcpMarketConnect("connect.vaultSubtitle")}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              aria-label={dtMcpMarket("common.close")}
              className="rounded-lg p-1.5 text-ink-secondary transition-colors hover:bg-raised hover:text-ink disabled:opacity-40"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          {step !== "done" && (
            <nav aria-label={dtMcpMarketConnect("connect.wizardNavAria")}>
              <ol className="grid grid-cols-3 gap-2">
                {STEPS.map((entry, idx) => {
                  const active = step === entry.key;
                  const completed = idx < currentStepIdx;
                  return (
                    <li
                      key={entry.key}
                      aria-current={active ? "step" : undefined}
                      className={cn(
                        "flex items-center gap-2 rounded-xl border px-3 py-2 text-[12px] font-medium transition-colors",
                        active
                          ? "border-accent/60 bg-accent/10 text-ink"
                          : completed
                            ? "border-success/35 bg-success/10 text-success"
                            : "border-hairline/70 bg-card/60 text-ink-tertiary",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
                          active
                            ? "bg-accent text-white"
                            : completed
                              ? "bg-success text-[var(--color-success-ink)]"
                              : "bg-raised text-ink-secondary",
                        )}
                      >
                        {completed ? <Check size={12} aria-hidden="true" /> : entry.num}
                      </span>
                      <span className="truncate">{dtMcpMarketConnect(entry.labelKey)}</span>
                    </li>
                  );
                })}
              </ol>
            </nav>
          )}
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loadingDetail ? (
            <div className="flex items-center justify-center gap-2 py-14 text-[13px] text-ink-secondary">
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              {dtMcpMarketConnect("connect.loadingForm")}
            </div>
          ) : loadError || !item ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-danger/10 p-4 text-[13px] text-danger"
            >
              <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{loadError || dtMcpMarketConnect("connect.notFound")}</span>
            </div>
          ) : step === "credentials" ? (
            <form
              id="mcp-connect-step1-form"
              onSubmit={handleStep1Submit}
              noValidate
              className="space-y-4"
            >
              <h2
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-[14px] font-semibold text-ink outline-none"
              >
                {dtMcpMarketConnect("connect.step1Heading")}
              </h2>

              {item.modes.length > 1 && (
                <fieldset className="space-y-2">
                  <legend className="text-[12px] font-medium text-ink-secondary">
                    {dtMcpMarketConnect("connect.modeLegend")}
                  </legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {item.modes.map((mode) => {
                      const selected = mode.id === activeMode?.id;
                      return (
                        <label
                          key={mode.id}
                          className={cn(
                            "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors",
                            selected
                              ? "border-accent bg-accent/8"
                              : "border-hairline bg-card hover:bg-raised/60",
                          )}
                        >
                          <input
                            type="radio"
                            name="mcp-connect-mode"
                            value={mode.id}
                            checked={selected}
                            onChange={() => handleModeChange(mode.id)}
                            className="mt-0.5 accent-[var(--color-accent)]"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[13px] font-medium text-ink">{mode.label}</span>
                              {mode.recommended && (
                                <span className="rounded bg-success/14 px-1.5 py-0.5 text-[10px] font-medium text-success">
                                  {dtMcpMarket("common.recommended")}
                                </span>
                              )}
                            </div>
                            {mode.description && (
                              <p className="text-[11px] leading-relaxed text-ink-secondary">
                                {mode.description}
                              </p>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              {item.supports_multi_instance && (
                <div className="space-y-1.5 rounded-xl border border-hairline/80 bg-card/70 p-3.5">
                  <label
                    htmlFor={aliasId}
                    className="flex items-center gap-1.5 text-[13px] font-medium text-ink"
                  >
                    <Store size={13} className="text-accent" aria-hidden="true" />
                    {dtMcpMarketConnect("connect.aliasLabel")}
                    <span className="text-[11px] font-normal text-ink-tertiary">{dtMcpMarketConnect("connect.aliasOptional")}</span>
                  </label>
                  <input
                    id={aliasId}
                    name="alias"
                    type="text"
                    value={alias}
                    onChange={(e) => setAlias(e.target.value)}
                    placeholder={dtMcpMarketConnect("connect.aliasPlaceholder")}
                    className="mcp-field-input w-full rounded-xl border border-hairline bg-inset px-3 py-2 text-[13px] text-ink placeholder:text-ink-tertiary"
                  />
                  <p className="text-[11px] text-ink-secondary">
                    {dtMcpMarketConnect("connect.aliasHint")}
                  </p>
                </div>
              )}

              <McpMarketAuthWidget
                slug={item.slug}
                modeId={activeMode?.id}
                fields={fields}
                savedSecretKeys={savedSecretKeys}
                stagedServerName={stagedServerName}
                onFieldChange={(key, nextVal) => {
                  setFields((prev) => ({ ...prev, [key]: nextVal }));
                  setFieldErrors((prev) => {
                    if (!prev[key]) return prev;
                    const next = { ...prev };
                    delete next[key];
                    return next;
                  });
                }}
              />

              <div className="space-y-3.5">
                {(activeMode?.fields ?? []).length === 0 ? (
                  <div className="flex items-start gap-2.5 rounded-xl border border-success/25 bg-success/8 px-3.5 py-3 text-[12px] leading-relaxed text-ink">
                    <ShieldCheck size={16} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
                    <div className="space-y-0.5">
                      <div className="font-medium text-ink">{dtMcpMarketConnect("connect.noKeyTitle")}</div>
                      <p className="text-ink-secondary">
                        {dtMcpMarketConnect("connect.noKeyBody")}
                      </p>
                    </div>
                  </div>
                ) : (activeMode?.fields ?? []).map((field, index) => {
                  const inputId = `${titleId}-field-${field.key}`;
                  const helpId = `${inputId}-help`;
                  const errorId = `${inputId}-error`;
                  const hasSaved = field.secret && savedSecretKeys.has(field.key);
                  const isSecretInput = field.secret || field.input_type === "password";
                  const revealed = Boolean(revealedKeys[field.key]);
                  const errorText = fieldErrors[field.key] ?? "";
                  const value = fields[field.key] ?? "";
                  const describedBy = [
                    field.help_text ? helpId : "",
                    errorText ? errorId : "",
                  ]
                    .filter(Boolean)
                    .join(" ");

                  return (
                    <div key={field.key} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor={inputId}
                          className="text-[13px] font-medium text-ink"
                        >
                          {field.label}
                          {field.required && !hasSaved && (
                            <span aria-hidden="true" className="ml-1 text-danger">
                              *
                            </span>
                          )}
                          {!field.required && (
                            <span className="ml-1.5 text-[11px] font-normal text-ink-tertiary">
                              {dtMcpMarket("common.optional")}
                            </span>
                          )}
                        </label>
                        {isEphemeralTokenValue(value) ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-success/12 px-2 py-0.5 text-[11px] font-medium text-success">
                            <ShieldCheck size={11} aria-hidden="true" />
                            {dtMcpMarketConnect("connect.autoFilledBadge")}
                          </span>
                        ) : hasSaved && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-success/12 px-2 py-0.5 text-[11px] font-medium text-success">
                            <ShieldCheck size={11} aria-hidden="true" />
                            {dtMcpMarketConnect("connect.savedInVaultBadge")}
                          </span>
                        )}
                      </div>

                      {field.help_text && (
                        <p id={helpId} className="text-[12px] leading-relaxed text-ink-secondary">
                          {field.help_text}
                        </p>
                      )}

                      <div className="relative">
                        <input
                          ref={(node) => {
                            inputRefs.current[field.key] = node;
                          }}
                          id={inputId}
                          name={field.key}
                          type={
                            isSecretInput
                              ? revealed
                                ? "text"
                                : "password"
                              : field.input_type === "url"
                                ? "url"
                                : "text"
                          }
                          required={field.required && !hasSaved}
                          autoFocus={index === 0 && !item.supports_multi_instance}
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          value={value}
                          placeholder={
                            hasSaved
                              ? dtMcpMarketConnect("connect.savedSecretPlaceholder")
                              : field.placeholder || dtMcpMarketConnect("connect.fieldPlaceholder", { label: field.label })
                          }
                          aria-invalid={errorText ? "true" : "false"}
                          aria-describedby={describedBy || undefined}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setFields((prev) => ({ ...prev, [field.key]: nextVal }));
                            if (fieldErrors[field.key]) {
                              setFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next[field.key];
                                return next;
                              });
                            }
                          }}
                          onBlur={() => {
                            setTouchedKeys((prev) => ({ ...prev, [field.key]: true }));
                            const err = validateField(field, fields[field.key] ?? "", hasSaved);
                            if (err && (touchedKeys[field.key] || (fields[field.key] ?? "").length > 0)) {
                              setFieldErrors((prev) => ({ ...prev, [field.key]: err }));
                            }
                          }}
                          className={cn(
                            "mcp-field-input w-full rounded-xl border border-hairline bg-inset px-3 py-2 text-[13px] text-ink placeholder:text-ink-tertiary",
                            isSecretInput && "pr-10 font-mono",
                          )}
                        />
                        {isSecretInput && (
                          <button
                            type="button"
                            aria-pressed={revealed}
                            aria-label={dtMcpMarketConnect(revealed ? "connect.hideSecretAria" : "connect.showSecretAria", { label: field.label })}
                            onClick={() =>
                              setRevealedKeys((prev) => ({
                                ...prev,
                                [field.key]: !prev[field.key],
                              }))
                            }
                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-ink-secondary hover:bg-raised hover:text-ink"
                          >
                            {revealed ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                          </button>
                        )}
                      </div>

                      {errorText && (
                        <p
                          id={errorId}
                          role="alert"
                          className="flex items-center gap-1 text-[12px] text-danger"
                        >
                          <AlertCircle size={13} className="shrink-0" aria-hidden="true" />
                          <span>{errorText}</span>
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {(item.setup_steps.length > 0 || item.console_url || item.requires_ip_whitelist) && (
                <details className="group rounded-xl border border-hairline/80 bg-card/70">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-[12px] font-medium text-ink [&::-webkit-details-marker]:hidden">
                    <span>
                      {(activeMode?.fields ?? []).length === 0
                        ? dtMcpMarketConnect("connect.guideSummaryNoKey")
                        : dtMcpMarketConnect("connect.guideSummaryWithKey")}
                    </span>
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      className="shrink-0 text-ink-secondary transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <div className="space-y-3 border-t border-hairline/70 px-3.5 py-3 text-[12px]">
                    {item.console_url && (
                      <button
                        type="button"
                        onClick={() => void openExternalLink(item.console_url!)}
                        className="inline-flex items-center gap-1 rounded-lg bg-accent/12 px-2.5 py-1 font-medium text-accent-text hover:bg-accent/20"
                      >
                        {dtMcpMarket("common.goConsole")}
                        <ExternalLink size={12} aria-hidden="true" />
                      </button>
                    )}
                    {item.requires_ip_whitelist && (
                      <div className="rounded-lg border border-warning/35 bg-warning/10 p-2.5 space-y-1">
                        <div className="font-medium text-warning">
                          {dtMcpMarketConnect("connect.ipWhitelistNotice")}
                        </div>
                        {item.ip_whitelist_hint && (
                          <p className="text-ink-secondary">{item.ip_whitelist_hint}</p>
                        )}
                        {envHint && (
                          <div className="flex flex-wrap items-center gap-2 text-ink-secondary">
                            <span>
                              {envHint.outboundIp
                                ? dtMcpMarketConnect("connect.currentEnvWithIp", { mode: runtimeModeLabel(envHint.runtimeMode), ip: envHint.outboundIp })
                                : dtMcpMarketConnect("connect.currentEnv", { mode: runtimeModeLabel(envHint.runtimeMode) })}
                            </span>
                            {envHint.outboundIp && (
                              <button
                                type="button"
                                onClick={() => void copyOutboundIp(envHint.outboundIp!)}
                                className="inline-flex items-center gap-1 rounded border border-hairline bg-card px-2 py-0.5 text-[11px] text-ink hover:bg-raised"
                              >
                                {copiedIp ? <Check size={11} className="text-success" /> : <Copy size={11} />}
                                {copiedIp ? dtMcpMarket("common.copied") : dtMcpMarket("common.copyIp")}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                    {item.setup_steps.length > 0 && (
                      <ol className="space-y-2">
                        {item.setup_steps.map((s, idx) => (
                          <li key={`${s.step}-${idx}`} className="flex items-start gap-2">
                            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-raised text-[11px] font-semibold text-ink">
                              {s.step || idx + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="font-medium text-ink">{s.title}</div>
                              <p className="text-ink-secondary">{s.description}</p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </details>
              )}
            </form>
          ) : step === "probe" ? (
            <McpConnectProbeStep
              item={item}
              headingRef={stepHeadingRef}
              probing={probing}
              probeError={probeError}
              probeResult={probeResult}
              rolledBack={rolledBack}
              envHint={envHint}
              copiedIp={copiedIp}
              onCopyIp={(ip) => void copyOutboundIp(ip)}
            />
          ) : step === "authorize" ? (
            <McpConnectAuthorizeStep
              item={item}
              alias={alias}
              headingRef={stepHeadingRef}
              botScope={botScope}
              selectedBotIds={selectedBotIds}
              visibleBots={visibleBots}
              hasFundsRisk={hasFundsRisk}
              fundsTools={fundsTools}
              riskAck={riskAck}
              authError={authError}
              onScopeChange={(scope) => {
                botSelectionTouchedRef.current = true;
                setBotSelection((prev) => ({ ...prev, botScope: scope }));
                setAuthError("");
              }}
              onToggleBot={handleToggleBot}
              onSelectAllBots={() => {
                botSelectionTouchedRef.current = true;
                setBotSelection((prev) => ({
                  ...prev,
                  selectedBotIds: prev.selectedBotIds.length === visibleBots.length ? [] : visibleBots.map((b) => b.id),
                }));
              }}
              onRiskAckChange={(checked) => {
                setRiskAck(checked);
                setAuthError("");
              }}
              onSubmit={handleFinishAuthorization}
            />
          ) : (
            <McpConnectDoneStep
              item={item}
              alias={alias}
              headingRef={stepHeadingRef}
              stagedInstance={stagedInstance}
              selectedBotCount={selectedBotIds.length}
              probeResult={probeResult}
            />
          )}
        </div>

        {item && (
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-5 py-3.5">
            {step === "credentials" && (
              <>
                <div>
                  {isEditing && stagedServerName && (
                    <button
                      type="button"
                      onClick={() => setStep("authorize")}
                      className="rounded-xl px-2.5 py-2 text-[12px] text-accent-text hover:bg-raised"
                    >
                      {dtMcpMarketConnect("connect.skipToAuth")}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-hairline px-3.5 py-2 text-[13px] text-ink-secondary hover:bg-raised hover:text-ink"
                  >
                    {dtMcpMarket("common.cancel")}
                  </button>
                  <button
                    type="submit"
                    form="mcp-connect-step1-form"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-[13px] font-medium text-white hover:opacity-90"
                  >
                    {dtMcpMarketConnect("connect.nextProbe")}
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </>
            )}

            {step === "probe" && (
              <>
                <button
                  type="button"
                  disabled={probing}
                  onClick={() => setStep("credentials")}
                  className="inline-flex items-center gap-1 rounded-xl border border-hairline px-3.5 py-2 text-[13px] text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-40"
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  {dtMcpMarketConnect("connect.backToCredentials")}
                </button>
                <div className="flex items-center gap-2">
                  {(!probeResult?.ok || probeError) && (
                    <button
                      type="button"
                      disabled={probing}
                      onClick={() => void runProbe()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-50"
                    >
                      <RefreshCw size={14} className={probing ? "animate-spin" : ""} aria-hidden="true" />
                      {dtMcpMarketConnect("connect.retryProbe")}
                    </button>
                  )}
                  {probeResult?.ok && stagedServerName && (
                    <button
                      type="button"
                      onClick={() => setStep("authorize")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-[13px] font-medium text-white hover:opacity-90"
                    >
                      {dtMcpMarketConnect("connect.nextAuthorize")}
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </>
            )}

            {step === "authorize" && (
              <>
                <button
                  type="button"
                  disabled={savingAuth}
                  onClick={() => setStep(probeResult ? "probe" : "credentials")}
                  className="inline-flex items-center gap-1 rounded-xl border border-hairline px-3.5 py-2 text-[13px] text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-40"
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  {dtMcpMarketConnect("connect.back")}
                </button>
                <button
                  type="submit"
                  form="mcp-connect-step3-form"
                  disabled={savingAuth || (hasFundsRisk && !riskAck)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-[13px] font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingAuth ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}
                  {dtMcpMarketConnect("connect.finishEnable")}
                </button>
              </>
            )}

            {step === "done" && (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-hairline px-3.5 py-2 text-[13px] text-ink-secondary hover:bg-raised hover:text-ink"
                >
                  {dtMcpMarketConnect("connect.stayHere")}
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={onGoInstalled}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-[13px] font-medium text-white hover:opacity-90"
                >
                  {dtMcpMarketConnect("connect.goInstalled")}
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </>
            )}
          </footer>
        )}
      </div>
    </dialog>
  );
}
