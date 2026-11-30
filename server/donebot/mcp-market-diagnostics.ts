import type {
  McpMarketDiagnosticCode,
  McpMarketProbeDiagnostic,
} from "../../shared/donebot-mcp-market.ts";
import { redactSecretsInText } from "../../shared/redact.ts";
import type { McpProbeResult } from "../mcp-probe.ts";

export interface ProbeDiagnosticContext {
  serviceName?: string;
  ipWhitelistHint?: string;
  requiresIpWhitelist?: boolean;
  /** 已脱敏的底层错误详情（来自 stdio JSON-RPC error 或 stderr） */
  detailText?: string;
  /** 已知敏感值列表，用于二次脱敏兜底 */
  secrets?: readonly string[];
  now?: number;
}

export function scrubSecretsFromText(text: string, secrets: readonly string[] = []): string {
  if (!text) return "";
  let out = text;
  const forms = new Set<string>();
  for (const secret of secrets) {
    const trimmed = secret.trim();
    if (trimmed.length < 4) continue;
    forms.add(trimmed);
    try {
      forms.add(encodeURIComponent(trimmed));
    } catch {}
  }
  const ordered = [...forms].sort((a, b) => b.length - a.length);
  for (const form of ordered) {
    if (out.includes(form)) out = out.split(form).join("[REDACTED]");
  }
  out = out.replace(
    /([?&](?:key|api_key|apikey|token|access_token|refresh_token|secret|app_secret|sign|signature|auth|passToken|serviceToken|ssecurity)=)[^&\s"'<>]+/giu,
    "$1[REDACTED]",
  );
  out = out.replace(
    /("(?:access_token|refresh_token|passToken|serviceToken|ssecurity|app_secret|appSecret|secret)"\s*:\s*")[^"]+(")/giu,
    "$1[REDACTED]$2",
  );
  out = out.replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/giu, "$1[REDACTED]");
  return redactSecretsInText(out).trim();
}

function extractHttpStatus(text: string, explicit?: number): number | undefined {
  if (typeof explicit === "number" && Number.isFinite(explicit)) return explicit;
  const match = /\bHTTP(?:\s+|=)(\d{3})\b/i.exec(text);
  return match ? Number(match[1]) : undefined;
}

export function translateProbeDiagnostic(
  probe: McpProbeResult,
  ctx: ProbeDiagnosticContext = {},
): McpMarketProbeDiagnostic {
  const probedAt = ctx.now ?? Date.now();
  const service = ctx.serviceName?.trim() || "该 MCP 服务";

  if (probe.ok) {
    const toolCount = probe.total ?? probe.tools.length;
    return {
      ok: true,
      code: "ok",
      title: "连通正常",
      message: toolCount > 0
        ? `已成功连接${service}，发现 ${toolCount} 个可用工具。`
        : `已成功连接${service}。`,
      suggestions: [],
      tools: probe.tools,
      toolCount,
      probedAt,
    };
  }

  const rawCombined = [ctx.detailText ?? "", probe.error ?? ""].filter(Boolean).join(" | ");
  const safeCombined = scrubSecretsFromText(rawCombined, ctx.secrets);
  const httpStatus = extractHttpStatus(safeCombined, probe.status);

  const makeFailure = (
    code: McpMarketDiagnosticCode,
    title: string,
    message: string,
    suggestions: string[],
  ): McpMarketProbeDiagnostic => ({
    ok: false,
    code,
    title,
    message,
    suggestions,
    ...(httpStatus !== undefined ? { httpStatus } : {}),
    probedAt,
  });

  if (/no longer in the vault|kept to other bots|missing required variable/i.test(safeCombined)) {
    return makeFailure(
      "missing_vault_key",
      "保险箱凭据缺失或未授权",
      `无法从本地保险箱读取${service}所需的连接密钥，可能已被删除或未授权给当前 Bot。`,
      [
        "请点击「返回修改凭据」重新填写并保存密钥。",
        "如果此前手动清理过保险箱，请重新配置该服务的密钥。",
      ],
    );
  }

  if (
    probe.reason === "timeout"
    || /did not answer in time|请求超时|连接超时|timeout|timed out|etimedout|aborted/i.test(safeCombined)
  ) {
    return makeFailure(
      "network_timeout",
      "连接超时",
      `等待${service}响应超时，未能完成连接验证。`,
      [
        "请检查当前网络是否稳定，或是否开启了影响国内接口直连的代理规则。",
        ...(ctx.requiresIpWhitelist && ctx.ipWhitelistHint ? [ctx.ipWhitelistHint] : []),
        "若填写了自定义接口地址（Base URL / MCP URL），请确认地址可正常访问。",
        "请稍后点击「重试测试」。",
      ],
    );
  }

  if (
    /whitelist|white[\s_-]?list|白名单|ip[\s_-]?(?:not|deny|denied|forbidden|invalid|limit|ban)|invalid_user_ip|\b10005\b/i.test(safeCombined)
  ) {
    return makeFailure(
      "ip_whitelist",
      "IP 未在服务商白名单中",
      `${service}拒绝了当前出口 IP 的访问请求。`,
      [
        ...(ctx.ipWhitelistHint ? [ctx.ipWhitelistHint] : []),
        "请前往服务商开放平台后台，将当前电脑或 DoneBot Cloud 节点的公网出口 IP 加入白名单。",
        "白名单保存后通常需要等待 1–3 分钟生效，请稍后点击「重试测试」。",
      ],
    );
  }

  if (
    /x-sign|signinvalid|signexpired|signmissing|invalid[\s_-]?sign|signature|签名(?:错误|失败|无效|不匹配|验证不通过)|timestamp(?:.*(?:expired|invalid))?|时间戳|请求已过期/i.test(safeCombined)
  ) {
    return makeFailure(
      "signature_error",
      "接口签名校验失败",
      `${service}返回签名校验错误，通常是 App Secret 填写有误或本机系统时间偏差过大。`,
      [
        "请仔细核对 App ID / App Key 与 App Secret 是否完整复制、前后没有多余空格。",
        "请确认 App ID 与 App Secret 属于同一个应用/店铺账号，未混填。",
        "请检查当前设备系统时间是否已开启自动同步（时间偏差超过 5 分钟会导致签名失效）。",
      ],
    );
  }

  if (
    httpStatus === 401
    || probe.reason === "keys"
    || probe.auth === "required"
    || /appnotfound|invalid_user_key|invalid[\s_-]?(?:api[\s_-]?)?(?:key|token|secret|app_secret|credential)|unauthori[sz]ed|authentication\s+(?:failed|required)|app_secret|99991663|99991661|\b40102\b|\b40105\b|\b40007\b|\b10001\b|\b10002\b|\b10009\b|\b10014\b|servicetoken|passtoken|ssecurity|登录已失效|重新扫码|密钥无效|无效.*key|鉴权失败|认证失败|应用不存在/i.test(safeCombined)
  ) {
    return makeFailure(
      "auth_invalid",
      "密钥无效、授权已过期或应用未审核",
      `${service}拒绝了当前凭据（${httpStatus ? `HTTP ${httpStatus}` : "鉴权未通过"}）。`,
      [
        "请检查填写的 API Key / App ID / App Secret、扫码授权或 OAuth Token 是否有效且无多余空格。",
        "若接入巨量千川等 OAuth 服务，refresh_token 失效后请重新点击官方授权链接换取新 Token。",
        "若接入米家智能家居，请重新使用米家 App 扫码完成授权。",
        "若服务商需要应用审核（如妙手 ERP），请确认应用状态已变为「可用」。",
      ],
    );
  }

  if (
    httpStatus === 403
    || /appnopermission|forbidden|permission[\s_-]?denied|insufficient|scope|无权限|权限不足|未开通|未授权|99991672|\b40002\b/i.test(safeCombined)
  ) {
    return makeFailure(
      "permission_denied",
      "账号或应用权限不足",
      `${service}返回权限不足（${httpStatus ? `HTTP ${httpStatus}` : "拒绝访问"}），凭据有效但未开通对应接口权限。`,
      [
        "请前往服务商开放平台后台，检查对应应用的接口权限是否已勾选并发布生效。",
        ...(ctx.requiresIpWhitelist && ctx.ipWhitelistHint ? [ctx.ipWhitelistHint] : []),
        "部分企业应用（如飞书自建应用）开通权限后需在后台重新发布新版本才会生效。",
      ],
    );
  }

  if (
    httpStatus === 429
    || /quota|rate[\s_-]?limit|too many requests|超限|配额|频率限制|\b10003\b|\b10004\b/i.test(safeCombined)
  ) {
    return makeFailure(
      "quota_exceeded",
      "接口配额超限或请求过于频繁",
      `${service}提示调用配额不足或触发了限流（${httpStatus ? `HTTP ${httpStatus}` : "限流"}）。`,
      [
        "请稍等片刻后点击「重试测试」。",
        "前往服务商控制台确认当前账号的免费额度或套餐配额是否已用尽。",
      ],
    );
  }

  if (
    probe.reason === "unreachable"
    || (httpStatus !== undefined && httpStatus >= 500)
    || /could not reach|unreachable|enotfound|econnrefused|econnreset|fetch failed|网络请求失败|网络连接|dns|network/i.test(safeCombined)
  ) {
    return makeFailure(
      "network_unreachable",
      "无法连接到服务地址",
      httpStatus !== undefined && httpStatus >= 500
        ? `${service}服务端暂时不可用（HTTP ${httpStatus}）。`
        : `无法访问${service}的接口地址，请检查网络与地址配置。`,
      [
        "请确认当前网络可正常访问公网接口，并排查防火墙或代理分流设置。",
        "若手动填写了自定义服务地址，请核对域名与路径是否拼写正确。",
        "如遇服务商临时维护，请稍后重试。",
      ],
    );
  }

  if (/could not start|enoent|eacces|spawn/i.test(safeCombined)) {
    return makeFailure(
      "spawn_failed",
      "本地运行环境启动失败",
      `未能启动${service}的本地桥接或托管运行脚本。`,
      [
        "请尝试重新安装或更新脚本包，或重启 DoneBot 后重试。",
        "如果开启了系统安全软件，请确认未拦截 DoneBot 运行内置节点进程。",
      ],
    );
  }

  if (/valid mcp tools list|stopped before the mcp handshake|protocol|unexpected content type|invalid endpoint/i.test(safeCombined)) {
    return makeFailure(
      "protocol_error",
      "服务返回格式异常",
      `${service}未返回标准 MCP 协议响应，可能是链接地址错误或凭据参数无效。`,
      [
        "请确认填写的链接为官方 MCP 入口地址，而非普通网页控制台地址。",
        "检查所填密钥/参数是否完整有效，修正后重试。",
      ],
    );
  }

  const snippet = safeCombined ? `（详情：${safeCombined.slice(0, 180)}）` : "";
  return makeFailure(
    "unknown",
    "连接测试未通过",
    `连接${service}失败，请核对凭据和网络状态后重试${snippet}。`,
    [
      "请核对所有必填字段是否准确无误。",
      ...(ctx.requiresIpWhitelist && ctx.ipWhitelistHint ? [ctx.ipWhitelistHint] : []),
      "可点击「重试测试」，或对照获取教程重新核对控制台配置。",
    ],
  );
}
