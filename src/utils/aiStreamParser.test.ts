import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAiSseBuffer } from './aiStreamParser';

test('parses complete SSE delta events and retains trailing incomplete block', () => {
  const input =
    'data: {"type":"delta","text":"Bonjour "}\n\n' +
    'data: {"type":"delta","text":"Alpha"}\n\n' +
    'data: {"type":"done"';

  const result = parseAiSseBuffer(input, false);
  assert.equal(result.events.length, 2);
  assert.equal(result.events[0]?.text, 'Bonjour ');
  assert.equal(result.events[1]?.text, 'Alpha');
  assert.equal(result.rest, 'data: {"type":"done"');
});

test('handles CRLF line endings and flushes final block without trailing double newline', () => {
  const input =
    'data: {"type":"delta","text":"OK"}\r\n\r\n' +
    'data: {"type":"error","error":"Erreur test"}';

  const result = parseAiSseBuffer(input, true);
  assert.equal(result.events.length, 2);
  assert.equal(result.events[0]?.text, 'OK');
  assert.equal(result.events[1]?.type, 'error');
  assert.equal(result.events[1]?.error, 'Erreur test');
  assert.equal(result.rest, '');
});
