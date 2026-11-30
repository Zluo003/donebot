import { join } from "node:path";
import {
  isExternalCodingAgentDriver,
  isExternalCodingAgentInstance,
} from "../../shared/coding-agents.ts";
import type { DoneBotAccountState } from "../../shared/donebot.ts";
import { cloudHomeConfigured } from "../cloud-home.ts";
import type { AppConfig } from "../config.ts";
import type { InstanceConfigMap, ModelSelection, ProviderInstance } from "../contracts.ts";
import type { SessionRecord } from "../sessions.ts";
import type { Store } from "../store.ts";
import { doneBotProtocol, doneBotTextModels } from "./catalog.ts";
import { buildExternalCodingAgentConfigs, externalCodingAgentDrivers } from "./coding-agents.ts";
import { DoneBotGateway } from "./gateway.ts";
import { createDoneBotCredentialStore, type DoneBotPrivatePort } from "./credential-store.ts";
import { cloudCredentialStore } from "./cloud-credential.ts";
import { DoneBotInstallationIdentity } from "./installation-identity.ts";
import { doneBotDeviceName } from "./device-name.ts";
import { createDoneBotLlmDriver } from "./llm-driver.ts";
import type { CoordinatorTurnContext } from "./coordinator-auto-effort.ts";
import type { DeciderJob } from "../decider/types.ts";
import type { ExtractSeam } from "../extractor/types.ts";
import {
  createDoneBotHelpers,
  describeDoneBotDecider,
  doneBotDeciderReady,
  doneBotExtractorReady,
} from "./helpers.ts";
import { createDoneBotAccountRoutes } from "./routes.ts";
import { bindDoneBotVoice } from "../tts/index.ts";
import { createDoneBotVoice } from "./tts.ts";
import {
  doneBotVoiceCapabilities,
  enrichDoneBotCatalogForClient,
  resolveDoneBotAsrModel,
  resolvePreferredDoneBotSpeechModel,
} from "./media-registry.ts";
import { publicArtifactResponse } from "./media-download.ts";
import { DoneBotMediaPreferencesStore, createDoneBotMediaSettingsRoute } from "./media-preferences.ts";
import { DoneBotTurnLimitsStore, createDoneBotTurnLimitsRoute } from "./turn-limits.ts";
import {
  DoneBotBrowserProxyStore,
  createDesktopBrowserProxyBridge,
  createDoneBotBrowserProxyRoute,
  type ProxyParentPort,
} from "./browser-proxy.ts";
import { browserEgress } from "../browser/egress/registry.ts";
import { DoneBotMarketInstallStore, attachMarketHeaders, currentMarketBotId } from "./market-installs.ts";
import { DoneBotTeamModelGateway } from "./team-model-gateway.ts";
import { teamRuntimeActor, type DoneBotTeamRuntime } from "./team-runtime.ts";
import { PASS, type RouteHandler } from "../routes/table.ts";

