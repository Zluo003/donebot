/**
 * DoneBot 国内 MCP 市场共享契约：覆盖网关目录、托管脚本包、本地安装实例、
 * 3 步连接向导请求与中文人话诊断结果。绝不包含任何明文密钥字段。
 */

export type McpMarketSourceType = "official" | "donebot";
export type McpMarketThresholdLevel = "L1_FREE" | "L2_OAUTH" | "L3_BUSINESS";
export type McpMarketRuntimeType = "remote_http" | "managed_bundle" | "dual";
export type McpMarketModeRuntimeType = "remote_http" | "managed_bundle";
export type McpMarketItemStatus = "published" | "draft" | "disabled";
export type McpMarketToolRiskLevel = "L0_READ" | "L1_WRITE" | "L2_FUNDS";
export type McpMarketEventType = "install" | "update" | "uninstall" | "probe_ok" | "probe_fail";

export type McpMarketInstanceHealth = "healthy" | "error" | "disabled" | "unknown";

export type McpMarketDiagnosticCode =
  | "ok"
  | "auth_invalid"
  | "signature_error"
  | "ip_whitelist"
  | "permission_denied"
  | "quota_exceeded"
  | "network_timeout"
  | "network_unreachable"
  | "bundle_verify_failed"
  | "missing_vault_key"
  | "protocol_error"
  | "spawn_failed"
  | "unknown";

