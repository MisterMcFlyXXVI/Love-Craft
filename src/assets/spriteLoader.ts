/**
 * Loads baked Blender RGBA PNG sprites from /assets/sprites/<key>.png.
 * If a baked PNG has not finished building in CI yet, seamlessly renders
 * high-contrast procedural 2.5D silhouettes and swaps in the PNG once loaded.
 */

export class SpriteLoader {
  private baked = new Map<string, HTMLImageElement>();
  private loading = new Set<string>();
  private fallbacks = new Map<string, HTMLCanvasElement>();

  public getSprite(key: string): HTMLImageElement | HTMLCanvasElement {
    const existing = this.baked.get(key);
    if (existing) return existing;

    if (!this.loading.has(key)) {
      this.loading.add(key);
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0) {
          this.baked.set(key, img);
        }
      };
      img.onerror = () => {
        // Keep procedural fallback if CI hasn't committed PNG yet
      };
      img.src = `./assets/sprites/${key}.png`;
    }

    let fb = this.fallbacks.get(key);
    if (!fb) {
      fb = this.buildProceduralSilhouette(key);
      this.fallbacks.set(key, fb);
    }
    return fb;
  }

  public getAnimatedSprite(baseKey: string, frameIndex: number): HTMLImageElement | HTMLCanvasElement {
    const f = ((frameIndex % 4) + 4) % 4;
    return this.getSprite(`${baseKey}_${f}`);
  }

  private buildProceduralSilhouette(key: string): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const ctx = c.getContext('2d')!;
    const cx = 48;
    const base = 82;

    // Ground AO shadow
    ctx.fillStyle = 'rgba(10, 12, 14, 0.52)';
    ctx.beginPath();
    ctx.ellipse(cx, base, 24, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    if (key.startsWith('stone_idol')) {
      ctx.fillStyle = '#2e3332';
      ctx.fillRect(cx - 16, base - 10, 32, 10);
      ctx.fillStyle = '#3d4341';
      ctx.fillRect(cx - 11, base - 46, 22, 36);
      ctx.beginPath();
      ctx.arc(cx, base - 52, 13, 0, Math.PI * 2);
      ctx.fill();
      // Rim highlight & ochre eyes
      ctx.strokeStyle = '#9e8647';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - 11, base - 46, 22, 36);
      ctx.fillStyle = '#9e8647';
      ctx.fillRect(cx - 6, base - 55, 3, 3);
      ctx.fillRect(cx + 3, base - 56, 3, 3);
    } else if (key.startsWith('ritual_altar')) {
      ctx.fillStyle = '#232629';
      ctx.beginPath();
      ctx.moveTo(cx - 22, base - 4);
      ctx.lineTo(cx + 22, base - 4);
      ctx.lineTo(cx + 18, base - 24);
      ctx.lineTo(cx - 18, base - 24);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#7a3b2a';
      ctx.fillRect(cx - 14, base - 27, 28, 5);
      // Bone tapers
      ctx.fillStyle = '#d8cfb8';
      for (const ox of [-14, 12]) {
        ctx.fillRect(cx + ox, base - 36, 3, 10);
        ctx.fillStyle = '#9e8647';
        ctx.beginPath();
        ctx.arc(cx + ox + 1.5, base - 38, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d8cfb8';
      }
    } else if (key.startsWith('sunken_boat')) {
      ctx.save();
      ctx.translate(cx, base - 10);
      ctx.rotate(-0.18);
      ctx.fillStyle = '#332920';
      ctx.beginPath();
      ctx.moveTo(-30, 0);
      ctx.quadraticCurveTo(0, 14, 30, -4);
      ctx.lineTo(24, -14);
      ctx.lineTo(-26, -10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#7a3b2a';
      ctx.lineWidth = 2;
      for (let i = -20; i <= 18; i += 8) {
        ctx.beginPath();
        ctx.moveTo(i, -12);
        ctx.lineTo(i + 2, 4);
        ctx.stroke();
      }
      ctx.restore();
    } else if (key.startsWith('eldritch_obelisk')) {
      ctx.fillStyle = '#1b1f22';
      ctx.fillRect(cx - 16, base - 10, 32, 10);
      ctx.beginPath();
      ctx.moveTo(cx - 10, base - 10);
      ctx.lineTo(cx - 7, base - 52);
      ctx.lineTo(cx + 7, base - 52);
      ctx.lineTo(cx + 10, base - 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#9e8647';
      ctx.fillRect(cx - 8, base - 54, 16, 3);
      // Floating capstone
      ctx.fillStyle = '#272c30';
      ctx.save();
      ctx.translate(cx + 2, base - 66);
      ctx.rotate(0.22);
      ctx.beginPath();
      ctx.moveTo(-8, 6);
      ctx.lineTo(0, -10);
      ctx.lineTo(8, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (key.startsWith('stained_shrine')) {
      ctx.fillStyle = '#2d251e';
      ctx.fillRect(cx - 4, base - 30, 8, 30);
      ctx.fillRect(cx - 14, base - 54, 28, 26);
      ctx.fillStyle = '#9e8647';
      ctx.fillRect(cx - 6, base - 48, 12, 16);
      ctx.fillStyle = '#1f2326';
      ctx.beginPath();
      ctx.moveTo(cx - 18, base - 54);
      ctx.lineTo(cx, base - 70);
      ctx.lineTo(cx + 18, base - 54);
      ctx.closePath();
      ctx.fill();
    } else if (key.startsWith('void_egg')) {
      const f = Number(key.split('_').pop() ?? 0);
      const pulse = Math.sin((f / 4) * Math.PI * 2) * 2.5;
      const grad = ctx.createRadialGradient(cx - 3, base - 24, 3, cx, base - 18, 18);
      grad.addColorStop(0, '#9e8647');
      grad.addColorStop(0.5, '#3b454b');
      grad.addColorStop(1, '#181a1c');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, base - 18, 12 + pulse * 0.4, 16 - pulse * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7a3b2a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (key.startsWith('tendril_cluster')) {
      const f = Number(key.split('_').pop() ?? 0);
      const sway = Math.sin((f / 4) * Math.PI * 2) * 6;
      ctx.fillStyle = '#282c2b';
      ctx.beginPath();
      ctx.ellipse(cx, base - 4, 18, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d8cfb8';
      ctx.lineWidth = 3;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 5, base - 5);
        ctx.quadraticCurveTo(cx + i * 7 + sway, base - 28, cx + i * 9 - sway * 0.6, base - 46 + Math.abs(i) * 5);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#7a3b2a';
      ctx.fillRect(cx - 10, base - 24, 20, 24);
    }

    return c;
  }
}

export const spriteLoader = new SpriteLoader();
