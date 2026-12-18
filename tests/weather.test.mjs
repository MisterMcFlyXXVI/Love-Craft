import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createAppServer } from './helpers.mjs';

let app;
let weather;
let visitors;
let economy;

before(async () => {
  app = await createAppServer(['/src/data/weather.ts', '/src/data/visitors.ts', '/src/data/economy.ts']);
  weather = app.modules['/src/data/weather.ts'];
  visitors = app.modules['/src/data/visitors.ts'];
  economy = app.modules['/src/data/economy.ts'];
});

after(async () => {
  await app?.server.close();
});

test('tide state machine reads all four states with hints and clean transitions', () => {
  const seen = new Map();
  for (let m = 0; m < weather.TIDE_PERIOD_MIN; m += 5) {
    const ti = weather.tideInfo(3, m);
    assert.ok(ti.phase01 >= 0 && ti.phase01 <= 1, `phase01 in range at minute ${m}`);
    assert.ok(ti.minsToChange > 0 && ti.minsToChange <= weather.TIDE_PERIOD_MIN, `minsToChange in range at minute ${m}`);
    assert.notEqual(ti.next, ti.level, `next differs from level at minute ${m}`);
    assert.equal(ti.hint, weather.TIDE_HINTS[ti.level]);
    seen.set(ti.level, (seen.get(ti.level) ?? 0) + 1);
  }
  assert.deepEqual([...seen.keys()].sort(), ['falling', 'high', 'low', 'rising']);
});

test('tide effect and shoreline wash-up rules match the readable states', () => {
  assert.deepEqual(weather.tideEffect('low'), { tidepools: true, washups: true });
  assert.deepEqual(weather.tideEffect('falling'), { tidepools: true, washups: true });
  assert.deepEqual(weather.tideEffect('rising'), { tidepools: false, washups: true });
  assert.deepEqual(weather.tideEffect('high'), { tidepools: false, washups: false });
  assert.deepEqual([0, 1, 2, 3].map((i) => weather.shoreWashupKeep('low', i)), [true, true, true, true]);
  assert.deepEqual([0, 1, 2, 3].map((i) => weather.shoreWashupKeep('falling', i)), [true, true, false, true]);
  assert.deepEqual([0, 1, 2, 3].map((i) => weather.shoreWashupKeep('rising', i)), [true, false, true, false]);
  assert.deepEqual([0, 1, 2, 3].map((i) => weather.shoreWashupKeep('high', i)), [false, false, false, false]);
});

test('weather fronts blend from the previous look into the current one', () => {
  let found = null;
  for (let day = 1; day <= 60 && !found; day++) {
    for (let block = 0; block < 4 && !found; block++) {
      const minute = block * weather.WEATHER_BLOCK_MIN;
      const wx = weather.weatherAt(day, minute, 'autumn', 20);
      if (wx.prev !== wx.kind) found = { day, minute, wx };
    }
  }
  assert.ok(found, 'expected a weather block that differs from its predecessor');

  const { day, minute, wx } = found;
  const start = weather.weatherLookAt(day, minute, 'autumn', 20);
  const prev = weather.WEATHER_LOOK[wx.prev];
  const cur = weather.WEATHER_LOOK[wx.kind];
  assert.equal(wx.transition, 0);
  assert.equal(start.fogMul, prev.fogMul);
  assert.equal(start.chop, prev.chop);
  assert.equal(start.wind, prev.wind);

  const settled = weather.weatherLookAt(day, minute + weather.WEATHER_BLEND_MIN, 'autumn', 20);
  assert.equal(settled.fogMul, cur.fogMul);
  assert.equal(settled.chop, cur.chop);
  assert.equal(settled.wind, cur.wind);

  const mid = weather.weatherLookAt(day, minute + weather.WEATHER_BLEND_MIN / 2, 'autumn', 20);
  const lo = Math.min(prev.chop, cur.chop), hi = Math.max(prev.chop, cur.chop);
  assert.ok(mid.chop >= lo && mid.chop <= hi, 'mid-transition chop stays between the two fronts');

  weather.wxDebug.weather = 'storm';
  assert.equal(weather.weatherLookAt(day, minute, 'autumn', 20).chop, weather.WEATHER_LOOK.storm.chop);
  weather.wxDebug.weather = null;
});

test('dread upgrades rain to a Storm Tide and fishing pools follow tide and weather', () => {
  assert.equal(weather.dreadUpgrade('rain', 54), 'rain');
  assert.equal(weather.dreadUpgrade('rain', 55), 'storm');
  assert.equal(weather.weatherName('storm', 60), 'Blood Tide Squall');

  const small = { shadow: 'small' };
  assert.ok(weather.fishWeatherWeight(small, 'clear', 'tidepool', 'low') > weather.fishWeatherWeight(small, 'clear', 'tidepool', 'high'));
  assert.ok(weather.fishWeatherWeight(small, 'clear', 'surf', 'rising') > weather.fishWeatherWeight(small, 'clear', 'surf', 'low'));
  assert.ok(weather.fishWeatherWeight(small, 'clear', 'dock', 'high') > weather.fishWeatherWeight(small, 'clear', 'dock', 'low'));
  assert.ok(weather.biteWaitMul('storm', 'rising') < weather.biteWaitMul('clear', 'rising'));
  assert.match(weather.fishingMood('storm', 'low'), /Storm surf/);
  assert.match(weather.fishingMood('clear', 'low'), /tidepools bared/);
});

test('every rotating visitor reacts to weather and tide without save state', () => {
  for (const v of visitors.VISITORS) {
    for (const kind of weather.WEATHER_KINDS) {
      for (const tide of ['low', 'rising', 'high', 'falling']) {
        const r = visitors.visitorReaction(v.id, kind, tide);
        assert.ok(r.line.length > 8, `${v.id} ${kind}/${tide} has a line`);
        assert.equal(r.stance, kind === 'storm' ? 'hunkered' : kind === 'clear' ? 'open' : 'brisk');
      }
    }
  }
});

test('Teeth always render with comma separators', () => {
  assert.equal(economy.fmtT(0), '0');
  assert.equal(economy.fmtT(500), '500');
  assert.equal(economy.fmtT(1234567.4), '1,234,567');
  assert.equal(economy.fmtT(1234567890), '1,234,567,890');
});
