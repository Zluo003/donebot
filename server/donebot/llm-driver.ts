import { AsyncLocalStorage } from "node:async_hooks";
import { newEventId, type ModelCatalog, type ProviderDriver, type RuntimeEvent, type RuntimeEventListener, type SendTurnInput } from "../contracts.ts";
import { allowsTool, parseToolScope } from "../../shared/tool-scope.ts";
import { DEFAULT_DONEBOT_TURN_LIMITS, type DoneBotCatalog, type DoneBotMediaPreferences, type DoneBotTurnLimits } from "../../shared/donebot.ts";
import { createOpenAIChatRuntime, type OpenAIChatMessage } from "../drivers/openai-chat.ts";
import { redactSecretsInText } from "../redact.ts";
import { createDoneBotCompletion, type DoneBotLlmProtocol, type DoneBotLlmRequest } from "./llm-protocol.ts";
import { guideDoneBotMedia } from "./media-guidance.ts";
import { createWorkspaceTools } from "./workspace-tools.ts";
import { createDoneBotImageContext } from "./image-context.ts";
import { currentMarketBotId, runWithMarketBot } from "./market-installs.ts";
import {
  createCoordinatorTurnState,
  startCoordinatorFastPass,
  wrapCoordinatorAutoEffort,
  type CoordinatorTurnContext,
  type CoordinatorTurnState,
} from "./coordinator-auto-effort.ts";

const MEDIA_CAPABILITY_TOOL = "mcp:agents:media_model_capabilities";
const MEDIA_GENERATION_TOOLS = ["generate_image", "generate_video", "generate_audio"] as const;

export function doneBotMediaToolScope(scope: SendTurnInput["toolScope"]): SendTurnInput["toolScope"] {
  const parsed = parseToolScope(scope);
  if (!parsed.ok || !parsed.scope?.allow || allowsTool(parsed.scope, { kind: "mcp", server: "agents", name: "media_model_capabilities" }) ||
      !MEDIA_GENERATION_TOOLS.some(name => allowsTool(parsed.scope, { kind: "mcp", server: "agents", name }))) return scope;
  return { ...parsed.scope, allow: [...parsed.scope.allow, MEDIA_CAPABILITY_TOOL] };
}

export interface DoneBotLlmDependencies {
  imageCacheDir: string;
  request: DoneBotLlmRequest;
  models(): ModelCatalog;
  protocol(model: string): DoneBotLlmProtocol;
  authenticated(): boolean;
  requiresExecutionContext?: boolean;
  imageInput?(model: string): boolean;
  catalog?(): DoneBotCatalog | null;
  mediaPreferences?(): DoneBotMediaPreferences;
  toolUse?(model: string): boolean;
  goalContext?(botId: string): string | undefined;
  coordinatorContext?(botId: string, threadId: string): CoordinatorTurnContext | undefined;
  turnLimits?(): DoneBotTurnLimits;
}

