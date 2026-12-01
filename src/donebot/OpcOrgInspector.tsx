import { useId } from "react";
import { Crown, FlaskConical, MessageSquare, Settings, X } from "lucide-react";
import type { OpcOrgChartState, OpcOrgNodeConfig } from "../../shared/donebot-opc";
import { validateOrgReportsTo } from "../../shared/donebot-opc-org-sync";
import { BotAvatar } from "@/components/Avatar";
import { openBotSettings } from "@/components/bot-panel/panel-link";
import { Select } from "@/components/Select";
import { Switch } from "@/components/SettingsPrimitives";
import { openBot, useStore, type Bot } from "@/state/store";
import { useShowThreads } from "@/lib/thread-preferences";
import { isDoneBotChineseLocale } from "./i18n/core";
import { opcWfT } from "./i18n/opc-workflow";

const BOSS_ROOT_ID = "__boss__";

export function OpcOrgInspector({
  bot,
  cfg,
  org,
  bots,
  sectionOptions,
  generalDeptLabel,
  saving,
  onClose,
  onUpdateNode,
  onMoveDepartment,
  onToggleChief,
  onOpenLab,
}: {
  bot: Bot;
  cfg: OpcOrgNodeConfig;
  org: OpcOrgChartState;
  bots: Bot[];
  sectionOptions: Array<{ key: string; label: string }>;
  generalDeptLabel: string;
  saving: boolean;
  onClose: () => void;
  onUpdateNode: (botId: string, patch: Partial<Omit<OpcOrgNodeConfig, "botId">>) => Promise<void>;
  onMoveDepartment: (bot: Bot, destinationSection: string) => Promise<void>;
  onToggleChief: (bot: Bot, chiefOfStaff: boolean) => Promise<void>;
  onOpenLab: (bot: Bot) => void;
}) {
  const { dispatch } = useStore();
  const showThreads = useShowThreads();
  const reportsSelectId = useId();
  const reportsHelpId = useId();
  const botSection = bot.section?.trim() || "";
  const deptLabelOf = (candidate: Bot) => candidate.section?.trim() || generalDeptLabel;
  const deptChief = bots.find(b => !b.hidden && (b.section?.trim() || "") === botSection && b.chiefOfStaff) ?? null;
  const bossRefusal = validateOrgReportsTo(bot.id, null, org, bots);
  const reportsHelpText = !deptChief
    ? opcWfT("org.inspector.helpNoChief", { dept: deptLabelOf(bot) })
    : deptChief.id === bot.id
      ? (botSection
        ? opcWfT("org.inspector.helpIsDeptChief", { dept: deptLabelOf(bot) })
        : opcWfT("org.inspector.helpIsSysChief"))
      : (botSection
        ? opcWfT("org.inspector.helpUnderDeptChief", { dept: deptLabelOf(bot), chief: deptChief.name })
        : opcWfT("org.inspector.helpUnderSysChief", { chief: deptChief.name }));

  return (
    <aside
      aria-label={opcWfT("org.inspector.asideAria", { name: bot.name })}
      className="flex w-[316px] shrink-0 flex-col border-l border-hairline/60 bg-panel"
    >
      <div className="flex items-center justify-between border-b border-hairline/50 px-5 py-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <BotAvatar bot={bot} size={28} motion="none" motionKey={0} animated={false} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[14px] font-semibold text-ink">{bot.name}</span>
              {bot.chiefOfStaff && <Crown size={12} className="shrink-0 text-warning" aria-label={botSection ? opcWfT("org.role.deptCoordinator") : opcWfT("org.role.systemCoordinator")} />}
            </div>
            <div className="text-[12px] text-ink-tertiary">{opcWfT("org.inspector.subtitle")}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={opcWfT("org.inspector.closeAria")}
          className="rounded-full p-1 text-ink-tertiary hover:bg-ink/[0.06] hover:text-ink"
        >
          <X size={15} />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 text-[13px]">
        <label className="block space-y-1.5">
          <span className="text-[12px] font-medium text-ink-tertiary">{opcWfT("org.inspector.roleTitle")}</span>
          <input
            key={`title:${bot.id}:${cfg.roleTitle ?? ""}`}
            defaultValue={cfg.roleTitle ?? bot.title ?? ""}
            onBlur={e => {
              const val = e.target.value.trim();
              if (val !== (cfg.roleTitle ?? "")) {
                void onUpdateNode(bot.id, { roleTitle: val });
              }
            }}
            placeholder={opcWfT("org.inspector.roleTitlePlaceholder")}
            className="h-8.5 w-full rounded-lg border border-hairline/70 bg-inset px-2.5 text-[13px] text-ink outline-none placeholder:text-ink-tertiary focus:border-ink/40"
          />
        </label>

        {/* Department assignment + Chief toggle */}
        <div className="space-y-3 border-t border-hairline/40 pt-4">
          <label className="block space-y-1.5">
            <span className="text-[12px] font-medium text-ink-tertiary">{opcWfT("org.inspector.department")}</span>
            <Select
              value={botSection}
              disabled={saving}
              onChange={e => {
                const nextSection = e.target.value;
                if (nextSection !== botSection) void onMoveDepartment(bot, nextSection);
              }}
              size="sm"
              className="w-full"
            >
              {sectionOptions.map(opt => (
                <option key={opt.key || "__general__"} value={opt.key}>{opt.label}</option>
              ))}
            </Select>
          </label>

          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[13px] font-medium text-ink">
                {botSection ? opcWfT("org.inspector.setDeptChief") : opcWfT("org.inspector.setSysChief")}
              </div>
              <div className="text-[12px] text-ink-tertiary">
                {botSection
                  ? opcWfT("org.inspector.deptChiefDesc", { dept: deptLabelOf(bot) })
                  : opcWfT("org.inspector.sysChiefDesc")}
              </div>
            </div>
            <Switch
              checked={Boolean(bot.chiefOfStaff)}
              disabled={saving}
              onClick={() => void onToggleChief(bot, !bot.chiefOfStaff)}
            />
          </div>
        </div>

        {/* Reporting hierarchy */}
        <div className="space-y-1.5 border-t border-hairline/40 pt-4">
          <label htmlFor={reportsSelectId} className="block text-[12px] font-medium text-ink-tertiary">
            {opcWfT("org.inspector.reportsToLabel")}
          </label>
          <Select
            id={reportsSelectId}
            aria-describedby={reportsHelpId}
            value={cfg.reportsToBotId ?? BOSS_ROOT_ID}
            disabled={saving}
            onChange={e => {
              const val = e.target.value === BOSS_ROOT_ID ? null : e.target.value;
              void onUpdateNode(bot.id, { reportsToBotId: val });
            }}
            size="sm"
            className="w-full"
          >
            <option value={BOSS_ROOT_ID} disabled={Boolean(bossRefusal)}>
              {opcWfT("org.inspector.reportDirect")}{bossRefusal ? opcWfT("org.inspector.reportDirectBlockedSuffix") : ""}
            </option>
            {bots.filter(b => b.id !== bot.id).map(b => {
              const refusal = validateOrgReportsTo(bot.id, b.id, org, bots);
              const disabledReason = refusal
                ? (refusal.includes("循环汇报")
                  ? opcWfT("org.inspector.disabledSubordinate")
                  : refusal.includes("暂无负责人") || refusal.includes("暂无部门协调")
                    ? opcWfT("org.inspector.disabledNoChiefPeer")
                    : refusal.includes("不能向同部门成员汇报")
                      ? opcWfT("org.inspector.disabledSameDept")
                      : opcWfT("org.inspector.disabledMustStayInDept"))
                : "";
              const chiefTag = b.chiefOfStaff
                ? ` · ${b.section?.trim() ? opcWfT("org.role.deptCoordinatorShort") : opcWfT("org.role.systemCoordinatorShort")}`
                : "";
              const detail = `${deptLabelOf(b)}${chiefTag}`;
              return (
                <option key={b.id} value={b.id} disabled={Boolean(refusal)}>
                  {isDoneBotChineseLocale() ? `${b.name}（${detail}）` : `${b.name} (${detail})`}{disabledReason}
                </option>
              );
            })}
          </Select>
          <p id={reportsHelpId} className="text-[12px] leading-relaxed text-ink-tertiary">
            {reportsHelpText}
          </p>
        </div>

        {/* Collaboration & handoff rule summary */}
        <div className="space-y-1.5 border-t border-hairline/40 pt-4">
          <div className="text-[12px] font-medium text-ink-tertiary">{opcWfT("org.inspector.collabTitle")}</div>
          <div className="space-y-1 rounded-xl bg-inset/70 px-3 py-2.5 text-[12px] leading-relaxed text-ink-secondary">
            <div>
              <span className="font-medium text-ink">{opcWfT("org.inspector.intraDeptLabel")}</span>
              {!deptChief
                ? opcWfT("org.inspector.intraNoChief", { dept: deptLabelOf(bot) })
                : deptChief.id === bot.id
                  ? opcWfT("org.inspector.intraIsChief")
                  : opcWfT("org.inspector.intraUnderChief", {
                    role: botSection ? opcWfT("org.role.deptCoordinator") : opcWfT("org.role.systemCoordinator"),
                    chief: deptChief.name,
                  })}
            </div>
            <div>
              <span className="font-medium text-ink">{opcWfT("org.inspector.crossDeptLabel")}</span>
              {org.enforcementMode !== "enforced"
                ? opcWfT("org.inspector.crossFree")
                : org.allowChiefCrossDispatch
                  ? opcWfT("org.inspector.crossChiefEnabled")
                  : (() => {
                    const sysChief = bots.find(b => !b.hidden && b.chiefOfStaff && !(b.section?.trim()));
                    return sysChief
                      ? opcWfT("org.inspector.crossCentralNamed", { chief: sysChief.name })
                      : opcWfT("org.inspector.crossCentralFallback");
                  })()}
            </div>
          </div>
        </div>

        {/* Governance switches */}
        <div className="space-y-3 border-t border-hairline/40 pt-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[13px] font-medium text-ink">{opcWfT("org.inspector.requireApproval")}</div>
              <div className="text-[12px] text-ink-tertiary">{opcWfT("org.inspector.requireApprovalDesc")}</div>
            </div>
            <Switch
              checked={Boolean(cfg.requireBossApproval)}
              disabled={saving}
              onClick={() => void onUpdateNode(bot.id, { requireBossApproval: !cfg.requireBossApproval })}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[13px] font-medium text-ink">{opcWfT("org.inspector.allowCrossConsult")}</div>
              <div className="text-[12px] text-ink-tertiary">{opcWfT("org.inspector.allowCrossConsultDesc")}</div>
            </div>
            <Switch
              checked={cfg.allowCrossConsult !== false}
              disabled={saving}
              onClick={() => void onUpdateNode(bot.id, { allowCrossConsult: cfg.allowCrossConsult === false })}
            />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 border-t border-hairline/50 px-4 py-3.5">
        <button
          type="button"
          onClick={() => openBot(dispatch, bot, showThreads)}
          className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full bg-ink/[0.06] text-[12px] font-medium text-ink hover:bg-ink/[0.11]"
        >
          <MessageSquare size={13} /> {opcWfT("org.inspector.chatBtn")}
        </button>
        <button
          type="button"
          onClick={() => onOpenLab(bot)}
          className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full bg-ink text-[12px] font-medium text-app hover:opacity-85"
        >
          <FlaskConical size={13} /> {opcWfT("org.inspector.labBtn")}
        </button>
        <button
          type="button"
          onClick={() => openBotSettings(dispatch, "identity", { botId: bot.id })}
          aria-label={opcWfT("org.inspector.settingsAria")}
          title={opcWfT("org.inspector.settingsTitle")}
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-ink/[0.06] hover:text-ink"
        >
          <Settings size={14} />
        </button>
      </div>
    </aside>
  );
}
