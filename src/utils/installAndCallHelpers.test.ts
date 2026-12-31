import test from 'node:test';
import assert from 'node:assert/strict';
import {
  boostOpusVoiceSdp,
  buildCallControlMessage,
  buildWhatsAppShareUrl,
  classifyAudioOutputDevice,
  formatCallQuality,
  getShareableAppUrl,
  mergeIceServers,
  parseCallControlMessage,
  shouldApplyRemoteSdp,
  shouldTriggerIceRestart,
} from './installAndCallHelpers.ts';

test('mergeIceServers preserves TURN credentials first and appends deduplicated international STUN fallbacks', () => {
  const merged = mergeIceServers([
    { urls: 'turn:relay.example.com:443?transport=tcp', username: 'u1', credential: 'c1' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ]);

  assert.equal(merged[0]?.username, 'u1');
  const allUrls = merged.flatMap((m) => (Array.isArray(m.urls) ? m.urls : [m.urls]));
  assert.ok(allUrls.includes('stun:stun.cloudflare.com:3478'));
  assert.ok(allUrls.includes('stun:stun.qq.com:3478'));
  assert.ok(allUrls.includes('stun:global.stun.twilio.com:3478'));
  assert.equal(
    allUrls.filter((u) => u === 'stun:stun.cloudflare.com:3478').length,
    1
  );
});

test('shouldTriggerIceRestart detects failed or disconnected states', () => {
  assert.equal(shouldTriggerIceRestart('failed', 'connected'), true);
  assert.equal(shouldTriggerIceRestart('connecting', 'disconnected'), true);
  assert.equal(shouldTriggerIceRestart('connected', 'connected'), false);
});

test('shouldApplyRemoteSdp applies only new non-empty SDP offers or answers', () => {
  assert.equal(shouldApplyRemoteSdp(undefined, ''), false);
  assert.equal(shouldApplyRemoteSdp('', ''), false);
  assert.equal(shouldApplyRemoteSdp('{"type":"offer","sdp":"v=0"}', ''), true);
  assert.equal(
    shouldApplyRemoteSdp('{"type":"offer","sdp":"v=0"}', '{"type":"offer","sdp":"v=0"}'),
    false
  );
  assert.equal(
    shouldApplyRemoteSdp('{"type":"offer","sdp":"v=1"}', '{"type":"offer","sdp":"v=0"}'),
    true
  );
});

test('classifyAudioOutputDevice identifies bluetooth, headset, earpiece, speaker, and default', () => {
  assert.equal(classifyAudioOutputDevice('Samsung Galaxy Buds2 Bluetooth'), 'bluetooth');
  assert.equal(classifyAudioOutputDevice('AirPods Pro Hands-Free'), 'bluetooth');
  assert.equal(classifyAudioOutputDevice('Casque filaire USB'), 'headset');
  assert.equal(classifyAudioOutputDevice('Earpiece receiver'), 'earpiece');
  assert.equal(classifyAudioOutputDevice('Haut-parleur téléphone'), 'speaker');
  assert.equal(classifyAudioOutputDevice('Audio Output 1'), 'default');
});

test('call control messages round-trip safely and reject invalid payloads', () => {
  const payload = buildCallControlMessage('request_ice_restart', 1234);
  assert.equal(parseCallControlMessage(payload), 'request_ice_restart');
  assert.equal(parseCallControlMessage(buildCallControlMessage('hold', 5)), 'hold');
  assert.equal(parseCallControlMessage({ candidate: 'candidate:1 1 udp' }), null);
  assert.equal(parseCallControlMessage({ __sowchatControl: 'evil_action' }), null);
});

test('formatCallQuality maps RTT and loss to clear French labels', () => {
  assert.equal(formatCallQuality(null, null).level, 'connecting');
  assert.equal(formatCallQuality(65, 0.5).label, 'Excellente');
  assert.equal(formatCallQuality(180, 3).label, 'Bonne');
  assert.equal(formatCallQuality(360, 7).label, 'Moyenne');
  assert.equal(formatCallQuality(700, 14).label, 'Faible');
});

test('boostOpusVoiceSdp enables FEC and disables DTX for steady mobile voice', () => {
  const raw = 'v=0\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;useinbandfec=0;usedtx=1\r\n';
  const tuned = boostOpusVoiceSdp(raw);
  assert.ok(tuned.includes('useinbandfec=1'));
  assert.ok(tuned.includes('usedtx=0'));
  assert.ok(tuned.includes('maxaveragebitrate=48000'));
  assert.ok(tuned.includes('minptime=10'));
});

test('buildWhatsAppShareUrl builds a valid wa.me link with clean origin and iOS/Android install steps', () => {
  const clean = getShareableAppUrl('https://sowchat.app/chats?autostart=1#top');
  assert.equal(clean, 'https://sowchat.app/');

  const waUrl = buildWhatsAppShareUrl('https://sowchat.app/?autostart=1', 'Alpha Bella Sow');
  assert.ok(waUrl.startsWith('https://wa.me/?text='));
  const decoded = decodeURIComponent(waUrl.replace('https://wa.me/?text=', ''));
  assert.ok(decoded.includes('Alpha Bella Sow'));
  assert.ok(decoded.includes('https://sowchat.app/'));
  assert.ok(decoded.includes('iPhone'));
  assert.ok(decoded.includes('Android'));
});

test('hasRelayIceServer, getVideoConstraints, and getVideoFilterStyle behave accurately', async () => {
  const { hasRelayIceServer, getVideoConstraints, getVideoFilterStyle } = await import('./installAndCallHelpers.ts');
  assert.equal(hasRelayIceServer([{ urls: 'stun:stun.l.google.com:19302' }]), false);
  assert.equal(hasRelayIceServer([{ urls: 'turn:relay.example.com:443' }]), true);

  const hd = getVideoConstraints('user', 'hd', false);
  assert.deepEqual(hd.width, { ideal: 1280, min: 320 });
  assert.deepEqual(hd.height, { ideal: 720, min: 240 });

  const sdExact = getVideoConstraints('environment', 'sd', true);
  assert.deepEqual(sdExact.facingMode, { exact: 'environment' });
  assert.deepEqual(sdExact.width, { ideal: 640, min: 320 });

  assert.equal(getVideoFilterStyle(false), 'none');
  assert.ok(getVideoFilterStyle(true).includes('brightness('));
});

