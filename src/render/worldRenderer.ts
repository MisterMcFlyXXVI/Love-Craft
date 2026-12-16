import { spriteLoader } from '../assets/spriteLoader';
import { ITEMS, NPCS } from '../data/catalog';
import {
  computeCompoundDevotion,
  getTideLevel,
  getTimePhase,
  INTERIOR_EXIT_POS,
  INTERIOR_H,
  INTERIOR_W,
  LIGHTHOUSE_POS,
  PENINSULA_GRID,
  PENINSULA_H,
  PENINSULA_W,
  PUDDLES,
  RELIQUARY_DOOR,
  RELIQUARY_GRID,
  SANCTUM_DOOR,
  SANCTUM_GRID,
  SANCTUM_MIRROR_POS,
  SANCTUM_REST_POS,
  SUNKEN_BOAT_POS,
  TileKind,
  WORKBENCH_POS,
} from '../state/gameState';
import { FishingState, LurkerEntity, SaveState, WorldPickup } from '../types';

export interface RenderContext {
  state: SaveState;
  pickups: WorldPickup[];
  lurkers: LurkerEntity[];
  fishing: FishingState;
  aimAngle: number;
  timeSec: number;
  history: Array<{ x: number; y: number; t: number; facing: number }>;
  placementPreview: { itemId: string; tx: number; ty: number; valid: boolean; rotation: number } | null;
  playerFacing: number;
  playerMoving: boolean;
  netSwingTimer: number;
}

const TILE_W = 48;
const TILE_H = 34; // 2.5D tilted orthographic compression

export function worldToScreen(
  wx: number,
  wy: number,
  camX: number,
  camY: number,
  vw: number,
  vh: number
): { sx: number; sy: number } {
  return {
    sx: Math.round((wx - camX) * TILE_W + vw * 0.5),
    sy: Math.round((wy - camY) * TILE_H + vh * 0.5),
  };
}

export function screenToWorld(
  sx: number,
  sy: number,
  camX: number,
  camY: number,
  vw: number,
  vh: number
): { wx: number; wy: number } {
  return {
    wx: (sx - vw * 0.5) / TILE_W + camX,
    wy: (sy - vh * 0.5) / TILE_H + camY,
  };
}

export class WorldRenderer {
  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;