export function createDoneBotRuntimeHost(dataDir: string, config: () => AppConfig, sourceUrl: string, teamRuntime?: DoneBotTeamRuntime | null) {
  const fixture = sourceUrl.endsWith(".ts") && process.env.NODE_ENV === "test";
  const enabled = !(fixture && process.env.DONEBOT_UPSTREAM_FIXTURE === "1");
  const fixtureOrigin = fixture ? process.env.DONEBOT_FIXTURE_ORIGIN : undefined;
  const identity = new DoneBotInstallationIdentity(join(dataDir, "donebot", "installation-identities.json"));
  const cloudCredential = process.env.DONEBOT_CLOUD_CREDENTIAL_FILE;
  if (cloudCredential && cloudCredential !== "/run/donebot/gateway.json" && !fixture) throw new Error("Invalid Cloud installation credential path.");
  const credentials = cloudCredential ? cloudCredentialStore(cloudCredential) : createDoneBotCredentialStore((process as NodeJS.Process & { parentPort?: DoneBotPrivatePort }).parentPort, join(dataDir, "donebot", "session-id"));
  const gateway = new DoneBotGateway(credentials, {
    resolveInstallation: async (accountId, previous) => {
      const local = identity.lookup(accountId) ?? previous;
      const restored = await credentials.resolveInstallation?.(accountId, local).catch(error => {
        if (!local) throw error;
        return undefined;
      });
      return identity.resolve(accountId, local ?? restored);
    },
    installationName: () => doneBotDeviceName(config().computerName),
    teamDevicesFile: join(dataDir, "donebot", "team-devices.json"),
    ...(fixtureOrigin ? { testOrigin: fixtureOrigin } : {}),
  });
  const team = teamRuntime ? new DoneBotTeamModelGateway(dataDir, teamRuntime, {
    coordinatorFile: process.env.DONEBOT_TEAM_COORDINATOR_FILE ?? "/run/donebot/team-coordinator.json",
    executionEnabled: process.env.DONEBOT_TEAM_EXECUTION_ENABLED === "1", ...(fixtureOrigin ? { fixtureOrigin } : {}),
  }) : null;
  const catalog = () => team ? team.models() : gateway.models();
  const authenticated = () => team ? team.authenticated() : gateway.authenticated();
  const model = (id: string) => catalog()?.models.find(model => model.id === id);
  const mediaPreferences = new DoneBotMediaPreferencesStore(join(dataDir, "donebot", "media-preferences.json"));
  const turnLimits = new DoneBotTurnLimitsStore(join(dataDir, "donebot", "turn-limits.json"));
  const browserProxy = new DoneBotBrowserProxyStore(join(dataDir, "donebot", "browser-proxy.json"));
  const browserProxyBridge = createDesktopBrowserProxyBridge(browserProxy, {
    parentPort: (process as NodeJS.Process & { parentPort?: ProxyParentPort }).parentPort,
  });
  const localDesktopProxy = !team && !cloudCredential && !cloudHomeConfigured();
  if (localDesktopProxy) {
    browserEgress.setDesktopUpstream(browserProxyBridge.desktopUpstream);
  }
  const marketInstalls = new DoneBotMarketInstallStore(join(dataDir, "donebot", "bot-market-installs.json"));
  let goalContextProvider: ((botId: string) => string | undefined) | null = null;
  let coordinatorContextProvider: ((botId: string, threadId: string) => CoordinatorTurnContext | undefined) | null = null;
  gateway.bindMediaPreferences(() => mediaPreferences.get(gateway.scope()?.accountId));
  const driver = createDoneBotLlmDriver({
    imageCacheDir: join(dataDir, "donebot", "model-images"),
    request: (path, init, context) => {
      const activeBotId = currentMarketBotId();
      const marketToken = team ? undefined : marketInstalls.getActiveToken(activeBotId);
      const reqInit = team ? init : attachMarketHeaders(init, { installToken: marketToken, botId: activeBotId });
      return team ? team.request(path, reqInit, context) : gateway.request(path, reqInit);
    },
    goalContext: botId => goalContextProvider?.(botId),
    coordinatorContext: (botId, threadId) => coordinatorContextProvider?.(botId, threadId),
    models: () => doneBotTextModels(catalog()), catalog,
    mediaPreferences: () => gateway.mediaPreferences(),
    protocol: id => doneBotProtocol(id, catalog()), authenticated, requiresExecutionContext: Boolean(team),
    toolUse: id => model(id)?.capabilities?.tool_calling === true,
    turnLimits: () => turnLimits.get(),
  });
  const localCodingAgentsEnabled = enabled && !team && !cloudCredential && !cloudHomeConfigured();
  const drivers = localCodingAgentsEnabled ? [driver, ...externalCodingAgentDrivers()] : [driver];
  const allowsDriver = (driverKind: string) =>
    driverKind === "donebot" || (localCodingAgentsEnabled && isExternalCodingAgentDriver(driverKind));
  const allowsDoneBot = (selection: ModelSelection) =>
    selection.instanceId === "donebot" && doneBotTextModels(catalog()).options.some(model => model.id === selection.model);
  const allows = (selection: ModelSelection) =>
    allowsDoneBot(selection) || (localCodingAgentsEnabled && isExternalCodingAgentInstance(selection.instanceId) && selection.model.trim().length > 0);
  const select = (previous?: ModelSelection): ModelSelection =>
    previous && allowsDoneBot(previous) ? { ...previous } : { instanceId: "donebot", model: doneBotTextModels(catalog()).default };
  const policy = {
    allows, select, error: () => authenticated() ? "Choose an available DoneBot model." : team ? "团队模型执行尚未启用或目录不可用。" : "Sign in to DoneBot to use models.",
    configs: (): InstanceConfigMap => ({
      donebot: { driver: "donebot", displayName: "DoneBot", config: {} },
      ...(localCodingAgentsEnabled ? buildExternalCodingAgentConfigs() : {}),
    }),
    decorate: (instance: ProviderInstance) => instance,
    resetTask: (previous: ModelSelection, next: ModelSelection) => previous.instanceId !== next.instanceId || previous.model !== next.model
      ? { resumeCursors: {}, lastInstanceId: undefined, rewound: true, lastContextModel: undefined, appliedCompactionId: undefined } : {},
    reconcile(_store: Store) {},
  };
  if (enabled && !team) {
    bindDoneBotVoice(createDoneBotVoice({
      gateway,
      resolveModel: () => resolvePreferredDoneBotSpeechModel(gateway.models(), config().tts?.model),
      resolveAsrModel: () => resolveDoneBotAsrModel(gateway.models()),
    }));
  }
  const teamListeners = new Set<() => void>();
  const notifyTeamChange = () => { for (const listener of teamListeners) listener(); };
  let catalogRetry: ReturnType<typeof setTimeout> | null = null;
  const refreshTeamCatalog = async () => {
    if (!team) throw new Error("Team runtime is not active.");
    const next = await team.refreshCatalog();
    if (catalogRetry) { clearTimeout(catalogRetry); catalogRetry = null; }
    notifyTeamChange();
    return next;
  };
  const scheduleTeamCatalogRetry = (attempt = 0) => {
    if (!team || attempt >= 4 || catalogRetry) return;
    const delayMs = [5_000, 15_000, 30_000, 60_000][attempt] ?? 60_000;
    catalogRetry = setTimeout(() => {
      catalogRetry = null;
      void refreshTeamCatalog().catch(() => {
        console.warn("DoneBot team model catalog could not be restored.");
        scheduleTeamCatalogRetry(attempt + 1);
      });
    }, delayMs);
    catalogRetry.unref();
  };
  const state = (session?: SessionRecord | null): DoneBotAccountState => {
    if (!team || !teamRuntime) return gateway.state();
    const actor = session ? teamRuntimeActor(teamRuntime, session) : null;
    const email = actor && typeof session?.email === "string" ? session.email : "";
    return {
      enabled: true,
      authenticated: true,
      persistent: true,
      modelCount: doneBotTextModels(team.models()).options.length,
      ...(actor ? { user: { id: actor.userId, email } } : {}),
    };
  };
  const teamRoute: RouteHandler = async ({ path, method, auth, res, json }) => {
    if (!path.startsWith("/api/donebot/")) return PASS;
    res.setHeader("Cache-Control", "no-store");
    if (!team || !teamRuntime || auth.kind !== "session" || !teamRuntimeActor(teamRuntime, auth.session)) return json(res, 403, { error: "A verified team member is required." });
    if (path === "/api/donebot/catalog" && method === "GET") {
      try { return json(res, 200, enrichDoneBotCatalogForClient(await refreshTeamCatalog())); }
      catch { return json(res, 503, { error: "团队模型目录暂不可用。" }); }
    }
    return json(res, 403, { error: "个人账号与账单只能在个人工作空间管理。" });
  };
  return {
    enabled, localCodingAgentsEnabled, gateway, marketInstalls, driver, drivers, allowsDriver, policy, team, authenticated, state,
    voiceCapabilities: () => doneBotVoiceCapabilities(
      team ? null : gateway.models(),
      enabled && !team && gateway.authenticated(),
      config().tts?.model,
    ),
    asrTarget: () => {
      if (!enabled || team) return null;
      const scope = gateway.scope();
      const asr = resolveDoneBotAsrModel(gateway.models());
      return scope && asr ? { scope, model: asr.id } : null;
    },
    setGoalContextProvider(fn: ((botId: string) => string | undefined) | null) { goalContextProvider = fn; },
    setCoordinatorContextProvider(fn: ((botId: string, threadId: string) => CoordinatorTurnContext | undefined) | null) { coordinatorContextProvider = fn; },
    onChange(listener: () => void) {
      const unsubGateway = gateway.onChange(listener);
      teamListeners.add(listener);
      return () => { unsubGateway(); teamListeners.delete(listener); };
    },
    fetchArtifact: fixtureOrigin ? (url: string, signal: AbortSignal) => {
      const parsed = new URL(url);
      return parsed.origin === fixtureOrigin && ["/fixture-audio.mp3", "/fixture-image.png"].includes(parsed.pathname) && !parsed.search && !parsed.hash
        ? fetch(url, { signal, redirect: "error", credentials: "omit" }) : publicArtifactResponse(url, signal);
    } : undefined,
    routes: enabled
      ? team
        ? [createDoneBotTurnLimitsRoute(turnLimits), teamRoute]
        : [
          createDoneBotTurnLimitsRoute(turnLimits),
          ...(localDesktopProxy ? [createDoneBotBrowserProxyRoute(browserProxy, browserProxyBridge.detectSystemProxy)] : []),
          createDoneBotMediaSettingsRoute(gateway, mediaPreferences),
          createDoneBotAccountRoutes(gateway),
        ]
      : [],
    helpers: () => createDoneBotHelpers(gateway, config, dataDir),
    deciderReady: (job?: DeciderJob) => doneBotDeciderReady(config(), !team && gateway.authenticated(), job),
    extractorReady: (seam?: ExtractSeam) => doneBotExtractorReady(config(), !team && gateway.authenticated(), seam),
    describeDecider: () => describeDoneBotDecider(config(), !team && gateway.authenticated()),
    async restore() {
      if (!enabled) return;
      if (team) {
        await refreshTeamCatalog().catch(() => {
          console.warn("DoneBot team model catalog could not be restored.");
          scheduleTeamCatalogRetry(0);
        });
      }
      else await gateway.restore().catch(() => console.warn("DoneBot secure session could not be restored."));
    },
  };
}
