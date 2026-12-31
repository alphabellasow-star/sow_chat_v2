import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateDataUsage,
  classifyNetworkProfile,
  computeLuminanceAverage,
  emptyUsageBuckets,
  formatDataBytes,
  getAdaptiveVideoParams,
  getAudioBitrateBps,
  getDayKey,
  getImageCompressionForSettings,
  shouldAutoEnableNightBoost,
  shouldAutoLoadMedia,
  DEFAULT_TURBO_SETTINGS,
} from './turboAndData.ts';

test('aggregateDataUsage sums today, week, month, and total accurately', () => {
  const now = new Date('2026-12-30T12:00:00Z');
  const today = getDayKey(now);
  const threeDaysAgo = getDayKey(new Date('2026-12-27T12:00:00Z'));
  const earlierMonth = getDayKey(new Date('2026-12-05T12:00:00Z'));
  const prevMonth = getDayKey(new Date('2026-11-20T12:00:00Z'));

  const store = {
    byDay: {
      [today]: { ...emptyUsageBuckets(), messages: 1000, audioCalls: 2000 },
      [threeDaysAgo]: { ...emptyUsageBuckets(), images: 5000 },
      [earlierMonth]: { ...emptyUsageBuckets(), videos: 10000 },
      [prevMonth]: { ...emptyUsageBuckets(), documents: 20000 },
    },
  };

  assert.equal(aggregateDataUsage(store, 'today', now).total, 3000);
  assert.equal(aggregateDataUsage(store, 'week', now).total, 8000);
  assert.equal(aggregateDataUsage(store, 'month', now).total, 18000);
  assert.equal(aggregateDataUsage(store, 'total', now).total, 38000);
});

test('formatDataBytes formats o, Ko, Mo, and Go cleanly', () => {
  assert.equal(formatDataBytes(0), '0 o');
  assert.equal(formatDataBytes(512), '512 o');
  assert.equal(formatDataBytes(2048), '2.0 Ko');
  assert.equal(formatDataBytes(5 * 1024 * 1024), '5.00 Mo');
  assert.equal(formatDataBytes(1.5 * 1024 * 1024 * 1024), '1.50 Go');
});

test('getAdaptiveVideoParams steps down bitrate under poor network conditions', () => {
  const healthyHigh = getAdaptiveVideoParams('high', 40, 0);
  assert.equal(healthyHigh.maxBitrate, 1_800_000);
  assert.equal(healthyHigh.label, 'Haute qualité');

  const degradedHigh = getAdaptiveVideoParams('high', 260, 4);
  assert.equal(degradedHigh.label, 'Équilibrée');
  assert.ok(degradedHigh.maxBitrate < healthyHigh.maxBitrate);

  const severe = getAdaptiveVideoParams('high', 520, 10);
  assert.equal(severe.label, 'Économique');
  assert.equal(severe.scaleResolutionDownBy, 2.0);
});

test('getAudioBitrateBps optimizes Opus bitrate for economy and weak networks', () => {
  assert.equal(getAudioBitrateBps(true, 50, 0), 24_000);
  assert.equal(getAudioBitrateBps(false, 50, 0), 48_000);
  assert.equal(getAudioBitrateBps(false, 420, 8), 18_000);
});

test('computeLuminanceAverage and shouldAutoEnableNightBoost apply hysteresis', () => {
  const darkPixels = new Uint8ClampedArray([20, 20, 20, 255, 30, 30, 30, 255]);
  const brightPixels = new Uint8ClampedArray([200, 200, 200, 255, 220, 220, 220, 255]);

  const darkAvg = computeLuminanceAverage(darkPixels);
  const brightAvg = computeLuminanceAverage(brightPixels);
  assert.ok(darkAvg < 40);
  assert.ok(brightAvg > 190);

  assert.equal(shouldAutoEnableNightBoost(60, false), true);
  assert.equal(shouldAutoEnableNightBoost(80, false), false);
  assert.equal(shouldAutoEnableNightBoost(80, true), true);
  assert.equal(shouldAutoEnableNightBoost(105, true), false);
});

test('getImageCompressionForSettings reduces resolution when data saver is enabled', () => {
  const normal = getImageCompressionForSettings({ ...DEFAULT_TURBO_SETTINGS, dataSaverMode: false });
  const saver = getImageCompressionForSettings({ ...DEFAULT_TURBO_SETTINGS, dataSaverMode: true });
  assert.ok(saver.maxDimension < normal.maxDimension);
  assert.ok(saver.quality < normal.quality);
});

test('classifyNetworkProfile shows 4G on cellular even if effectiveType dips to 3g', () => {
  assert.equal(
    classifyNetworkProfile({ online: true, type: 'cellular', effectiveType: '3g' }).label,
    '4G'
  );
  assert.equal(
    classifyNetworkProfile({ online: true, effectiveType: '3g' }).label,
    '4G'
  );
  assert.equal(
    classifyNetworkProfile({ online: true, type: 'wifi', effectiveType: '4g' }).label,
    'Wi-Fi'
  );
  assert.equal(
    classifyNetworkProfile({ online: false, type: 'cellular', effectiveType: '4g' }).label,
    'Hors ligne'
  );
});

test('shouldAutoLoadMedia respects data saver, offline state, and mobile video settings', () => {
  const wifi = classifyNetworkProfile({ online: true, type: 'wifi', effectiveType: '4g' });
  const mobile4g = classifyNetworkProfile({ online: true, type: 'cellular', effectiveType: '4g' });
  const offline = classifyNetworkProfile({ online: false, type: 'wifi' });

  assert.equal(shouldAutoLoadMedia(DEFAULT_TURBO_SETTINGS, wifi, 'video'), true);
  assert.equal(shouldAutoLoadMedia(DEFAULT_TURBO_SETTINGS, mobile4g, 'video'), false);
  assert.equal(shouldAutoLoadMedia({ ...DEFAULT_TURBO_SETTINGS, autoDownloadOnMobile: true }, mobile4g, 'video'), true);
  assert.equal(shouldAutoLoadMedia({ ...DEFAULT_TURBO_SETTINGS, dataSaverMode: true }, wifi, 'image'), false);
  assert.equal(shouldAutoLoadMedia(DEFAULT_TURBO_SETTINGS, offline, 'image'), false);
});
