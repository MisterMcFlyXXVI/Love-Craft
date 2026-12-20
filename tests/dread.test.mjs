import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createAppServer } from './helpers.mjs';

let app;
let dread;

before(async () => {
  app = await createAppServer(['/src/data/dreadLook.ts']);
  dread = app.modules['/src/data/dreadLook.ts'];
});

after(async () => {
  await app?.server.close();
});

const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const luma = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;

test('Dread stages and hue ramps: amber coast, bruised teal/copper, chartreuse/violet/crimson', () => {
  assert.equal(dread.dreadStageAt(0), 'calm');
  assert.equal(dread.dreadStageAt(0.5), 'bruised');
  assert.equal(dread.dreadStageAt(1), 'abyss');

  const mid = dread.dreadLookAt(0.5);
  // Dread 50: bruised teal-indigo fog, tarnished copper sun, warm copper lantern pools
  assert.ok(mid.fog[2] > mid.fog[0] && mid.fog[1] > mid.fog[0], 'mid-Dread fog is cooled toward teal-indigo, not grey');
  assert.ok(mid.sun[0] > mid.sun[1] && mid.sun[1] > mid.sun[2], 'mid-Dread sun is copper');
  assert.ok(mid.lantern[0] > 0.9 && mid.lantern[1] > 0.5, 'lantern pools stay crisp and warm at mid Dread');

  const deep = dread.dreadLookAt(1);
  // Dread 100: violet-slate fog, chartreuse hemi sky, violet-slate sea, lantern-lit crimson
  assert.ok(deep.hemiSky[1] > deep.hemiSky[0] && deep.hemiSky[1] > deep.hemiSky[2], 'high-Dread sky light is chartreuse');
  assert.ok(deep.water[2] > deep.water[0] && deep.water[0] > deep.water[1], 'high-Dread sea is violet-slate');
  assert.ok(deep.lantern[0] > 0.9 && deep.lantern[1] < 0.5, 'high-Dread lantern pools turn crimson');

  // interpolation is monotonic between the named stages and returns fresh arrays
  const quarter = dread.dreadLookAt(0.25);
  assert.ok(quarter.fog[2] < dread.DREAD_LOOK.calm.fog[2] && quarter.fog[2] > mid.fog[2], 'fog cools steadily from calm to bruised');
  assert.notEqual(dread.dreadLookAt(0.25), quarter);
});

test('Dread colour grade keeps saturation alive (never a grayscale wash-out)', () => {
  const samples = ['#8fc16a', '#3fb0b8', '#b8553c', '#efe4c4', '#6a4a8a', '#f2c14a', '#2f6a78', '#d8cfb8'].map(hex);

  for (const c of samples) {
    const sat0 = dread.saturationOf(c);
    // Dread 0 is identity: pure charm, no grade
    assert.deepEqual(dread.dreadGradeRgb(c, 0), c);
    for (const d of [0.5, 1]) {
      const out = dread.dreadGradeRgb(c, d);
      const sat = dread.saturationOf(out);
      assert.ok(sat >= sat0 * 0.9, `saturation must not bleach at Dread ${d * 100} (${sat0.toFixed(3)} -> ${sat.toFixed(3)})`);
      assert.ok(luma(out) >= luma(c) * 0.55, `luminance must not crush at Dread ${d * 100}`);
      assert.ok(out.some((v) => v > 0.05), 'no channel is fully crushed');
    }
  }

  // saturated half-Dread colours actually gain chroma, and high Dread pushes grass toward chartreuse
  const grass = hex('#8fc16a');
  assert.ok(dread.saturationOf(dread.dreadGradeRgb(grass, 1)) > dread.saturationOf(grass));
  const g1 = dread.dreadGradeRgb(grass, 1);
  assert.ok(g1[1] > g1[0] && g1[1] > g1[2], 'grass reads chartreuse at Dread 100');
  // bone turns lantern-lit crimson at high Dread instead of washing to flat grey
  const bone = dread.dreadGradeRgb(hex('#efe4c4'), 1);
  assert.ok(bone[0] > bone[1] && bone[1] > bone[2]);
});
