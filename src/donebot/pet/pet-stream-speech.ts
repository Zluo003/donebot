import { compactSpokenReply } from "./pet-protocol";

const MIN_STREAM_SENTENCE_CHARS = 6;
const SENTENCE_BOUNDARY_RE = /[。！？!?；\n]/g;
const SPEAKABLE_CHAR_RE = /[\p{L}\p{N}]/u;

export type PetTurnBubbleKind = "reply" | "error";

export interface PetTurnSpeechSpeakResult {
  ok: boolean;
  interrupted?: boolean;
}

export interface PetTurnSpeechFinishedInfo {
  interruptedByBargeIn: boolean;
  spokeAny: boolean;
}

export interface PetTurnSpeechQueueDeps {
  onShowBubble: (text: string, kind: PetTurnBubbleKind) => void;
  speak: (text: string) => Promise<PetTurnSpeechSpeakResult>;
  stop: () => void;
  onStartSpeaking: () => void;
  onAllFinished: (info: PetTurnSpeechFinishedInfo) => void;
  isBargeIn: () => boolean;
  wantVoice: () => boolean;
  onSpeakFailure?: (text: string, kind: PetTurnBubbleKind) => void;
}

export interface PetTurnSpeechQueue {
  onDelta(itemId: string | null, delta: string): void;
  onItemCompleted(text: string): void;
  onTurnCompleted(ok: boolean, fallbackText?: string, errorText?: string): void;
  abort(): void;
  hasText(): boolean;
}

export interface PetActiveTurnTracker {
  sendId: string;
  threadId: string;
  startedAt: number;
  queued: boolean;
  echoed: boolean;
  turnId: string | null;
  latestText: string;
  latestMessageId: string | null;
  turnCompleted: boolean;
  settled: boolean;
  fromVoice: boolean;
  fallbackTimer: ReturnType<typeof setTimeout> | null;
  speechQueue: PetTurnSpeechQueue;
}

export function resolvePetOutputPolicy(params: {
  petState: Pick<DesktopPetState, "muted" | "replyMode" | "popoverMode"> | null;
  voiceActive: boolean;
  fromVoice?: boolean;
  forceSilent?: boolean;
}): { wantVoice: boolean; inVoiceSession: boolean; shouldOpenBubble: boolean } {
  const { petState, voiceActive, fromVoice = false, forceSilent = false } = params;
  const wantVoice = !forceSilent && !petState?.muted && (fromVoice || petState?.replyMode !== "text");
  const inVoiceSession = voiceActive || fromVoice;
  const shouldOpenBubble = !inVoiceSession
    && petState?.popoverMode !== "approval"
    && petState?.popoverMode !== "preview"
    && (!wantVoice || petState?.popoverMode !== "composer");
  return { wantVoice, inVoiceSession, shouldOpenBubble };
}

export function createPetActiveTurnTracker(params: {
  sendId: string;
  threadId: string;
  fromVoice: boolean;
  speechQueue: PetTurnSpeechQueue;
  now?: number;
}): PetActiveTurnTracker {
  return {
    sendId: params.sendId,
    threadId: params.threadId,
    startedAt: params.now ?? Date.now(),
    queued: false,
    echoed: false,
    turnId: null,
    latestText: "",
    latestMessageId: null,
    turnCompleted: false,
    settled: false,
    fromVoice: params.fromVoice,
    fallbackTimer: null,
    speechQueue: params.speechQueue,
  };
}

export function rememberBoundedId(set: Set<string>, id: string | null | undefined, limit = 60): void {
  if (!id) return;
  set.add(id);
  if (set.size > limit) {
    const first = set.values().next().value;
    if (first) set.delete(first);
  }
}

interface QueuedSegment {
  text: string;
  kind: PetTurnBubbleKind;
}

function hasSpeakableContent(text: string): boolean {
  return SPEAKABLE_CHAR_RE.test(text);
}

/**
 * Serializes streamed first-sentence playback and multi-bubble turns so each segment
 * finishes cleanly without interrupting the preceding TTS audio.
 */
