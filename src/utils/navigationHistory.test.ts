import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveBackAction } from './navigationHistory.ts';

test('resolveBackAction closes overlays and minimizes visible calls before navigating away', () => {
  assert.equal(
    resolveBackAction({
      hasOverlay: true,
      hasActiveCall: true,
      callMinimized: false,
      hasActiveConversation: true,
      currentView: 'chats',
      lastBackAtMs: 0,
      nowMs: 1000,
    }),
    'close_overlay'
  );

  assert.equal(
    resolveBackAction({
      hasOverlay: false,
      hasActiveCall: true,
      callMinimized: false,
      hasActiveConversation: true,
      currentView: 'chats',
      lastBackAtMs: 0,
      nowMs: 1000,
    }),
    'minimize_call'
  );

  assert.equal(
    resolveBackAction({
      hasOverlay: false,
      hasActiveCall: true,
      callMinimized: true,
      hasActiveConversation: true,
      currentView: 'chats',
      lastBackAtMs: 0,
      nowMs: 1000,
    }),
    'close_conversation'
  );
});

test('resolveBackAction returns from secondary tab to chats before prompting exit', () => {
  assert.equal(
    resolveBackAction({
      hasOverlay: false,
      hasActiveCall: false,
      callMinimized: false,
      hasActiveConversation: false,
      currentView: 'settings',
      lastBackAtMs: 0,
      nowMs: 1000,
    }),
    'go_chats'
  );
});

test('resolveBackAction warns on first back at root and exits on second press within 2 seconds', () => {
  assert.equal(
    resolveBackAction({
      hasOverlay: false,
      hasActiveCall: false,
      callMinimized: false,
      hasActiveConversation: false,
      currentView: 'chats',
      lastBackAtMs: 0,
      nowMs: 5000,
    }),
    'warn_exit'
  );

  assert.equal(
    resolveBackAction({
      hasOverlay: false,
      hasActiveCall: false,
      callMinimized: false,
      hasActiveConversation: false,
      currentView: 'chats',
      lastBackAtMs: 5000,
      nowMs: 6500,
    }),
    'allow_exit'
  );

  assert.equal(
    resolveBackAction({
      hasOverlay: false,
      hasActiveCall: false,
      callMinimized: false,
      hasActiveConversation: false,
      currentView: 'chats',
      lastBackAtMs: 5000,
      nowMs: 8500,
    }),
    'warn_exit'
  );
});