  constructor() {
    this.lightCanvas = document.createElement('canvas');
    this.lightCtx = this.lightCanvas.getContext('2d')!;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    vw: number,
    vh: number,
    rc: RenderContext
  ): void {
    const { state, timeSec } = rc;
    const camX = state.playerX;
    const camY = state.playerY;
    const phase = getTimePhase(state.minuteOfDay);
    const tide = getTideLevel(state.day, state.minuteOfDay);
    const devotionTotal = computeCompoundDevotion(state);

    ctx.fillStyle = '#0d0f11';
    ctx.fillRect(0, 0, vw, vh);

    const grid =
      state.location === 'peninsula'
        ? PENINSULA_GRID
        : state.location === 'sanctum'
          ? SANCTUM_GRID
          : RELIQUARY_GRID;
    const gw = state.location === 'peninsula' ? PENINSULA_W : INTERIOR_W;
    const gh = state.location === 'peninsula' ? PENINSULA_H : INTERIOR_H;

    // 1. Tile ground & wet specular reflections
    const minX = Math.max(0, Math.floor(camX - vw / TILE_W / 2 - 2));
    const maxX = Math.min(gw - 1, Math.ceil(camX + vw / TILE_W / 2 + 2));
    const minY = Math.max(0, Math.floor(camY - vh / TILE_H / 2 - 2));
    const maxY = Math.min(gh - 1, Math.ceil(camY + vh / TILE_H / 2 + 2));

    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        const tile = grid[ty][tx];
        const { sx, sy } = worldToScreen(tx, ty, camX, camY, vw, vh);
        this.drawTile(ctx, tile, tx, ty, sx, sy, state, tide, timeSec, devotionTotal);
      }
    }

    // 2. False Reflections in Puddles & Sanctum Mirror
    if (state.location === 'peninsula') {
      for (const p of PUDDLES) {
        const { sx, sy } = worldToScreen(p.tx + 0.5, p.ty + 0.5, camX, camY, vw, vh);
        this.drawPuddleWithFalseReflection(ctx, sx, sy, p.tx, p.ty, rc);
      }
    } else if (state.location === 'sanctum') {
      this.drawSanctumSpecials(ctx, camX, camY, vw, vh, rc);
    } else if (state.location === 'reliquary') {
      this.drawReliquaryWings(ctx, camX, camY, vw, vh, rc);
    }

    // 3. Depth-sorted entities (buildings, props, pickups, NPCs, player)
    const drawList: Array<{ ySort: number; draw: () => void }> = [];

    if (state.location === 'peninsula') {
      // Buildings & fixed landmarks
      drawList.push({
        ySort: SANCTUM_DOOR.ty + 0.4,
        draw: () => this.drawSanctumExterior(ctx, camX, camY, vw, vh, state, timeSec, devotionTotal),
      });
      drawList.push({
        ySort: RELIQUARY_DOOR.ty + 0.4,
        draw: () => this.drawReliquaryExterior(ctx, camX, camY, vw, vh, state, timeSec, devotionTotal),
      });
      drawList.push({
        ySort: LIGHTHOUSE_POS.ty + 0.5,
        draw: () => this.drawLighthouse(ctx, camX, camY, vw, vh, timeSec, devotionTotal),
      });
      drawList.push({
        ySort: WORKBENCH_POS.ty + 0.2,
        draw: () => this.drawWorkbench(ctx, camX, camY, vw, vh, timeSec),
      });
      drawList.push({
        ySort: SUNKEN_BOAT_POS.ty + 0.3,
        draw: () => {
          const { sx, sy } = worldToScreen(SUNKEN_BOAT_POS.tx + 0.5, SUNKEN_BOAT_POS.ty + 0.5, camX, camY, vw, vh);
          const spr = spriteLoader.getSprite('sunken_boat');
          ctx.drawImage(spr, sx - 52, sy - 66, 104, 84);
        },
      });

      // Coastal crooked pines (with seam leakage at high devotion)
      const trees: Array<[number, number]> = [
        [10, 10], [11, 17], [15, 19], [23, 10], [25, 16], [14, 3], [22, 4], [8, 16],
      ];
      for (const [ttx, tty] of trees) {
        drawList.push({
          ySort: tty + 0.3,
          draw: () => {
            const { sx, sy } = worldToScreen(ttx + 0.5, tty + 0.5, camX, camY, vw, vh);
            this.drawCrookedPine(ctx, sx, sy, ttx * 7 + tty, timeSec, devotionTotal);
          },
        });
      }

      // World pickups
      for (const pk of rc.pickups) {
        drawList.push({
          ySort: pk.ty + 0.2,
          draw: () => {
            const { sx, sy } = worldToScreen(pk.tx + 0.5, pk.ty + 0.5, camX, camY, vw, vh);
            this.drawPickup(ctx, sx, sy, pk, timeSec);
          },
        });
      }
    }

    // Placed custom props
    for (const prop of state.placedProps) {
      if (prop.location !== state.location) continue;
      drawList.push({
        ySort: prop.ty + 0.25,
        draw: () => {
          const { sx, sy } = worldToScreen(prop.tx + 0.5, prop.ty + 0.5, camX, camY, vw, vh);
          this.drawPlacedProp(ctx, sx, sy, prop.itemId, prop.rotation, timeSec, devotionTotal);
        },
      });
    }

    // Placement ghost preview
    if (rc.placementPreview) {
      const pv = rc.placementPreview;
      drawList.push({
        ySort: pv.ty + 0.28,
        draw: () => {
          const { sx, sy } = worldToScreen(pv.tx + 0.5, pv.ty + 0.5, camX, camY, vw, vh);
          ctx.save();
          ctx.globalAlpha = 0.65;
          ctx.fillStyle = pv.valid ? 'rgba(158, 134, 71, 0.35)' : 'rgba(122, 59, 42, 0.45)';
          ctx.fillRect(sx - TILE_W / 2, sy - TILE_H / 2, TILE_W, TILE_H);
          this.drawPlacedProp(ctx, sx, sy, pv.itemId, pv.rotation, timeSec, devotionTotal);
          ctx.restore();
        },
      });
    }

    // NPCs
    for (const def of NPCS) {
      if (def.homeLocation !== state.location) continue;
      const rt = state.npcs[def.id];
      const nx = rt ? rt.tx : def.tx;
      const ny = rt ? rt.ty : def.ty;
      drawList.push({
        ySort: ny + 0.35,
        draw: () => {
          const { sx, sy } = worldToScreen(nx + 0.5, ny + 0.5, camX, camY, vw, vh);
          this.drawCharacterSprite(ctx, sx, sy, def.id, rc.aimAngle, timeSec, false, state.dread, rt?.blinkSeed ?? 1);
          // Nameplate + request pip
          ctx.fillStyle = 'rgba(24, 26, 28, 0.78)';
          ctx.fillRect(sx - 34, sy - 64, 68, 14);
          ctx.fillStyle = '#d8cfb8';
          ctx.font = '10px Georgia, serif';
          ctx.textAlign = 'center';
          ctx.fillText(def.name, sx, sy - 54);
          if (rt && !rt.fulfilledToday) {
            ctx.fillStyle = '#9e8647';
            ctx.beginPath();
            ctx.arc(sx + 28, sy - 58, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        },
      });
    }

    // Player Groundskeeper
    drawList.push({
      ySort: state.playerY + 0.35,
      draw: () => {
        const { sx, sy } = worldToScreen(state.playerX, state.playerY, camX, camY, vw, vh);
        const bob = rc.playerMoving ? Math.sin(timeSec * 12) * 2.5 : 0;
        this.drawCharacterSprite(ctx, sx, sy + bob, 'player', rc.aimAngle, timeSec, true, state.dread, 0.4);
        if (rc.netSwingTimer > 0) {
          ctx.save();
          ctx.translate(sx, sy - 18);
          ctx.rotate(rc.aimAngle + (0.25 - rc.netSwingTimer) * 5.0);
          ctx.strokeStyle = '#d8cfb8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(30, 0);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(216, 207, 184, 0.65)';
          ctx.beginPath();
          ctx.arc(36, 0, 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      },
    });

    drawList.sort((a, b) => a.ySort - b.ySort);
    for (const item of drawList) item.draw();

    // Fishing line & bobber
    if (rc.fishing.active) {
      const pPos = worldToScreen(state.playerX, state.playerY, camX, camY, vw, vh);
      const bPos = worldToScreen(rc.fishing.bobX, rc.fishing.bobY, camX, camY, vw, vh);
      ctx.strokeStyle = '#d8cfb8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pPos.sx + 6, pPos.sy - 24);
      ctx.quadraticCurveTo((pPos.sx + bPos.sx) / 2, Math.min(pPos.sy, bPos.sy) - 22, bPos.sx, bPos.sy);
      ctx.stroke();

      const bobDip = rc.fishing.phase === 'biting' ? Math.sin(timeSec * 28) * 4 : Math.sin(timeSec * 3) * 1.5;
      ctx.strokeStyle = 'rgba(216, 207, 184, 0.35)';
      ctx.beginPath();
      ctx.ellipse(bPos.sx, bPos.sy + 2, 9 + Math.sin(timeSec * 4) * 3, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = rc.fishing.phase === 'biting' ? '#9e8647' : '#7a3b2a';
      ctx.beginPath();
      ctx.arc(bPos.sx, bPos.sy + bobDip, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Volumetric Ground Fog
    this.drawVolumetricFog(ctx, vw, vh, timeSec, phase, state.dread);

    // 5. Darkness & Harsh Directional Lantern Light Cone + Peripheral Lurkers
    this.drawLightingAndLurkers(ctx, vw, vh, camX, camY, rc, phase);
  }

  private drawTile(
    ctx: CanvasRenderingContext2D,
    tile: TileKind,
    tx: number,
    ty: number,
    sx: number,
    sy: number,
    state: SaveState,
    tide: string,
    timeSec: number,
    devotion: number
  ): void {
    const x = sx - TILE_W / 2;
    const y = sy - TILE_H / 2;
    const hash = ((tx * 73856093) ^ (ty * 19349663)) & 255;

    if (tile === 'deep_water' || (tile === 'shallow_water' && tide === 'high')) {
      const wave = Math.sin(timeSec * 1.6 + tx * 0.7 + ty * 0.5) * 6;
      // Oil-slick iridescence tint in dark water
      const iridR = 18 + Math.round(Math.sin(timeSec * 0.8 + tx) * 6);
      const iridG = 24 + Math.round(Math.cos(timeSec * 0.7 + ty) * 6);
      const iridB = 28 + Math.round(Math.sin(timeSec * 1.1 + tx + ty) * 7);
      ctx.fillStyle = `rgb(${iridR},${iridG},${iridB})`;
      ctx.fillRect(x, y, TILE_W + 1, TILE_H + 1);
      ctx.strokeStyle = 'rgba(158, 134, 71, 0.16)';
      ctx.beginPath();
      ctx.moveTo(x + 6, sy + wave * 0.25);
      ctx.quadraticCurveTo(sx, sy - 3 + wave * 0.25, x + TILE_W - 6, sy + wave * 0.25);
      ctx.stroke();
      return;
    }

    if (tile === 'shallow_water') {
      ctx.fillStyle = '#242c2e';
      ctx.fillRect(x, y, TILE_W + 1, TILE_H + 1);
      ctx.fillStyle = 'rgba(216, 207, 184, 0.08)';
      ctx.fillRect(x + 4, y + 6, TILE_W - 10, 4);
      return;
    }

    if (tile === 'sand') {
      ctx.fillStyle = hash % 3 === 0 ? '#5c5546' : '#524b3d';
      ctx.fillRect(x, y, TILE_W + 1, TILE_H + 1);
      ctx.fillStyle = 'rgba(216, 207, 184, 0.12)';
      ctx.fillRect(x + (hash % 24), y + (hash % 18), 3, 2);
      return;
    }

    if (tile === 'cobble') {
      ctx.fillStyle = '#272a2c';
      ctx.fillRect(x, y, TILE_W + 1, TILE_H + 1);
      // Cobblestone blocks + wet specular gleam
      ctx.strokeStyle = '#181a1c';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 2, y + 2, TILE_W / 2 - 3, TILE_H / 2 - 3);
      ctx.strokeRect(x + TILE_W / 2 + 1, y + 2, TILE_W / 2 - 3, TILE_H / 2 - 3);
      ctx.strokeRect(x + 8, y + TILE_H / 2 + 1, TILE_W - 16, TILE_H / 2 - 3);
      if (hash % 4 === 0) {
        ctx.fillStyle = 'rgba(216, 207, 184, 0.11)';
        ctx.fillRect(x + 7, y + 5, 10, 2);
      }
      return;
    }

    if (tile === 'plank' || (tile === 'bridge_gap' && state.bridgeUnlocked)) {
      ctx.fillStyle = '#3d3126';
      ctx.fillRect(x, y, TILE_W + 1, TILE_H + 1);
      ctx.strokeStyle = '#1e1915';
      for (let py = y + 4; py < y + TILE_H; py += 8) {
        ctx.beginPath();
        ctx.moveTo(x, py);
        ctx.lineTo(x + TILE_W, py);
        ctx.stroke();
      }
      return;
    }

    if (tile === 'bridge_gap') {
      ctx.fillStyle = '#14191c';
      ctx.fillRect(x, y, TILE_W + 1, TILE_H + 1);
      ctx.fillStyle = '#473629';
      ctx.fillRect(x + 4, y + 2, 10, 8);
      ctx.fillRect(x + 30, y + TILE_H - 10, 12, 8);
      return;
    }

    if (tile === 'cliff' || tile === 'incline_gap') {
      if (tile === 'incline_gap' && state.inclineUnlocked) {
        ctx.fillStyle = '#4a4337';
        ctx.fillRect(x, y, TILE_W + 1, TILE_H + 1);
        ctx.strokeStyle = '#9e8647';
        for (let step = 4; step < TILE_W; step += 10) {
          ctx.beginPath();
          ctx.moveTo(x + step, y);
          ctx.lineTo(x + step, y + TILE_H);
          ctx.stroke();
        }
        return;
      }
      ctx.fillStyle = '#222526';
      ctx.fillRect(x, y - 10, TILE_W + 1, TILE_H + 11);
      ctx.fillStyle = '#333638';
      ctx.fillRect(x, y - 10, TILE_W + 1, 14);
      if (tile === 'incline_gap') {
        ctx.fillStyle = '#7a3b2a';
        ctx.fillRect(x + 12, y, 24, 6);
      }
      return;
    }

    if (tile === 'wood_floor') {
      ctx.fillStyle = hash % 2 === 0 ? '#362b21' : '#30261d';
      ctx.fillRect(x, y, TILE_W + 1, TILE_H + 1);
      ctx.strokeStyle = '#1e1813';
      ctx.strokeRect(x, y, TILE_W, TILE_H / 2);
      return;
    }

    if (tile === 'stone_floor') {
      ctx.fillStyle = hash % 3 === 0 ? '#24282b' : '#1f2326';
      ctx.fillRect(x, y, TILE_W + 1, TILE_H + 1);
      ctx.strokeStyle = '#141719';
      ctx.strokeRect(x + 1, y + 1, TILE_W - 2, TILE_H - 2);
      return;
    }

    if (tile === 'wall') {
      ctx.fillStyle = '#17191b';
      ctx.fillRect(x, y - 12, TILE_W + 1, TILE_H + 13);
      ctx.fillStyle = '#26292c';
      ctx.fillRect(x, y - 12, TILE_W + 1, 10);
      return;
    }

    // Default muted coastal moorland grass
    ctx.fillStyle = hash % 5 === 0 ? '#33372c' : '#2d3127';
    ctx.fillRect(x, y, TILE_W + 1, TILE_H + 1);
    if (hash % 3 === 0) {
      ctx.strokeStyle = '#474a37';
      ctx.beginPath();
      ctx.moveTo(sx - 4, sy + 2);
      ctx.lineTo(sx - 6, sy - 5);
      ctx.moveTo(sx, sy + 3);
      ctx.lineTo(sx + 2, sy - 6);
      ctx.stroke();
    }
    if (devotion >= 25 && hash % 19 === 0) {
      // Seam leakage coastal barnacle patch
      ctx.fillStyle = 'rgba(216, 207, 184, 0.42)';
      ctx.beginPath();
      ctx.arc(sx + 6, sy + 3, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawPuddleWithFalseReflection(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    tx: number,
    ty: number,
    rc: RenderContext
  ): void {
    ctx.save();
    ctx.fillStyle = 'rgba(20, 26, 30, 0.85)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, 22, 12, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(158, 134, 71, 0.32)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const dist = Math.hypot(rc.state.playerX - (tx + 0.5), rc.state.playerY - (ty + 0.5));
    if (dist < 3.4) {
      // False reflection: lags 0.5s behind OR freezes distorted at high Dread
      const targetTime = rc.timeSec - 0.52;
      let refSample = rc.history[0] ?? { x: rc.state.playerX, y: rc.state.playerY, facing: rc.playerFacing };
      for (let i = rc.history.length - 1; i >= 0; i--) {
        if (rc.history[i].t <= targetTime) {
          refSample = rc.history[i];
          break;
        }
      }
      ctx.clip();
      const freezeDistortion = rc.state.dread >= 50 && Math.sin(rc.timeSec * 0.7) > 0.1;
      const rx = freezeDistortion ? sx : sx + (refSample.x - (tx + 0.5)) * 12;
      const ry = sy + 2;
      ctx.fillStyle = freezeDistortion ? 'rgba(122, 59, 42, 0.48)' : 'rgba(216, 207, 184, 0.36)';
      ctx.beginPath();
      ctx.ellipse(rx, ry, 6, freezeDistortion ? 14 : 9, 0, 0, Math.PI * 2);
      ctx.fill();
      // Watching pinprick eyes in reflection
      ctx.fillStyle = '#9e8647';
      ctx.fillRect(rx - 3, ry - 4, 2, 2);
      ctx.fillRect(rx + 2, ry - 4, 2, 2);
    }
    ctx.restore();
  }

  private drawSanctumSpecials(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
    rc: RenderContext
  ): void {
    // Exit mat
    const ex = worldToScreen(INTERIOR_EXIT_POS.tx + 0.5, INTERIOR_EXIT_POS.ty + 0.5, camX, camY, vw, vh);
    ctx.fillStyle = '#7a3b2a';
    ctx.fillRect(ex.sx - 18, ex.sy - 8, 36, 16);

    // Ornate Mirror with False Reflection
    const mir = worldToScreen(SANCTUM_MIRROR_POS.tx + 0.5, SANCTUM_MIRROR_POS.ty + 0.2, camX, camY, vw, vh);
    ctx.fillStyle = '#9e8647';
    ctx.fillRect(mir.sx - 20, mir.sy - 42, 40, 46);
    ctx.fillStyle = '#182024';
    ctx.fillRect(mir.sx - 16, mir.sy - 38, 32, 38);
    // Delayed or static uncanny reflection inside mirror
    const lag = rc.history[Math.max(0, rc.history.length - 28)];
    const offX = lag ? (lag.x - SANCTUM_MIRROR_POS.tx) * 3 : 0;
    ctx.fillStyle = 'rgba(216, 207, 184, 0.45)';
    ctx.beginPath();
    ctx.ellipse(mir.sx + Math.max(-10, Math.min(10, offX)), mir.sy - 16, 7, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9e8647';
    ctx.fillRect(mir.sx - 3, mir.sy - 22, 2, 2);
    ctx.fillRect(mir.sx + 2, mir.sy - 23, 2, 2);

    // Hearth / Rest Cot
    const rest = worldToScreen(SANCTUM_REST_POS.tx + 0.5, SANCTUM_REST_POS.ty + 0.5, camX, camY, vw, vh);
    ctx.fillStyle = '#473629';
    ctx.fillRect(rest.sx - 20, rest.sy - 16, 40, 26);
    ctx.fillStyle = '#7a3b2a';
    ctx.fillRect(rest.sx - 18, rest.sy - 14, 24, 22);
    ctx.fillStyle = '#d8cfb8';
    ctx.fillRect(rest.sx + 8, rest.sy - 12, 10, 18);
  }

  private drawReliquaryWings(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
    rc: RenderContext
  ): void {
    const ex = worldToScreen(INTERIOR_EXIT_POS.tx + 0.5, INTERIOR_EXIT_POS.ty + 0.5, camX, camY, vw, vh);
    ctx.fillStyle = '#7a3b2a';
    ctx.fillRect(ex.sx - 18, ex.sy - 8, 36, 16);

    const donations = rc.state.donations;
    const mutation = donations.length;

    // West Wing: Ichthyology Anatomical Tanks
    const ichItems = donations.filter((id) => ITEMS[id]?.museumWing === 'ichthyology');
    for (let i = 0; i < 4; i++) {
      const { sx, sy } = worldToScreen(2.8, 3.5 + i * 1.2, camX, camY, vw, vh);
      ctx.fillStyle = mutation >= 4 ? 'rgba(122, 59, 42, 0.32)' : 'rgba(158, 134, 71, 0.22)';
      ctx.fillRect(sx - 14, sy - 30, 28, 34);
      ctx.strokeStyle = '#9e8647';
      ctx.strokeRect(sx - 14, sy - 30, 28, 34);
      if (ichItems[i]) {
        ctx.fillStyle = ITEMS[ichItems[i]].color;
        ctx.beginPath();
        ctx.ellipse(sx, sy - 14 + Math.sin(rc.timeSec * 2 + i) * 3, 9, 5, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // East Wing: Entomology Glass Jars
    const entItems = donations.filter((id) => ITEMS[id]?.museumWing === 'entomology');
    for (let i = 0; i < 4; i++) {
      const { sx, sy } = worldToScreen(10.8, 3.5 + i * 1.2, camX, camY, vw, vh);
      ctx.fillStyle = 'rgba(216, 207, 184, 0.14)';
      ctx.fillRect(sx - 12, sy - 26, 24, 30);
      ctx.strokeStyle = '#d8cfb8';
      ctx.strokeRect(sx - 12, sy - 26, 24, 30);
      if (entItems[i]) {
        ctx.fillStyle = ITEMS[entItems[i]].color;
        ctx.beginPath();
        ctx.arc(sx, sy - 12, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // North Wing: Lithic Relics Pedestals
    const litItems = donations.filter((id) => ITEMS[id]?.museumWing === 'lithic');
    for (let i = 0; i < 3; i++) {
      const { sx, sy } = worldToScreen(5.5 + i * 1.4, 3.2, camX, camY, vw, vh);
      ctx.fillStyle = '#2d3134';
      ctx.fillRect(sx - 12, sy - 16, 24, 20);
      if (litItems[i]) {
        ctx.fillStyle = ITEMS[litItems[i]].color;
        ctx.beginPath();
        ctx.arc(sx, sy - 22, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Mutating Reliquary veins when collection grows
    if (mutation >= 2) {
      const center = worldToScreen(7, 5, camX, camY, vw, vh);
      ctx.strokeStyle = mutation >= 5 ? 'rgba(122, 59, 42, 0.5)' : 'rgba(216, 207, 184, 0.25)';
      ctx.lineWidth = 2;
      for (let t = 0; t < Math.min(8, mutation); t++) {
        const ang = (t / 8) * Math.PI * 2 + Math.sin(rc.timeSec * 0.7) * 0.12;
        ctx.beginPath();
        ctx.moveTo(center.sx, center.sy);
        ctx.quadraticCurveTo(
          center.sx + Math.cos(ang) * 45,
          center.sy + Math.sin(ang) * 28,
          center.sx + Math.cos(ang + 0.3) * 85,
          center.sy + Math.sin(ang + 0.3) * 55
        );
        ctx.stroke();
      }
    }
  }

  private drawSanctumExterior(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
    state: SaveState,
    timeSec: number,
    devotion: number
  ): void {
    const { sx, sy } = worldToScreen(SANCTUM_DOOR.tx + 0.5, SANCTUM_DOOR.ty, camX, camY, vw, vh);
    const tier = state.manorTier;
    const w = tier === 0 ? 116 : tier === 1 ? 136 : 156;
    const h = tier === 0 ? 74 : tier === 1 ? 92 : 114;

    // Walls
    ctx.fillStyle = tier === 2 ? '#232528' : '#3a3026';
    ctx.fillRect(sx - w / 2, sy - h, w, h);
    // Pitched gothic roof
    ctx.fillStyle = tier === 2 ? '#151719' : '#25211d';
    ctx.beginPath();
    ctx.moveTo(sx - w / 2 - 10, sy - h);
    ctx.lineTo(sx, sy - h - (tier === 2 ? 48 : 34));
    ctx.lineTo(sx + w / 2 + 10, sy - h);
    ctx.closePath();
    ctx.fill();
    if (tier === 2) {
      // Gothic spire
      ctx.fillStyle = '#7a3b2a';
      ctx.fillRect(sx - 3, sy - h - 66, 6, 20);
    }
    // Glowing ochre windows & doorway
    ctx.fillStyle = '#9e8647';
    ctx.fillRect(sx - w / 3, sy - h + 20, 18, 22);
    ctx.fillRect(sx + w / 3 - 18, sy - h + 20, 18, 22);
    ctx.fillStyle = '#181410';
    ctx.fillRect(sx - 13, sy - 38, 26, 38);
    ctx.strokeStyle = '#9e8647';
    ctx.strokeRect(sx - 13, sy - 38, 26, 38);

    this.drawSeamLeakage(ctx, sx, sy - 10, w * 0.45, timeSec, devotion);

    ctx.fillStyle = '#d8cfb8';
    ctx.font = '10px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(tier === 0 ? 'Sanctum Shack' : tier === 1 ? 'Salt-Timber Cottage' : 'Gothic Manor', sx, sy + 14);
  }

  private drawReliquaryExterior(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
    state: SaveState,
    timeSec: number,
    devotion: number
  ): void {
    const { sx, sy } = worldToScreen(RELIQUARY_DOOR.tx + 0.5, RELIQUARY_DOOR.ty, camX, camY, vw, vh);
    ctx.fillStyle = '#292d30';
    ctx.fillRect(sx - 68, sy - 82, 136, 82);
    ctx.fillStyle = '#191c1e';
    ctx.beginPath();
    ctx.moveTo(sx - 76, sy - 82);
    ctx.lineTo(sx, sy - 122);
    ctx.lineTo(sx + 76, sy - 82);
    ctx.closePath();
    ctx.fill();
    // Stained ochre rose window
    ctx.fillStyle = state.donations.length >= 4 ? '#7a3b2a' : '#9e8647';
    ctx.beginPath();
    ctx.arc(sx, sy - 64, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#15181a';
    ctx.fillRect(sx - 14, sy - 38, 28, 38);

    this.drawSeamLeakage(ctx, sx, sy - 12, 55, timeSec, devotion + state.donations.length * 6);
    ctx.fillStyle = '#d8cfb8';
    ctx.font = '10px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('The Reliquary', sx, sy + 14);
  }

  private drawLighthouse(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
    timeSec: number,
    devotion: number
  ): void {
    const { sx, sy } = worldToScreen(LIGHTHOUSE_POS.tx + 0.5, LIGHTHOUSE_POS.ty + 0.5, camX, camY, vw, vh);
    ctx.fillStyle = '#5a554c';
    ctx.beginPath();
    ctx.moveTo(sx - 22, sy);
    ctx.lineTo(sx - 12, sy - 115);
    ctx.lineTo(sx + 12, sy - 115);
    ctx.lineTo(sx + 22, sy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7a3b2a';
    ctx.fillRect(sx - 14, sy - 68, 28, 16);
    ctx.fillStyle = '#9e8647';
    ctx.fillRect(sx - 12, sy - 130, 24, 16);
    // Sweeping lighthouse beam
    const ang = timeSec * 0.55;
    ctx.save();
    ctx.translate(sx, sy - 122);
    ctx.rotate(ang);
    const beam = ctx.createLinearGradient(0, 0, 220, 0);
    beam.addColorStop(0, 'rgba(158, 134, 71, 0.34)');
    beam.addColorStop(1, 'rgba(158, 134, 71, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(220, -45);
    ctx.lineTo(220, 45);
    ctx.lineTo(0, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    this.drawSeamLeakage(ctx, sx, sy - 14, 18, timeSec, devotion);
  }

  private drawWorkbench(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
    timeSec: number
  ): void {
    const { sx, sy } = worldToScreen(WORKBENCH_POS.tx + 0.5, WORKBENCH_POS.ty + 0.5, camX, camY, vw, vh);
    ctx.fillStyle = '#4a3828';
    ctx.fillRect(sx - 18, sy - 20, 36, 22);
    ctx.fillStyle = '#7a3b2a';
    ctx.fillRect(sx - 14, sy - 24, 10, 6);
    ctx.fillStyle = `rgba(158, 134, 71, ${0.7 + Math.sin(timeSec * 5) * 0.2})`;
    ctx.beginPath();
    ctx.arc(sx + 10, sy - 24, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8cfb8';
    ctx.font = '9px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Workbench', sx, sy + 14);
  }

  private drawCrookedPine(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    seed: number,
    timeSec: number,
    devotion: number
  ): void {
    const lean = ((seed % 7) - 3) * 2.5 + Math.sin(timeSec * 1.4 + seed) * 1.6;
    ctx.fillStyle = 'rgba(10, 12, 14, 0.45)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2d251e';
    ctx.fillRect(sx - 4, sy - 38, 8, 40);
    ctx.fillStyle = '#222b23';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(sx + lean * (i * 0.35), sy - 74 + i * 14);
      ctx.lineTo(sx - 20 + i * 2, sy - 46 + i * 14);
      ctx.lineTo(sx + 20 - i * 2, sy - 46 + i * 14);
      ctx.closePath();
      ctx.fill();
    }
    this.drawSeamLeakage(ctx, sx, sy - 16, 12, timeSec, devotion);
  }

  /** Seam leakage: pale tendrils, barnacles, and creeping coastal insects */
  private drawSeamLeakage(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    spread: number,
    timeSec: number,
    devotion: number
  ): void {
    if (devotion < 18) return;
    const count = Math.min(6, Math.floor((devotion - 12) / 10));
    ctx.strokeStyle = 'rgba(216, 207, 184, 0.55)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < count; i++) {
      const ox = Math.sin(i * 2.3) * spread;
      const sway = Math.sin(timeSec * 2.4 + i) * 4;
      ctx.beginPath();
      ctx.moveTo(sx + ox, sy);
      ctx.quadraticCurveTo(sx + ox + sway, sy - 7, sx + ox - sway * 0.5, sy - 13);
      ctx.stroke();
      // Tiny crawling insect dot
      ctx.fillStyle = '#7a3b2a';
      ctx.fillRect(sx + ox + Math.sin(timeSec * 3.5 + i) * 5, sy - 4 - ((timeSec * 8 + i * 4) % 10), 2, 2);
    }
  }

  private drawPickup(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    pk: WorldPickup,
    timeSec: number
  ): void {
    const item = ITEMS[pk.itemId];
    if (!item) return;
    const bob = Math.sin(timeSec * 2.6 + pk.bobSeed) * 2.5;
    if (item.spriteKey && item.animatedFrames) {
      const frame = Math.floor(timeSec * 3.2 + pk.bobSeed) % item.animatedFrames;
      const spr = spriteLoader.getAnimatedSprite(item.spriteKey, frame);
      ctx.drawImage(spr, sx - 24, sy - 38 + bob, 48, 48);
      return;
    }
    ctx.fillStyle = 'rgba(10, 12, 14, 0.45)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (pk.kind === 'bug') {
      const fx = sx + Math.sin(timeSec * 5 + pk.bobSeed) * 5;
      const fy = sy - 14 + Math.cos(timeSec * 6 + pk.bobSeed) * 3;
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.ellipse(fx, fy, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(216, 207, 184, 0.6)';
      ctx.beginPath();
      ctx.ellipse(fx - 3, fy - 3, 4, 2, -0.5, 0, Math.PI * 2);
      ctx.ellipse(fx + 3, fy - 3, 4, 2, 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.arc(sx, sy - 6 + bob, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d8cfb8';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  private drawPlacedProp(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    itemId: string,
    rotation: number,
    timeSec: number,
    devotion: number
  ): void {
    const item = ITEMS[itemId];
    if (!item) return;

    ctx.save();
    ctx.translate(sx, sy);
    if (rotation === 1 || rotation === 3) {
      ctx.scale(-1, 1);
    }

    if (item.spriteKey) {
      const spr = item.animatedFrames
        ? spriteLoader.getAnimatedSprite(item.spriteKey, Math.floor(timeSec * 3.5))
        : spriteLoader.getSprite(item.spriteKey);
      ctx.drawImage(spr, -34, -64, 68, 68);
    } else if (itemId === 'sunken_lantern') {
      ctx.fillStyle = '#222528';
      ctx.fillRect(-3, -34, 6, 34);
      ctx.fillStyle = '#9e8647';
      ctx.fillRect(-7, -42, 14, 12);
    } else if (itemId === 'bone_fence') {
      ctx.fillStyle = '#d8cfb8';
      ctx.fillRect(-16, -24, 5, 24);
      ctx.fillRect(11, -24, 5, 24);
      ctx.fillRect(-18, -16, 36, 4);
    } else {
      ctx.fillStyle = item.color;
      ctx.fillRect(-14, -22, 28, 22);
    }
    ctx.restore();

    if (devotion >= 35) {
      this.drawSeamLeakage(ctx, sx, sy - 8, 12, timeSec, devotion);
    }
  }

  /** Character sprites with subtle anatomical wrongness & asynchronous blinking */
  private drawCharacterSprite(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    id: string,
    aimAngle: number,
    timeSec: number,
    isPlayer: boolean,
    dread: number,
    blinkSeed: number
  ): void {
    // Ground shadow
    ctx.fillStyle = 'rgba(10, 12, 14, 0.55)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    const coatMap: Record<string, string> = {
      player: '#2f3538',
      barnaby: '#8e773e',
      vespera: '#342e30',
      gideon: '#4b5052',
      mordecai: '#534739',
      malakor: '#1c1f22',
    };
    const coat = coatMap[id] ?? '#3a3c3e';

    // Body / coat
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy);
    ctx.lineTo(sx - 9, sy - 28);
    ctx.lineTo(sx + 9, sy - 28);
    ctx.lineTo(sx + 12, sy);
    ctx.closePath();
    ctx.fill();

    // Elongated multi-jointed pale fingers
    ctx.strokeStyle = '#c8c0ab';
    ctx.lineWidth = 1.6;
    const fingerReach = isPlayer ? 10 : 12;
    ctx.beginPath();
    ctx.moveTo(sx - 10, sy - 16);
    ctx.lineTo(sx - 14, sy - 9);
    ctx.lineTo(sx - 13, sy - 9 + fingerReach * 0.6);
    ctx.moveTo(sx + 10, sy - 16);
    ctx.lineTo(sx + 14, sy - 9);
    ctx.lineTo(sx + 13, sy - 9 + fingerReach * 0.6);
    ctx.stroke();

    // Pale wet head
    ctx.fillStyle = '#c9c2ad';
    ctx.beginPath();
    ctx.ellipse(sx, sy - 35, 9.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wet translucent sheen
    ctx.fillStyle = 'rgba(255, 255, 240, 0.22)';
    ctx.beginPath();
    ctx.ellipse(sx + 3, sy - 39, 3, 4.5, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Hat / hood silhouettes
    if (isPlayer) {
      ctx.fillStyle = '#1d2022';
      ctx.fillRect(sx - 12, sy - 44, 24, 4);
      ctx.fillRect(sx - 8, sy - 51, 16, 8);
    } else if (id === 'barnaby') {
      ctx.fillStyle = '#9e8647';
      ctx.beginPath();
      ctx.moveTo(sx - 13, sy - 42);
      ctx.lineTo(sx, sy - 51);
      ctx.lineTo(sx + 13, sy - 42);
      ctx.closePath();
      ctx.fill();
    }

    // Asynchronous blinking eyes tracking aim/cursor
    const blinkL = Math.sin(timeSec * 1.3 + blinkSeed) > 0.96;
    const blinkR = Math.sin(timeSec * 1.7 + blinkSeed + 1.9) > 0.96;
    const lookX = Math.cos(aimAngle) * 1.4;
    const lookY = Math.sin(aimAngle) * 1.1;
    const eyeCol = dread > 65 && !isPlayer ? '#7a3b2a' : '#181a1c';

    ctx.fillStyle = eyeCol;
    if (!blinkL) ctx.fillRect(sx - 5 + lookX, sy - 37 + lookY, 2.5, 3);
    else ctx.fillRect(sx - 5, sy - 35.5, 3, 1);

    if (!blinkR) ctx.fillRect(sx + 2.5 + lookX, sy - 38 + lookY, 2.5, 3);
    else ctx.fillRect(sx + 2.5, sy - 36.5, 3, 1);
  }

  private drawVolumetricFog(
    ctx: CanvasRenderingContext2D,
    vw: number,
    vh: number,
    timeSec: number,
    phase: string,
    dread: number
  ): void {
    const baseAlpha = phase === 'afternoon' ? 0.14 : phase === 'witching' ? 0.22 : 0.16;
    const alpha = Math.min(0.32, baseAlpha + (dread / 100) * 0.1);
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const fx = ((timeSec * (14 + i * 3) + i * 240) % (vw + 320)) - 160;
      const fy = ((i * 117) % vh);
      const grad = ctx.createRadialGradient(fx, fy, 10, fx, fy, 150);
      grad.addColorStop(0, `rgba(216, 207, 184, ${alpha})`);
      grad.addColorStop(1, 'rgba(216, 207, 184, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(fx - 150, fy - 150, 300, 300);
    }
    ctx.restore();
  }

  private drawLightingAndLurkers(
    ctx: CanvasRenderingContext2D,
    vw: number,
    vh: number,
    camX: number,
    camY: number,
    rc: RenderContext,
    phase: string
  ): void {
    if (this.lightCanvas.width !== vw || this.lightCanvas.height !== vh) {
      this.lightCanvas.width = vw;
      this.lightCanvas.height = vh;
    }

    const darknessByPhase: Record<string, string> = {
      dawn: 'rgba(18, 22, 26, 0.42)',
      afternoon: 'rgba(22, 26, 28, 0.34)',
      dusk: 'rgba(26, 14, 14, 0.68)',
      witching: 'rgba(8, 10, 12, 0.86)',
    };
    const lctx = this.lightCtx;
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, vw, vh);
    lctx.fillStyle = darknessByPhase[phase] ?? 'rgba(10, 12, 14, 0.72)';
    lctx.fillRect(0, 0, vw, vh);

    // Cut out player ambient glow + directional lantern cone
    const pPos = worldToScreen(rc.state.playerX, rc.state.playerY, camX, camY, vw, vh);
    lctx.globalCompositeOperation = 'destination-out';

    const selfGlow = lctx.createRadialGradient(pPos.sx, pPos.sy - 16, 8, pPos.sx, pPos.sy - 16, 85);
    selfGlow.addColorStop(0, 'rgba(0,0,0,0.92)');
    selfGlow.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = selfGlow;
    lctx.beginPath();
    lctx.arc(pPos.sx, pPos.sy - 16, 85, 0, Math.PI * 2);
    lctx.fill();

    // Harsh directional lantern beam
    const coneLen = rc.state.activeTool === 'lantern' ? 275 : 210;
    const spread = rc.state.activeTool === 'lantern' ? 0.46 : 0.36;
    const coneGrad = lctx.createRadialGradient(pPos.sx, pPos.sy - 16, 12, pPos.sx, pPos.sy - 16, coneLen);
    coneGrad.addColorStop(0, 'rgba(0,0,0,0.98)');
    coneGrad.addColorStop(0.7, 'rgba(0,0,0,0.72)');
    coneGrad.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = coneGrad;
    lctx.beginPath();
    lctx.moveTo(pPos.sx, pPos.sy - 16);
    lctx.arc(pPos.sx, pPos.sy - 16, coneLen, rc.aimAngle - spread, rc.aimAngle + spread);
    lctx.closePath();
    lctx.fill();

    // Warm light pools from placed lanterns/shrines/workbench
    const lightSources: Array<{ tx: number; ty: number; r: number }> = [];
    if (rc.state.location === 'peninsula') {
      lightSources.push({ tx: WORKBENCH_POS.tx + 0.5, ty: WORKBENCH_POS.ty + 0.5, r: 95 });
      lightSources.push({ tx: SANCTUM_DOOR.tx + 0.5, ty: SANCTUM_DOOR.ty, r: 85 });
      lightSources.push({ tx: RELIQUARY_DOOR.tx + 0.5, ty: RELIQUARY_DOOR.ty, r: 85 });
    }
    for (const p of rc.state.placedProps) {
      if (p.location !== rc.state.location) continue;
      if (p.itemId === 'sunken_lantern' || p.itemId === 'stained_shrine' || p.itemId === 'ritual_altar') {
        lightSources.push({ tx: p.tx + 0.5, ty: p.ty + 0.5, r: 105 });
      }
    }
    for (const ls of lightSources) {
      const sp = worldToScreen(ls.tx, ls.ty, camX, camY, vw, vh);
      const g = lctx.createRadialGradient(sp.sx, sp.sy - 14, 6, sp.sx, sp.sy - 14, ls.r);
      g.addColorStop(0, 'rgba(0,0,0,0.88)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(sp.sx, sp.sy - 14, ls.r, 0, Math.PI * 2);
      lctx.fill();
    }

    // Composite darkness layer
    ctx.drawImage(this.lightCanvas, 0, 0);

    // Subtle warm ochre tint inside lantern cone
    ctx.save();
    ctx.fillStyle = 'rgba(158, 134, 71, 0.08)';
    ctx.beginPath();
    ctx.moveTo(pPos.sx, pPos.sy - 16);
    ctx.arc(pPos.sx, pPos.sy - 16, coneLen * 0.85, rc.aimAngle - spread * 0.85, rc.aimAngle + spread * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Peripheral Lurkers strictly outside the lantern cone
    for (const lk of rc.lurkers) {
      const lp = worldToScreen(lk.x, lk.y, camX, camY, vw, vh);
      ctx.save();
      ctx.globalAlpha = lk.alpha;
      ctx.fillStyle = '#070809';
      ctx.beginPath();
      ctx.ellipse(lp.sx, lp.sy - 35 * lk.scale, 16 * lk.scale, 58 * lk.scale, 0, 0, Math.PI * 2);
      ctx.fill();
      // Watching pale ochre eyes in the dark
      ctx.fillStyle = '#d8cfb8';
      for (let e = 0; e < lk.eyeCount; e++) {
        const ex = lp.sx + ((e % 3) - 1) * 7;
        const ey = lp.sy - 62 * lk.scale + Math.floor(e / 3) * 8;
        ctx.fillRect(ex, ey, 3, 2);
      }
      ctx.restore();
    }
  }
}