export interface McpMarketCategory {
  id: number;
  slug: string;
  name: string;
  description: string;
  icon_key?: string;
  sort_order: number;
  enabled: boolean;
  item_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface McpMarketSetupStep {
  step: number;
  title: string;
  description: string;
  tip?: string;
  link_url?: string;
  link_label?: string;
}

export interface McpMarketField {
  key: string;
  label: string;
  placeholder?: string;
  help_text?: string;
  input_type?: "text" | "password" | "url";
  required: boolean;
  secret: boolean;
  default?: string;
}

export interface McpMarketRemoteConfig {
  transport: "http" | "sse";
  url_template: string;
  headers_template?: Record<string, string>;
}

export interface McpMarketMode {
  id: string;
  label: string;
  description?: string;
  recommended?: boolean;
  runtime_type: McpMarketModeRuntimeType;
  remote_config?: McpMarketRemoteConfig;
  fields: McpMarketField[];
}

export interface McpMarketTool {
  name: string;
  title?: string;
  description: string;
  risk_level: McpMarketToolRiskLevel;
  risk_note?: string;
}

export interface McpMarketItemSummary {
  id: string;
  slug: string;
  category_id: number;
  category_slug?: string;
  category_name?: string;
  name: string;
  tagline: string;
  description: string;
  icon_key?: string;
  icon_url?: string;
  source_type: McpMarketSourceType;
  threshold_level: McpMarketThresholdLevel;
  threshold_label: string;
  runtime_type: McpMarketRuntimeType;
  version: string;
  min_client_version?: string;
  supports_multi_instance: boolean;
  requires_ip_whitelist: boolean;
  ip_whitelist_hint?: string;
  console_url?: string;
  docs_url?: string;
  tags: string[];
  recommended_bot_slugs?: string[];
  has_bundle: boolean;
  bundle_sha256?: string;
  bundle_size?: number;
  mode_count: number;
  tool_count: number;
  has_high_risk_tools: boolean;
  high_risk_tool_count?: number;
  max_risk_level: McpMarketToolRiskLevel;
  sort_order: number;
  status: McpMarketItemStatus;
  install_count: number;
  probe_ok_count?: number;
  probe_fail_count?: number;
  probe_success_rate?: number;
  created_at?: string;
  updated_at?: string;
}

export interface McpMarketItemDetail extends McpMarketItemSummary {
  setup_steps: McpMarketSetupStep[];
  modes: McpMarketMode[];
  tools: McpMarketTool[];
}

export interface McpMarketProbeTool {
  name: string;
  description?: string;
}

export interface McpMarketProbeDiagnostic {
  ok: boolean;
  code: McpMarketDiagnosticCode;
  /** 简短中文结论，如「连通正常」「密钥无效」「IP 未在白名单中」 */
  title: string;
  /** 脱敏后的中文人话说明，绝不包含任何密钥明文 */
  message: string;
  /** 面向普通用户的排查与操作建议 */
  suggestions: string[];
  tools?: McpMarketProbeTool[];
  toolCount?: number;
  httpStatus?: number;
  probedAt: number;
}

export interface McpMarketInstalledBrief {
  serverName: string;
  alias?: string;
  modeId: string;
  installedVersion: string;
  enabled: boolean;
  updateAvailable: boolean;
  health: McpMarketInstanceHealth;
  authorizedBotIds: string[];
}

export interface McpMarketInstalledInstance {
  serverName: string;
  slug: string;
  name: string;
  alias?: string;
  iconKey?: string;
  iconUrl?: string;
  modeId: string;
  modeLabel?: string;
  runtimeType: McpMarketModeRuntimeType;
  installedVersion: string;
  latestVersion?: string;
  updateAvailable: boolean;
  bundleSha256?: string;
  enabled: boolean;
  missingInConfig?: boolean;
  /** 已加密存入保险箱的敏感字段名列表（绝不含值） */
  secretKeys: string[];
  /** 非敏感字段值（如 APP_ID / BASE_URL，绝不含 secret=true 字段） */
  publicFields: Record<string, string>;
  botScope: "all" | "selected";
  authorizedBotIds: string[];
  health: McpMarketInstanceHealth;
  supportsMultiInstance?: boolean;
  requiresIpWhitelist?: boolean;
  hasHighRiskTools?: boolean;
  installedAt: number;
  updatedAt: number;
  lastProbe?: McpMarketProbeDiagnostic;
}

export interface McpMarketCatalogItemSummary extends McpMarketItemSummary {
  installedCount: number;
  installedInstances: McpMarketInstalledBrief[];
  updateAvailable: boolean;
}

export interface McpMarketEnvironmentHint {
  runtimeMode: "local" | "cloud" | "team_cloud";
  outboundIp?: string;
  ipHint: string;
}

export interface McpMarketCategoriesResponse {
  categories: McpMarketCategory[];
  offline?: boolean;
  cached?: boolean;
}

export interface McpMarketItemsResponse {
  items: McpMarketCatalogItemSummary[];
  total: number;
  page: number;
  page_size: number;
  offline?: boolean;
  cached?: boolean;
}

export interface McpMarketItemDetailResponse {
  item: McpMarketItemDetail;
  installedInstances: McpMarketInstalledInstance[];
  environmentHint?: McpMarketEnvironmentHint;
}

export interface McpMarketInstalledResponse {
  instances: McpMarketInstalledInstance[];
  catalogOffline?: boolean;
}

export interface McpMarketInstallRequest {
  slug: string;
  modeId?: string;
  alias?: string;
  /** 表单字段 key -> 用户输入值（敏感字段仅加密存入 Vault，不落盘明文） */
  fields: Record<string, string>;
  /** "all" 表示全部 Bot，或指定 Bot ID 数组；不传默认 "all" */
  botIds?: "all" | string[];
  /** 探测失败时是否自动回滚配置与 Vault 密钥（默认 true） */
  rollbackOnFail?: boolean;
  /** 探测成功后是否立即启用（默认 true；3 步向导可在第 2 步设 false，第 3 步授权后再启用） */
  enableOnSuccess?: boolean;
  /** 含 L2_FUNDS 资金/高危工具时的确认标记 */
  acknowledgeHighRisk?: boolean;
}

export interface McpMarketInstallResponse {
  ok: boolean;
  rolledBack?: boolean;
  serverName?: string;
  instance?: McpMarketInstalledInstance;
  probe: McpMarketProbeDiagnostic;
}

export interface McpMarketUpdateRequest {
  alias?: string;
  modeId?: string;
  /** 敏感字段留空或不传表示保留原保险箱密钥 */
  fields?: Record<string, string>;
  /** true 时从网关拉取最新托管脚本包并验签升级 */
  upgradeBundle?: boolean;
  botIds?: "all" | string[];
  enabled?: boolean;
  /** 仅调整别名/Bot 授权时可传 false 跳过探测；修改凭据或升级脚本包时默认 true */
  retest?: boolean;
  acknowledgeHighRisk?: boolean;
}

export interface McpMarketUpdateResponse {
  ok: boolean;
  instance: McpMarketInstalledInstance;
  probe?: McpMarketProbeDiagnostic;
  upgradedFromVersion?: string;
}

export interface McpMarketTestResponse {
  ok: boolean;
  serverName: string;
  probe: McpMarketProbeDiagnostic;
  instance?: McpMarketInstalledInstance;
}

export interface McpMarketUninstallResponse {
  ok: boolean;
  serverName: string;
  deletedSecretCount: number;
}

export interface MijiaQrStartResponse {
  sessionId: string;
  qrDataUrl?: string;
  loginUrl: string;
  expiresAt: number;
}

export interface MijiaQrStatusResponse {
  status: "waiting" | "confirmed" | "expired" | "error";
  userIdMasked?: string;
  /** 一次性内存凭据兑换码（仅由本机/专属云服务端兑换入保险箱，前端不接触明文凭据） */
  tokenRef?: string;
  error?: string;
}

export interface QianchuanAdvertiserSummary {
  advertiser_id: string;
  advertiser_name?: string;
  advertiser_role?: number;
  is_valid?: boolean;
}

export interface QianchuanOAuthExchangeRequest {
  appId: string;
  /** 编辑已安装实例且保留保险箱密钥时可留空并传 serverName */
  appSecret?: string;
  serverName?: string;
  /** 支持直接粘贴完整回调 URL（含 ?auth_code=...）或裸 auth_code */
  authCodeOrUrl: string;
}

export interface QianchuanOAuthExchangeResponse {
  ok: boolean;
  /** 一次性内存凭据兑换码（包含 access_token + refresh_token，仅由服务端兑换入保险箱） */
  tokenRef: string;
  advertisers: QianchuanAdvertiserSummary[];
  accessTokenExpiresInSeconds?: number;
  refreshTokenExpiresInDays?: number;
}

export type McpOAuthProviderSlug = "libtv-studio" | "tapnow-studio";

export interface McpOAuthStartRequest {
  slug: McpOAuthProviderSlug;
  /** 可选自定义官方 MCP 地址（如 TapNow .ai / .media 双区切换） */
  mcpUrl?: string;
}

export interface McpOAuthStartResponse {
  sessionId: string;
  authUrl: string;
  redirectUri: string;
  mcpUrl: string;
  expiresAt: number;
}

export interface McpOAuthStatusResponse {
  status: "waiting" | "confirmed" | "expired" | "error";
  /** 一次性内存凭据兑换码（包含 OAuth 2.1 access/refresh token 与 client_id，仅由服务端入库） */
  tokenRef?: string;
  expiresInSeconds?: number;
  hasRefreshToken?: boolean;
  scope?: string;
  error?: string;
}

export interface McpOAuthManualExchangeRequest {
  sessionId: string;
  /** 浏览器跳转后的完整回调 URL（含 ?code=...&state=...）或裸授权码 */
  callbackUrlOrCode: string;
}

export interface McpOAuthManualExchangeResponse {
  ok: boolean;
  tokenRef: string;
  expiresInSeconds?: number;
  hasRefreshToken?: boolean;
  scope?: string;
}

export type CreativeLocalSlug =
  | "dreamina-canvas"
  | "jianying-draft"
  | "davinci-resolve"
  | "blender-3d";

export interface LocalCreativeDetectResponse {
  slug: CreativeLocalSlug;
  platform: string;
  available: boolean;
  summary: string;
  detail?: string;
  path?: string;
  version?: string;
  loggedIn?: boolean;
  accountSummary?: string;
  portOpen?: boolean;
  addonInstalled?: boolean;
  detectedVersions?: string[];
  extra?: Record<string, string | number | boolean>;
}

export interface DreaminaLoginStartRequest {
  profile?: string;
  region?: string;
  cliPath?: string;
  force?: boolean;
}

export interface DreaminaLoginStartResponse {
  sessionId: string;
  loginUrl?: string;
  userCode?: string;
  alreadyLoggedIn?: boolean;
  accountSummary?: string;
  expiresAt: number;
}

export interface DreaminaLoginStatusResponse {
  status: "waiting" | "confirmed" | "expired" | "error";
  accountSummary?: string;
  error?: string;
}

export interface BlenderInstallAddonResponse {
  ok: boolean;
  installedPaths: string[];
  fallbackPath?: string;
  detectedVersions: string[];
  addonFilename: string;
  note: string;
}

export interface DouyinCliDetectResponse {
  available: boolean;
  managed: boolean;
  platform: string;
  arch: string;
  qrSupported: boolean;
  path?: string;
  version?: string;
  skillDir?: string;
  profile: string;
  loggedIn: boolean;
  accountNickname?: string;
  openIdMasked?: string;
  expiresAt?: string | number;
  tokenExpired?: boolean;
  reauthorizationRequired?: boolean;
  summary: string;
  detail: string;
}

export interface DouyinCliInstallResponse {
  ok: boolean;
  version: string;
  binaryPath: string;
  skillDir: string;
  summary: string;
}

export interface DouyinQrStartRequest {
  profile?: string;
  cliPath?: string;
  force?: boolean;
}

export interface DouyinQrStartResponse {
  status: "already_logged_in" | "pending";
  profile: string;
  accountNickname?: string;
  qrDataUrl?: string;
  verificationUrl?: string;
  expiresAt?: string | number;
  retryAfterSeconds?: number;
  noticeUrl: string;
}

export interface DouyinQrCompleteRequest {
  profile?: string;
  cliPath?: string;
}

export interface DouyinQrCompleteResponse {
  status: "pending" | "confirmed" | "expired" | "error";
  accountNickname?: string;
  expiresAt?: string | number;
  error?: string;
}

export interface DouyinLogoutRequest {
  profile?: string;
  cliPath?: string;
}