export function createPetTurnSpeechQueue(deps: PetTurnSpeechQueueDeps): PetTurnSpeechQueue {
  const queue: QueuedSegment[] = [];
  const seenSegments = new Set<string>();

  let currentItemId: string | null = null;
  let itemRaw = "";
  let itemConsumed = 0;
  let itemSpokenParts: string[] = [];

  let draining = false;
  let speakingStarted = false;
  let spokeAny = false;
  let enqueuedAny = false;
  let turnCompleted = false;
  let finished = false;
  let aborted = false;
  let interrupted = false;
  let interruptedByBargeIn = false;

  const resetItem = () => {
    currentItemId = null;
    itemRaw = "";
    itemConsumed = 0;
    itemSpokenParts = [];
  };

  const maybeFinish = () => {
    if (aborted || finished || !turnCompleted || draining || queue.length > 0) return;
    finished = true;
    deps.onAllFinished({ interruptedByBargeIn, spokeAny });
  };

  const drain = async () => {
    if (draining || aborted) return;
    draining = true;
    try {
      while (!aborted && !interrupted && queue.length > 0) {
        const entry = queue.shift()!;
        deps.onShowBubble(entry.text, entry.kind);
        if (!deps.wantVoice()) continue;

        if (!speakingStarted) {
          speakingStarted = true;
          deps.onStartSpeaking();
        }
        spokeAny = true;

        let result: PetTurnSpeechSpeakResult;
        try {
          result = await deps.speak(entry.text);
        } catch {
          result = { ok: false };
        }
        if (aborted) return;

        if (result.interrupted) {
          interrupted = true;
          interruptedByBargeIn = interruptedByBargeIn || deps.isBargeIn();
          queue.length = 0;
          break;
        }
        if (!result.ok) {
          deps.onSpeakFailure?.(entry.text, entry.kind);
        }
      }
    } finally {
      draining = false;
      maybeFinish();
    }
  };

  const enqueueCleaned = (rawText: string, kind: PetTurnBubbleKind = "reply", recordItemPart = false): boolean => {
    if (aborted || interrupted) return false;
    const cleaned = compactSpokenReply(rawText);
    if (!cleaned || !hasSpeakableContent(cleaned)) return false;
    if (seenSegments.has(cleaned)) return false;
    seenSegments.add(cleaned);
    if (recordItemPart) itemSpokenParts.push(cleaned);
    enqueuedAny = true;
    queue.push({ text: cleaned, kind });
    if (!draining) void drain();
    return true;
  };

  const flushPendingItem = () => {
    if (itemRaw.length > itemConsumed) {
      enqueueCleaned(itemRaw.slice(itemConsumed), "reply", true);
    }
    resetItem();
  };

  const scanAndEnqueueBoundaries = () => {
    while (!aborted && !interrupted && itemConsumed < itemRaw.length) {
      const remaining = itemRaw.slice(itemConsumed);
      SENTENCE_BOUNDARY_RE.lastIndex = 0;
      let matchedAdvance = 0;
      let matchedRaw = "";

      for (;;) {
        const match = SENTENCE_BOUNDARY_RE.exec(remaining);
        if (!match) break;
        const endOffset = match.index + 1;
        const candidate = remaining.slice(0, endOffset);
        if (((candidate.match(/```/g)?.length ?? 0) % 2) === 1) continue;
        const cleaned = compactSpokenReply(candidate);
        const isNewline = match[0] === "\n";
        if (cleaned && hasSpeakableContent(cleaned) && (cleaned.length >= MIN_STREAM_SENTENCE_CHARS || isNewline)) {
          matchedAdvance = endOffset;
          matchedRaw = candidate;
          break;
        }
      }

      if (matchedAdvance <= 0) break;
      itemConsumed += matchedAdvance;
      enqueueCleaned(matchedRaw, "reply", true);
    }
  };

  return {
    onDelta(itemId, delta) {
      if (aborted || interrupted || turnCompleted || !delta) return;
      if (itemId !== currentItemId) {
        flushPendingItem();
        currentItemId = itemId;
      }
      itemRaw += delta;
      scanAndEnqueueBoundaries();
    },

    onItemCompleted(text) {
      if (aborted || interrupted || turnCompleted) return;
      const completed = typeof text === "string" ? text : "";
      if (itemConsumed > 0) {
        const consumedPrefix = itemRaw.slice(0, itemConsumed);
        if (completed.startsWith(consumedPrefix)) {
          enqueueCleaned(completed.slice(itemConsumed), "reply");
        } else {
          const consumedClean = compactSpokenReply(consumedPrefix, Number.MAX_SAFE_INTEGER);
          const completedClean = compactSpokenReply(completed, Number.MAX_SAFE_INTEGER);
          if (consumedClean && completedClean.startsWith(consumedClean)) {
            enqueueCleaned(completedClean.slice(consumedClean.length), "reply");
          } else {
            const spokenCompact = itemSpokenParts.join("").replace(/\s+/g, "");
            const completedCompact = completedClean.replace(/\s+/g, "");
            if (!spokenCompact || completedCompact !== spokenCompact) {
              enqueueCleaned(completed, "reply");
            }
          }
        }
      } else if (completed) {
        enqueueCleaned(completed, "reply");
      }
      resetItem();
    },

    onTurnCompleted(ok, fallbackText, errorText) {
      if (aborted || turnCompleted) return;
      flushPendingItem();
      if (!enqueuedAny && !interrupted) {
        const queuedFallback = fallbackText ? enqueueCleaned(fallbackText, "reply") : false;
        if (!queuedFallback && !ok && errorText) {
          enqueueCleaned(errorText, "error");
        }
      }
      turnCompleted = true;
      maybeFinish();
    },

    abort() {
      if (aborted) return;
      aborted = true;
      queue.length = 0;
      resetItem();
      if (!finished) {
        deps.stop();
      }
    },

    hasText() {
      return enqueuedAny || hasSpeakableContent(compactSpokenReply(itemRaw));
    },
  };
}
