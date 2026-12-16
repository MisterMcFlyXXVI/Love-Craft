/**
 * Draws an NPC portrait PNG onto a dialogue portrait canvas and layers
 * live uncanny overlays: asynchronous eye blinking, cursor-tracking pupils,
 * subtle jaw/neck micro-jitter at high Dread, and creeping barnacle tendrils
 * at high Devotion.
 */

export class PortraitOverlay {
  private cache = new Map<string, HTMLImageElement>();

  public draw(
    canvas: HTMLCanvasElement,
    npcId: string,
    portraitUrl: string,
    pointerNormX: number,
    pointerNormY: number,
    timeSec: number,
    dread: number,
    devotion: number
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let img = this.cache.get(npcId);
    if (!img) {
      img = new Image();
      img.src = portraitUrl;
      this.cache.set(npcId, img);
    }

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle Dread jitter
    const jitter = dread > 55 ? (Math.sin(timeSec * 37) * (dread - 55)) / 45 : 0;
    ctx.save();
    ctx.translate(jitter, 0);

    if (img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, 0, 0, w, h);
    } else {
      ctx.fillStyle = '#181a1c';
      ctx.fillRect(0, 0, w, h);
    }

    // Cursor-tracking pupils + asynchronous blinking (aligned to 256x256 portrait proportions)
    if (npcId !== 'malakor') {
      const asym = npcId === 'barnaby' ? 5 : npcId === 'vespera' ? -3 : npcId === 'mordecai' ? 6 : 2;
      const lx = (110 / 256) * w;
      const ly = (92 / 256) * h;
      const rx = (146 / 256) * w;
      const ry = ((92 - asym) / 256) * h;
      const ox = (pointerNormX - 0.5) * 4.5;
      const oy = (pointerNormY - 0.5) * 3.0;

      const blinkL = Math.sin(timeSec * 1.45 + 0.5) > 0.965;
      const blinkR = Math.sin(timeSec * 1.9 + 2.7) > 0.965;

      ctx.fillStyle = dread > 70 ? '#7a3b2a' : '#111315';
      if (!blinkL) {
        ctx.beginPath();
        ctx.arc(lx + ox, ly + oy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#8b8370';
        ctx.fillRect(lx - 7, ly - 2, 14, 5);
      }

      ctx.fillStyle = dread > 70 ? '#7a3b2a' : '#111315';
      if (!blinkR) {
        ctx.beginPath();
        ctx.arc(rx + ox, ry + oy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#8b8370';
        ctx.fillRect(rx - 7, ry - 2, 14, 5);
      }
    }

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
