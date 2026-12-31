export type BackAction =
  | 'close_overlay'
  | 'minimize_call'
  | 'close_conversation'
  | 'go_chats'
  | 'warn_exit'
  | 'allow_exit';

export interface BackActionInput {
  hasOverlay: boolean;
  hasActiveCall: boolean;
  callMinimized: boolean;
  hasActiveConversation: boolean;
  currentView: string;
  lastBackAtMs: number;
  nowMs: number;
  exitWindowMs?: number;
}

export const DEFAULT_EXIT_WINDOW_MS = 2000;

export function resolveBackAction(input: BackActionInput): BackAction {
  if (input.hasOverlay) return 'close_overlay';
  if (input.hasActiveCall && !input.callMinimized) return 'minimize_call';
  if (input.hasActiveConversation) return 'close_conversation';
  if (input.currentView !== 'chats') return 'go_chats';

  const windowMs = input.exitWindowMs ?? DEFAULT_EXIT_WINDOW_MS;
  if (input.lastBackAtMs > 0 && input.nowMs - input.lastBackAtMs <= windowMs) {
    return 'allow_exit';
  }
  return 'warn_exit';
}
