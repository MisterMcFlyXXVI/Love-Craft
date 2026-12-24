import { moodFor, facePortrait, headLookFor } from '../render3d/charHeads';

/**
 * Dialogue portrait: painted live from the speaker's head look + face atlas (the same character as on the island),
 * with an occasional blink, a worried face at high Dread, a small jitter above Dread 55 and creeping tendrils at high Devotion.
 * `portraitUrl` / the pointer are kept in the signature for callers but no longer used (the old PNG portraits predate the ACNH heads).
 */
export class PortraitOverlay {
  public draw(
    canvas: HTMLCanvasElement,
    npcId: string,
    _portraitUrl: string,
    _pointerNormX: number,
    _pointerNormY: number,
    timeSec: number,
    dread: number,
    devotion: number,
    twin = false
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle Dread jitter
    const jitter = dread > 55 ? (Math.sin(timeSec * 37) * (dread - 55)) / 45 : 0;
    ctx.save();
    ctx.translate(jitter, 0);

    // the portrait is painted from the villager's own head look + face atlas (charHeads), so it matches the 3D character;
    // the blink and the worried face follow the same rules as on the island
    const blink = Math.sin(timeSec * 1.45 + 0.5) > 0.965;
    facePortrait(canvas, headLookFor(npcId, twin), blink ? 'blink' : moodFor({ dread01: dread / 100 }), dread / 100);

    // Seam leakage tendrils along portrait border at high Devotion
    if (devotion >= 30) {
      ctx.strokeStyle = 'rgba(216, 207, 184, 0.55)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) {
        const bx = (0.18 + i * 0.22) * w;
        const sway = Math.sin(timeSec * 2.1 + i) * 5;
        ctx.beginPath();
        ctx.moveTo(bx, h);
        ctx.quadraticCurveTo(bx + sway, h - 14, bx - sway * 0.4, h - 24);
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}