export function createDoneBotLlmDriver(deps: DoneBotLlmDependencies): ProviderDriver<Record<string, never>> {
  return {
    driverKind: "donebot",
    metadata: { displayName: "DoneBot", access: "api" },
    get models() { return deps.models(); },
    decodeConfig(raw) { if (raw !== undefined && (raw === null || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).length)) throw new Error("DoneBot model service is managed by your account"); return {}; },
    defaultConfig: () => ({}),
    async create(input) {
      const contexts = new WeakMap<SendTurnInput, ReturnType<typeof createDoneBotImageContext>>();
      const coordinatorTurnStorage = new AsyncLocalStorage<{ context: CoordinatorTurnContext; state: CoordinatorTurnState } | undefined>();
      const listeners = new Set<RuntimeEventListener>();
      const prestartedByThread = new Map<string, () => void>();
      let captureThreadId: string | null = null;
      let capturedTurnId: string | null = null;
      const emit = (event: RuntimeEvent) => {
        for (const listener of Array.from(listeners)) listener(event);
      };
      const abortPrestarted = (threadId?: string) => {
        if (threadId !== undefined) {
          const stop = prestartedByThread.get(threadId);
          prestartedByThread.delete(threadId);
          stop?.();
          return;
        }
        for (const stop of Array.from(prestartedByThread.values())) stop();
        prestartedByThread.clear();
      };
      const rawComplete = createDoneBotCompletion(deps.request, model => {
        if (!deps.authenticated()) throw new Error("Sign in to DoneBot to use models");
        if (!deps.models().options.some(one => one.id === model)) throw new Error("This model is not available to your DoneBot account");
        return deps.protocol(model);
      });
      const complete = wrapCoordinatorAutoEffort(rawComplete, () => {
        const active = coordinatorTurnStorage.getStore();
        return active ? { ...active.context, state: active.state } : undefined;
      });
      const runtime = createOpenAIChatRuntime({ input, driverKind: "donebot", apiKey: "", apiUrl: "https://donebot.cn/v1", authenticated: deps.authenticated,
        models: deps.models, completionTransport: turn => {
          const guided = guideDoneBotMedia(turn, deps.catalog?.() ?? null, deps.mediaPreferences?.());
          const botId = currentMarketBotId();
          const goalPrompt = botId ? deps.goalContext?.(botId)?.trim() : undefined;
          return complete(goalPrompt ? { ...guided, messages: [{ role: "system", content: goalPrompt }, ...guided.messages] } : guided);
        },
        imageContext: (turn, signal) => {
          const isCoordinator = Boolean(turn.botId && deps.coordinatorContext?.(turn.botId, turn.threadId));
          const context = createDoneBotImageContext(turn, deps.imageCacheDir, signal, isCoordinator ? { inlineHistoricalPixels: false } : undefined);
          contexts.set(turn, context);
          return context;
        },
        localTools: async (turn, signal) => {
          const workspace = await createWorkspaceTools(turn, signal), context = contexts.get(turn);
          if (!context) return workspace;
          const names = new Set(context.tools.definitions.map(definition => definition.function.name));
          return {
            definitions: [...workspace.definitions, ...context.tools.definitions],
            validate: (name, args) => (names.has(name) ? context.tools : workspace).validate(name, args),
            view: (name, args) => (names.has(name) ? context.tools : workspace).view(name, args),
            execute: (name, args, callSignal) => (names.has(name) ? context.tools : workspace).execute(name, args, callSignal),
            async close() { try { await workspace.close(); } finally { await context.tools.close(); } },
          };
        }, computerUse: true, imageInput: deps.imageInput, toolUse: deps.toolUse, modelVariants: true,
        requestBody: () => { throw new Error("DoneBot models require their registered native protocol"); },
        httpErrorLabel: "DoneBot gateway", missingKeyError: "Sign in to DoneBot to use models", unavailableReason: "Sign in to DoneBot to use models", timeoutMs: 180_000,
        maxChatRounds: () => deps.turnLimits?.().maxSteps ?? DEFAULT_DONEBOT_TURN_LIMITS.maxSteps,
        maxTurnToolCalls: () => deps.turnLimits?.().maxToolCalls ?? DEFAULT_DONEBOT_TURN_LIMITS.maxToolCalls,
        retryScale: deps.requiresExecutionContext ? undefined : 1,
        reasoning: true, billing: "metered", includeUsageInCompleted: true,
        nativeLog: { source: "donebot.native", outgoing: (_turn, messages, model, tools) => ({ model, messageCount: messages.length, tools: tools.map(({ function: fn }) => fn.name) }), incoming: ({ text, reasoning, usage }) => ({ textLength: text.length, reasoningLength: reasoning.length, usage }) },
      });
      runtime.adapter.onEvent((event) => {
        if (event.type === "turn.started" && captureThreadId && event.threadId === captureThreadId && event.turnId) {
          capturedTurnId = event.turnId;
        }
        if (event.type === "turn.completed") {
          abortPrestarted(event.threadId);
        }
        emit(event);
      });
      const buildPrestartMessages = (turn: SendTurnInput): OpenAIChatMessage[] => {
        const goalPrompt = turn.botId ? deps.goalContext?.(turn.botId)?.trim() : undefined;
        const system = [goalPrompt, turn.systemStable ?? turn.system].filter((part): part is string => Boolean(part?.trim())).join("\n\n");
        const messages: OpenAIChatMessage[] = [
          ...(system ? [{ role: "system" as const, content: system }] : []),
          ...(turn.transcript ?? []).map((entry) => ({ role: entry.role, content: entry.text })),
          { role: "user" as const, content: turn.text },
        ];
        return messages;
      };
      return { ...runtime, get models() { return runtime.models; },
        ...(runtime.generateText ? {
          generateText: (prompt, options) => coordinatorTurnStorage.run(undefined, () => runtime.generateText!(prompt, options)),
        } : {}),
        dispose: async () => {
          abortPrestarted();
          await runtime.dispose();
          listeners.clear();
        },
        adapter: { ...runtime.adapter,
          onEvent: (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
          },
          interruptTurn: async (threadId, turnId) => {
            abortPrestarted(threadId);
            await runtime.adapter.interruptTurn(threadId, turnId);
          },
          stopAll: async () => {
            abortPrestarted();
            await runtime.adapter.stopAll();
          },
          sendTurn: turn => {
            const context = turn.botId ? deps.coordinatorContext?.(turn.botId, turn.threadId) : undefined;
            const state = context ? createCoordinatorTurnState() : undefined;
            const run = () => runWithMarketBot(turn.botId, () => {
              captureThreadId = turn.threadId;
              capturedTurnId = null;
              let pending: ReturnType<typeof runtime.adapter.sendTurn>;
              try {
                pending = runtime.adapter.sendTurn({ ...turn, toolScope: doneBotMediaToolScope(turn.toolScope) });
              } finally {
                captureThreadId = null;
              }
              const activeTurnId = capturedTurnId;
              capturedTurnId = null;
              if (context?.role === "user-direct" && state && !turn.variant?.trim() && activeTurnId) {
                const model = turn.model || deps.models().default;
                const prestarted = startCoordinatorFastPass({
                  complete: rawComplete,
                  messages: buildPrestartMessages(turn),
                  model,
                  hasTools: deps.toolUse?.(model) !== false,
                  hasCurrentAttachments: Boolean(turn.images?.length),
                  teamExecution: turn.teamExecution
                    ? { ...turn.teamExecution, botId: turn.botId ?? "", threadId: turn.threadId, ordinal: 0 }
                    : undefined,
                  onVisibleDelta: (chunk) => {
                    const safe = redactSecretsInText(chunk);
                    if (!safe) return;
                    emit({
                      eventId: newEventId(),
                      provider: "donebot",
                      threadId: turn.threadId,
                      turnId: activeTurnId,
                      createdAt: new Date().toISOString(),
                      type: "content.delta",
                      streamKind: "assistant_text",
                      delta: safe,
                    });
                  },
                });
                if (prestarted) {
                  state.prestartedPass1 = prestarted;
                  prestartedByThread.set(turn.threadId, prestarted.abort);
                }
              }
              return pending;
            });
            return coordinatorTurnStorage.run(context && state ? { context, state } : undefined, run);
          },
        } };
    },
  };
}
