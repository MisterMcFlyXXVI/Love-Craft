import './ui/style.css';
import { soundEngine } from './audio/soundEngine';
import { ITEMS, NPCS, RECIPES } from './data/catalog';
import { RenderContext, World3D } from './render3d/world3d';
import {
  addItem,
  assignChoreEffect,
  computeCompoundDevotion,
  createInitialState,
  getPhaseLabel,
  getTideLevel,
  getTimePhase,
  INTERIOR_EXIT_POS,
  isNearWater,
  isTileWalkable,
  loadState,
  PENINSULA_H,
  PENINSULA_W,
  RELIQUARY_DOOR,
  removeItem,
  SANCTUM_DOOR,
  SANCTUM_REST_POS,
  SAVE_KEY,
  saveState,
  spawnPickups,
  WORKBENCH_POS,
} from './state/gameState';
import { ChoreType, FishingState, LurkerEntity, SaveState, ToolId, WorldPickup } from './types';
import { PortraitOverlay } from './ui/portraitCanvas';

const root = document.getElementById('app')!;

root.innerHTML = `
  <div class="game-shell" id="game-shell">
    <canvas class="viewport-canvas" id="scene-3d"></canvas>
    <div class="label-layer" id="label-layer"></div>

    <div class="title-screen" id="title-screen">
      <div class="title-card">
        <img class="title-sigil" src="./assets/ui/eldritch_sigil.png" alt="Eldritch Sigil" />
        <h1>Drowned Hollow</h1>
        <p class="title-subtitle">Cozy Coastal Life-Sim &amp; Cosmic Dread</p>
        <div class="btn-row">
          <button class="eldritch-btn primary" id="btn-start-new">Begin New Vigil</button>
          <button class="eldritch-btn" id="btn-continue" style="display:none;">Continue Vigil</button>
        </div>
      </div>
    </div>

    <div class="hud-top" id="hud-top" style="display:none;">
      <div class="hud-pill">
        <div id="hud-clock">Day 1 · Salt Dawn · Low Tide</div>
        <div class="stat-meters">
          <div>
            Sanity <span id="val-sanity">88</span>%
            <div class="meter-bar"><div class="meter-fill" id="bar-sanity" style="width:88%;background:#d8cfb8;"></div></div>
          </div>
          <div>
            Dread <span id="val-dread">16</span>%
            <div class="meter-bar"><div class="meter-fill" id="bar-dread" style="width:16%;background:#7a3b2a;"></div></div>
          </div>
          <div>
            Devotion <span id="val-devotion">12</span> · Teeth <span id="val-teeth">30</span> · Pearls <span id="val-pearls">1</span>
          </div>
        </div>
      </div>
      <div class="hud-actions">
        <button class="eldritch-btn" id="btn-inv">Bag (I)</button>
        <button class="eldritch-btn" id="btn-craft">Craft (C)</button>
        <button class="eldritch-btn" id="btn-museum">Reliquary (M)</button>
        <button class="eldritch-btn" id="btn-sigil">Sigil (Q)</button>
        <button class="eldritch-btn" id="btn-mute">Mute</button>
        <button class="eldritch-btn" id="btn-save">Save</button>
      </div>
    </div>

    <div class="toast-banner" id="toast-banner"></div>
    <div class="context-prompt" id="context-prompt" style="display:none;"></div>

    <div class="fishing-hud" id="fishing-hud" style="display:none;">
      <div id="fishing-label">Waiting for a bite...</div>
      <div class="fishing-track"><div class="fishing-fill" id="fishing-progress" style="width:0%;"></div></div>
      <div class="fishing-track"><div class="fishing-fill" id="fishing-tension" style="width:20%;background:#7a3b2a;"></div></div>
    </div>

    <div class="dialogue-box" id="dialogue-box" style="display:none;">
      <canvas class="portrait-frame" id="portrait-canvas" width="128" height="128"></canvas>
      <div class="dialogue-body">
        <div>
          <div class="dialogue-speaker" id="dlg-speaker"></div>
          <div class="dialogue-text" id="dlg-text"></div>
        </div>
        <div class="dialogue-choices" id="dlg-choices"></div>
      </div>
    </div>

    <div class="modal-backdrop" id="modal-backdrop" style="display:none;">
      <div class="modal-panel">
        <div class="modal-header">
          <h2 id="modal-title">Satchel</h2>
          <button class="eldritch-btn" id="btn-modal-close">Close (Esc)</button>
        </div>
        <div id="modal-content"></div>
      </div>
    </div>

    <div class="hud-bottom" id="hud-bottom" style="display:none;">
      <button class="tool-btn active" data-tool="hand">1 Hand</button>
      <button class="tool-btn" data-tool="net">2 Net</button>
      <button class="tool-btn" data-tool="rod">3 Rod</button>
      <button class="tool-btn" data-tool="lantern">4 Lantern</button>
      <button class="tool-btn" id="btn-rotate-prop" style="display:none;">Rotate (R)</button>
      <button class="tool-btn" id="btn-cancel-place" style="display:none;">Cancel</button>
    </div>

    <div class="touch-controls" id="touch-controls">
      <div class="joystick-base" id="joystick-base"><div class="joystick-knob" id="joystick-knob"></div></div>
      <button class="touch-action-btn" id="touch-action">ACT</button>
    </div>
  </div>
`;

const scene3d = document.getElementById('scene-3d') as HTMLCanvasElement;
const labelLayer = document.getElementById('label-layer')!;
// Three.js GameCube diorama. Loads the baked GLBs (or procedural fallbacks) asynchronously; the title screen shows meanwhile.
let world: World3D | null = null;
World3D.create(scene3d, labelLayer).then(
  (w) => {
    world = w;
  },
  (err) => {
    console.error('3D world failed to start', err);
    showToast('WebGL is unavailable in this browser.');
  }
);
const portraitOverlay = new PortraitOverlay();

let state: SaveState = loadState();
let started = false;
let pickups: WorldPickup[] = spawnPickups(state);
let lurkers: LurkerEntity[] = [];
let playerFacing = 0;
let aimAngle = 0;
let pointerNormX = 0.5;
let pointerNormY = 0.5;
let timeSec = 0;
let flashIntensity = 0;
let netSwingTimer = 0;
let stepAccum = 0;
let lastSpawnCheck = 0;
let placementItemId: string | null = null;
let placementRotation: 0 | 1 | 2 | 3 = 0;
let activeModal: 'inventory' | 'craft' | 'museum' | null = null;

const history: Array<{ x: number; y: number; t: number; facing: number }> = [];

const fishing: FishingState = {
  active: false,
  phase: 'waiting',
  bobX: 0,
  bobY: 0,
  waitTimer: 0,
  biteTimer: 0,
  tension: 25,
  progress: 0,
  targetFishId: 'codling',
};

// Active Dialogue state
let activeDialogueNpcId: string | null = null;
let dlgFullText = '';
let dlgShownChars = 0;
let dlgCharTimer = 0;

// UI element handles
const titleScreen = document.getElementById('title-screen')!;
const btnContinue = document.getElementById('btn-continue')!;
const hudTop = document.getElementById('hud-top')!;
const hudBottom = document.getElementById('hud-bottom')!;
const toastEl = document.getElementById('toast-banner')!;
const contextPromptEl = document.getElementById('context-prompt')!;
const fishingHudEl = document.getElementById('fishing-hud')!;
const dialogueBoxEl = document.getElementById('dialogue-box')!;
const portraitCanvas = document.getElementById('portrait-canvas') as HTMLCanvasElement;
const modalBackdrop = document.getElementById('modal-backdrop')!;
const modalTitle = document.getElementById('modal-title')!;
const modalContent = document.getElementById('modal-content')!;
const touchControlsEl = document.getElementById('touch-controls')!;

if (localStorage.getItem(SAVE_KEY)) {
  btnContinue.style.display = 'inline-block';
}

let toastTimer = 0;
function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.add('visible');
  toastTimer = 3.2;
}

function beginGame(reset: boolean): void {
  soundEngine.unlock();
  if (reset) {
    state = createInitialState();
    saveState(state);
  } else {
    state = loadState();
  }
  soundEngine.setMuted(state.muted);
  pickups = spawnPickups(state);
  started = true;
  titleScreen.style.display = 'none';
  hudTop.style.display = 'flex';
  hudBottom.style.display = 'flex';
  checkTouchMode();
  showToast('Welcome to Drowned Hollow, Groundskeeper.');
}

document.getElementById('btn-start-new')!.addEventListener('click', () => beginGame(true));
btnContinue.addEventListener('click', () => beginGame(false));

function checkTouchMode(): void {
  const isNarrow = window.innerWidth <= 760 || 'ontouchstart' in window;
  touchControlsEl.classList.toggle('enabled', started && isNarrow);
}
window.addEventListener('resize', checkTouchMode);

// Input tracking
const keys = new Set<string>();
let joyX = 0;
let joyY = 0;

window.addEventListener('keydown', (e) => {
  if (!started) return;
  const k = e.key.toLowerCase();
  keys.add(k);

  if (k === 'escape') {
    if (activeModal) closeModal();
    else if (activeDialogueNpcId) closeDialogue();
    else if (placementItemId) cancelPlacement();
    else if (fishing.active) fishing.active = false;
    return;
  }
  if (activeModal || activeDialogueNpcId) {
    if ((k === 'e' || k === ' ') && activeDialogueNpcId && dlgShownChars < dlgFullText.length) {
      dlgShownChars = dlgFullText.length;
      renderDialogueText();
    }
    return;
  }

  if (k === '1') selectTool('hand');
  else if (k === '2') selectTool('net');
  else if (k === '3') selectTool('rod');
  else if (k === '4') selectTool('lantern');
  else if (k === 'i') openModal('inventory');
  else if (k === 'c') openModal('craft');
  else if (k === 'm') openModal('museum');
  else if (k === 'q') triggerElderSigil();
  else if (k === 'r' && placementItemId) {
    placementRotation = ((placementRotation + 1) % 4) as 0 | 1 | 2 | 3;
    showToast('Rotated prop');
  } else if (k === 'e' || k === ' ') {
    e.preventDefault();
    performContextAction();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
});

function updateAimFromClient(cx: number, cy: number): void {
  const w = window.innerWidth || 1;
  const h = window.innerHeight || 1;
  pointerNormX = cx / w;
  pointerNormY = cy / h;
  aimAngle = Math.atan2(cy - h * 0.5, cx - w * 0.5);
  playerFacing = aimAngle;
}

window.addEventListener('mousemove', (e) => updateAimFromClient(e.clientX, e.clientY));

scene3d.addEventListener('click', (e) => handleCanvasClick(e.clientX, e.clientY));

function handleCanvasClick(cx: number, cy: number): void {
  if (!started || activeModal || activeDialogueNpcId) return;
  soundEngine.unlock();
  updateAimFromClient(cx, cy);
  if (placementItemId) {
    if (!world) return;
    const { wx, wy } = world.pickTile(cx, cy, state.location === 'sanctum' ? 'sanctum' : 'peninsula');
    placePropAt(Math.floor(wx), Math.floor(wy));
    return;
  }
  performContextAction();
}

// Virtual Joystick
const joyBase = document.getElementById('joystick-base')!;
const joyKnob = document.getElementById('joystick-knob')!;
let joyPointerId: number | null = null;

function handleJoyMove(cx: number, cy: number): void {
  const rect = joyBase.getBoundingClientRect();
  const dx = cx - (rect.left + rect.width / 2);
  const dy = cy - (rect.top + rect.height / 2);
  const maxR = rect.width * 0.42;
  const d = Math.hypot(dx, dy);
  const clamped = Math.min(maxR, d);
  const ang = Math.atan2(dy, dx);
  joyX = d > 6 ? (Math.cos(ang) * clamped) / maxR : 0;
  joyY = d > 6 ? (Math.sin(ang) * clamped) / maxR : 0;
  joyKnob.style.transform = `translate(${Math.cos(ang) * clamped}px, ${Math.sin(ang) * clamped}px)`;
  if (d > 6) {
    aimAngle = ang;
    playerFacing = ang;
  }
}

joyBase.addEventListener('pointerdown', (e) => {
  soundEngine.unlock();
  joyPointerId = e.pointerId;
  joyBase.setPointerCapture(e.pointerId);
  handleJoyMove(e.clientX, e.clientY);
});
joyBase.addEventListener('pointermove', (e) => {
  if (e.pointerId === joyPointerId) handleJoyMove(e.clientX, e.clientY);
});
joyBase.addEventListener('pointerup', () => {
  joyPointerId = null;
  joyX = 0;
  joyY = 0;
  joyKnob.style.transform = 'translate(0, 0)';
});
document.getElementById('touch-action')!.addEventListener('click', () => {
  soundEngine.unlock();
  performContextAction();
});

// HUD button bindings
document.querySelectorAll<HTMLButtonElement>('.tool-btn[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => selectTool(btn.dataset.tool as ToolId));
});
document.getElementById('btn-inv')!.addEventListener('click', () => openModal('inventory'));
document.getElementById('btn-craft')!.addEventListener('click', () => openModal('craft'));
document.getElementById('btn-museum')!.addEventListener('click', () => openModal('museum'));
document.getElementById('btn-sigil')!.addEventListener('click', () => triggerElderSigil());
document.getElementById('btn-mute')!.addEventListener('click', () => {
  state.muted = !state.muted;
  soundEngine.setMuted(state.muted);
  document.getElementById('btn-mute')!.textContent = state.muted ? 'Unmute' : 'Mute';
  saveState(state);
});
document.getElementById('btn-save')!.addEventListener('click', () => {
  saveState(state);
  showToast('Vigil saved to localStorage.');
});
document.getElementById('btn-modal-close')!.addEventListener('click', closeModal);
document.getElementById('btn-rotate-prop')!.addEventListener('click', () => {
  placementRotation = ((placementRotation + 1) % 4) as 0 | 1 | 2 | 3;
});
document.getElementById('btn-cancel-place')!.addEventListener('click', cancelPlacement);

function selectTool(tool: ToolId): void {
  state.activeTool = tool;
  if (fishing.active && tool !== 'rod') {
    fishing.active = false;
  }
  document.querySelectorAll<HTMLButtonElement>('.tool-btn[data-tool]').forEach((b) => {
    b.classList.toggle('active', b.dataset.tool === tool);
  });
}

function triggerElderSigil(): void {
  soundEngine.unlock();
  soundEngine.playSfx('sigil');
  soundEngine.playSfx('thunder');
  flashIntensity = 1.0;
  state.devotion += 6;
  state.dread = Math.min(100, state.dread + 14);
  state.sanity = Math.max(5, state.sanity - 8);
  showToast('Elder Sigil invoked! (+6 Devotion, +14 Dread)');
  saveState(state);
}

function startPlacement(itemId: string): void {
  if (state.location === 'reliquary') {
    showToast('Archivist Mordecai forbids redecorating The Reliquary.');
    return;
  }
  placementItemId = itemId;
  placementRotation = 0;
  closeModal();
  document.getElementById('btn-rotate-prop')!.style.display = 'inline-block';
  document.getElementById('btn-cancel-place')!.style.display = 'inline-block';
  showToast(`Placing ${ITEMS[itemId].name}. Click tile or press E; R to rotate.`);
}

function cancelPlacement(): void {
  placementItemId = null;
  document.getElementById('btn-rotate-prop')!.style.display = 'none';
  document.getElementById('btn-cancel-place')!.style.display = 'none';
}

function placePropAt(tx: number, ty: number): void {
  if (!placementItemId) return;
  const loc = state.location === 'sanctum' ? 'sanctum' : 'peninsula';
  if (!isTileWalkable(state, loc, tx, ty)) {
    showToast('Cannot place here.');
    return;
  }
  if (!removeItem(state, placementItemId, 1)) {
    cancelPlacement();
    return;
  }
  state.placedProps.push({
    uid: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    itemId: placementItemId,
    location: loc,
    tx,
    ty,
    rotation: placementRotation,
  });
  soundEngine.playSfx('place');
  const item = ITEMS[placementItemId];
  showToast(`Placed ${item.name} (+${item.devotionBonus ?? 0} Devotion).`);
  if ((state.inventory[placementItemId] ?? 0) <= 0) {
    cancelPlacement();
  }
  saveState(state);
}

function performContextAction(): void {
  if (placementItemId) {
    const tx = Math.floor(state.playerX + Math.cos(aimAngle) * 1.1);
    const ty = Math.floor(state.playerY + Math.sin(aimAngle) * 1.1);
    placePropAt(tx, ty);
    return;
  }

  // Fishing reel / hook
  if (fishing.active) {
    if (fishing.phase === 'biting') {
      fishing.phase = 'reeling';
      fishing.progress = 32;
      fishing.tension = 30;
      soundEngine.playSfx('bite');
      return;
    }
    if (fishing.phase === 'reeling') {
      fishing.progress += 14;
      fishing.tension += 16;
      soundEngine.playSfx('net');
      if (fishing.progress >= 100) {
        const fishId = fishing.targetFishId;
        addItem(state, fishId, 1);
        fishing.active = false;
        soundEngine.playSfx('pickup');
        showToast(`Landed ${ITEMS[fishId].name}!`);
        if (ITEMS[fishId].rarity === 'eldritch') {
          state.dread = Math.min(100, state.dread + 6);
        }
        saveState(state);
      }
      return;
    }
    fishing.active = false;
    return;
  }

  // Interior exits / specials
  if (state.location !== 'peninsula') {
    if (Math.hypot(state.playerX - (INTERIOR_EXIT_POS.tx + 0.5), state.playerY - (INTERIOR_EXIT_POS.ty + 0.5)) < 1.6) {
      const prev = state.location;
      state.location = 'peninsula';
      state.playerX = prev === 'sanctum' ? SANCTUM_DOOR.tx + 0.5 : RELIQUARY_DOOR.tx + 0.5;
      state.playerY = (prev === 'sanctum' ? SANCTUM_DOOR.ty : RELIQUARY_DOOR.ty) + 1.1;
      showToast('Stepped back out into Drowned Hollow.');
      return;
    }
    if (
      state.location === 'sanctum' &&
      Math.hypot(state.playerX - (SANCTUM_REST_POS.tx + 0.5), state.playerY - (SANCTUM_REST_POS.ty + 0.5)) < 1.8
    ) {
      restInSanctum();
      return;
    }
  }

  // Doors & Workbench on Peninsula
  if (state.location === 'peninsula') {
    if (Math.hypot(state.playerX - (SANCTUM_DOOR.tx + 0.5), state.playerY - (SANCTUM_DOOR.ty + 0.2)) < 1.6) {
      state.location = 'sanctum';
      state.playerX = INTERIOR_EXIT_POS.tx + 0.5;
      state.playerY = INTERIOR_EXIT_POS.ty - 0.8;
      showToast('Entered your Sanctum.');
      return;
    }
    if (Math.hypot(state.playerX - (RELIQUARY_DOOR.tx + 0.5), state.playerY - (RELIQUARY_DOOR.ty + 0.2)) < 1.6) {
      state.location = 'reliquary';
      state.playerX = INTERIOR_EXIT_POS.tx + 0.5;
      state.playerY = INTERIOR_EXIT_POS.ty - 0.8;
      showToast('Entered The Reliquary.');
      return;
    }
    if (Math.hypot(state.playerX - (WORKBENCH_POS.tx + 0.5), state.playerY - (WORKBENCH_POS.ty + 0.5)) < 1.7) {
      openModal('craft');
      return;
    }
  }

  // Talk to nearby NPC
  for (const def of NPCS) {
    if (def.homeLocation !== state.location) continue;
    const rt = state.npcs[def.id];
    const nx = (rt ? rt.tx : def.tx) + 0.5;
    const ny = (rt ? rt.ty : def.ty) + 0.5;
    if (Math.hypot(state.playerX - nx, state.playerY - ny) < 2.0) {
      openDialogue(def.id);
      return;
    }
  }

  // Tool actions
  if (state.activeTool === 'net') {
    netSwingTimer = 0.25;
    soundEngine.playSfx('net');
    const idx = pickups.findIndex(
      (p) => p.kind === 'bug' && Math.hypot(state.playerX - (p.tx + 0.5), state.playerY - (p.ty + 0.5)) < 2.1
    );
    if (idx >= 0) {
      const caught = pickups.splice(idx, 1)[0];
      addItem(state, caught.itemId, 1);
      soundEngine.playSfx('pickup');
      showToast(`Netted ${ITEMS[caught.itemId].name}!`);
      saveState(state);
    }
    return;
  }

  if (state.activeTool === 'rod' && state.location === 'peninsula') {
    if (isNearWater(state.playerX, state.playerY)) {
      startFishing();
    } else {
      showToast('Stand near dark water or the pier to cast your line.');
    }
    return;
  }

  // Hand forage pickup
  const fIdx = pickups.findIndex(
    (p) => p.kind === 'forage' && Math.hypot(state.playerX - (p.tx + 0.5), state.playerY - (p.ty + 0.5)) < 1.8
  );
  if (fIdx >= 0) {
    const picked = pickups.splice(fIdx, 1)[0];
    addItem(state, picked.itemId, 1);
    soundEngine.playSfx('pickup');
    showToast(`Gathered ${ITEMS[picked.itemId].name}.`);
    if (picked.itemId === 'void_egg') {
      state.dread = Math.min(100, state.dread + 8);
      state.sanity = Math.max(0, state.sanity - 5);
    }
    saveState(state);
    return;
  }

  // Pick up placed prop if adjacent with Hand tool
  if (state.activeTool === 'hand') {
    const pIdx = state.placedProps.findIndex(
      (p) =>
        p.location === state.location &&
        Math.hypot(state.playerX - (p.tx + 0.5), state.playerY - (p.ty + 0.5)) < 1.5
    );
    if (pIdx >= 0) {
      const removed = state.placedProps.splice(pIdx, 1)[0];
      addItem(state, removed.itemId, 1);
      soundEngine.playSfx('place');
      showToast(`Retrieved ${ITEMS[removed.itemId].name}.`);
      saveState(state);
    }
  }
}

function restInSanctum(): void {
  state.day += 1;
  state.minuteOfDay = 420; // Next Salt Dawn
  state.sanity = Math.min(100, state.sanity + 32);
  state.dread = Math.max(10, state.dread - 15);
  for (const id of Object.keys(state.npcs)) {
    const npc = state.npcs[id];
    npc.fulfilledToday = false;
    if (npc.chore !== 'none') {
      assignChoreEffect(state, npc.chore);
    }
  }
  pickups = spawnPickups(state);
  soundEngine.playSfx('sigil');
  saveState(state);
  showToast(`Day ${state.day} dawns. Sanity restored & cultist chores yielded goods.`);
}

function startFishing(): void {
  const phase = getTimePhase(state.minuteOfDay);
  const tide = getTideLevel(state.day, state.minuteOfDay);
  let pool = ['codling', 'lantern_eel'];
  if (phase === 'dusk' || phase === 'witching') pool.push('three_eyed_haddock');
  if (phase === 'witching' || tide === 'low') pool.push('whispering_coelacanth');

  fishing.active = true;
  fishing.phase = 'waiting';
  fishing.bobX = state.playerX + Math.cos(aimAngle) * 1.8;
  fishing.bobY = state.playerY + Math.sin(aimAngle) * 1.8;
  fishing.waitTimer = 1.6 + Math.random() * 1.8;
  fishing.biteTimer = 2.6;
  fishing.tension = 20;
  fishing.progress = 0;
  fishing.targetFishId = pool[Math.floor(Math.random() * pool.length)];
  soundEngine.playSfx('splash');
}

function openDialogue(npcId: string): void {
  const def = NPCS.find((n) => n.id === npcId);
  if (!def) return;
  const rt = state.npcs[npcId];
  activeDialogueNpcId = npcId;

  const highDread = state.dread >= 50;
  if (npcId === 'malakor') {
    dlgFullText = highDread
      ? 'The tide remembers every debt in bone and salt. Shall we settle your Manor expansion or peninsula passage?'
      : def.wantText;
  } else if (npcId === 'mordecai') {
    dlgFullText = `The Reliquary holds ${state.donations.length} preserved specimens. ${def.wantText}`;
  } else if (rt.fulfilledToday) {
    dlgFullText = highDread
      ? 'Do you hear the floorboards breathing beneath us? Our chores are already underway...'
      : `Thank you for today's gift, Groundskeeper. Current chore: ${rt.chore}.`;
  } else {
    dlgFullText = def.wantText;
  }

  dlgShownChars = 0;
  dlgCharTimer = 0;
  document.getElementById('dlg-speaker')!.textContent = `${def.name} — ${def.title}`;
  dialogueBoxEl.style.display = 'flex';
  renderDialogueChoices(def.id);
}

function renderDialogueText(): void {
  document.getElementById('dlg-text')!.textContent = dlgFullText.slice(0, dlgShownChars);
}

function renderDialogueChoices(npcId: string): void {
  const def = NPCS.find((n) => n.id === npcId)!;
  const rt = state.npcs[npcId];
  const container = document.getElementById('dlg-choices')!;
  container.innerHTML = '';

  const mkBtn = (label: string, onClick: () => void, primary = false) => {
    const b = document.createElement('button');
    b.className = `eldritch-btn${primary ? ' primary' : ''}`;
    b.textContent = label;
    b.addEventListener('click', onClick);
    container.appendChild(b);
  };

  if (!rt.fulfilledToday) {
    const have = state.inventory[def.wantItemId] ?? 0;
    const itemName = ITEMS[def.wantItemId].name;
    mkBtn(`Give ${itemName} (${have}/1)`, () => {
      if (!removeItem(state, def.wantItemId, 1)) {
        showToast(`You need 1 ${itemName}.`);
        return;
      }
      rt.fulfilledToday = true;
      rt.affinity += 1;
      state.teeth += def.rewardTeeth;
      state.pearls += def.rewardPearls;
      state.devotion += def.rewardDevotion;
      soundEngine.playSfx('pickup');
      showToast(`+${def.rewardTeeth} Teeth, +${def.rewardPearls} Pearls, +${def.rewardDevotion} Devotion`);
      saveState(state);
      openDialogue(npcId);
    }, have > 0);
  }

  if (npcId === 'mordecai') {
    mkBtn('Donate Specimens', () => {
      closeDialogue();
      openModal('museum');
    }, true);
  }

  if (npcId === 'malakor') {
    const manorCost = state.manorTier === 0 ? 45 : state.manorTier === 1 ? 85 : 0;
    if (state.manorTier < 2) {
      mkBtn(`Expand Manor (${manorCost} Teeth)`, () => {
        if (state.teeth < manorCost) {
          showToast(`Need ${manorCost} Teeth.`);
          return;
        }
        state.teeth -= manorCost;
        state.manorTier = (state.manorTier + 1) as 1 | 2;
        state.devotion += 18;
        flashIntensity = 0.7;
        soundEngine.playSfx('sigil');
        showToast(state.manorTier === 1 ? 'Sanctum upgraded to Salt-Timber Cottage!' : 'Sanctum expanded to Gothic Manor!');
        saveState(state);
        openDialogue(npcId);
      }, true);
    }
    if (!state.bridgeUnlocked) {
      mkBtn('Repair North Bridge (2 Pearls)', () => {
        if (state.pearls < 2) {
          showToast('Need 2 Pearls.');
          return;
        }
        state.pearls -= 2;
        state.bridgeUnlocked = true;
        soundEngine.playSfx('craft');
        showToast('North Chasm Bridge repaired! Eldritch Ridge unlocked.');
        saveState(state);
        openDialogue(npcId);
      });
    }
    if (!state.inclineUnlocked) {
      mkBtn('Carve Tidepool Incline (35 Teeth)', () => {
        if (state.teeth < 35) {
          showToast('Need 35 Teeth.');
          return;
        }
        state.teeth -= 35;
        state.inclineUnlocked = true;
        soundEngine.playSfx('craft');
        showToast('East Tidepool Incline carved!');
        saveState(state);
        openDialogue(npcId);
      });
    }
  } else if (npcId !== 'mordecai') {
    const chores: Array<[ChoreType, string]> = [
      ['forage', 'Assign: Forage'],
      ['fish', 'Assign: Fish'],
      ['tend_shrines', 'Assign: Tend Shrines'],
    ];
    for (const [ch, lbl] of chores) {
      mkBtn(lbl, () => {
        rt.chore = ch;
        soundEngine.playSfx('place');
        showToast(`${def.name} will ${ch.replace('_', ' ')} each dawn.`);
        saveState(state);
        openDialogue(npcId);
      });
    }
  }

  mkBtn('Leave', closeDialogue);
}

function closeDialogue(): void {
  activeDialogueNpcId = null;
  dialogueBoxEl.style.display = 'none';
}

function openModal(kind: 'inventory' | 'craft' | 'museum'): void {
  activeModal = kind;
  modalBackdrop.style.display = 'flex';
  modalContent.innerHTML = '';

  if (kind === 'inventory') {
    modalTitle.textContent = 'Groundskeeper Satchel';
    const entries = Object.entries(state.inventory);
    if (entries.length === 0) {
      modalContent.innerHTML = '<p>Your satchel is empty. Comb the beach, cast a line, or sweep a net.</p>';
      return;
    }
    const grid = document.createElement('div');
    grid.className = 'grid-cards';
    for (const [id, qty] of entries) {
      const def = ITEMS[id];
      if (!def) continue;
      const card = document.createElement('div');
      card.className = 'card-tile';
      card.innerHTML = `<div><strong>${def.name}</strong> ×${qty}<div style="opacity:0.8;margin-top:4px;">${def.description}</div></div>`;
      const row = document.createElement('div');
      row.className = 'btn-row';
      if (def.placeable) {
        const pb = document.createElement('button');
        pb.className = 'eldritch-btn primary';
        pb.textContent = 'Place';
        pb.addEventListener('click', () => startPlacement(id));
        row.appendChild(pb);
      }
      const sb = document.createElement('button');
      sb.className = 'eldritch-btn';
      sb.textContent = `Tithe (+${def.valueTeeth}T)`;
      sb.addEventListener('click', () => {
        if (removeItem(state, id, 1)) {
          state.teeth += def.valueTeeth;
          state.pearls += def.valuePearls;
          soundEngine.playSfx('pickup');
          saveState(state);
          openModal('inventory');
        }
      });
      row.appendChild(sb);
      card.appendChild(row);
      grid.appendChild(card);
    }
    modalContent.appendChild(grid);
    return;
  }

  if (kind === 'craft') {
    modalTitle.textContent = 'Workbench & Forbidden Crafts';
    const dev = computeCompoundDevotion(state);
    const grid = document.createElement('div');
    grid.className = 'grid-cards';
    for (const r of RECIPES) {
      const canDev = dev >= r.devotionReq;
      const hasIng = r.ingredients.every((ing) => (state.inventory[ing.itemId] ?? 0) >= ing.qty);
      const ingText = r.ingredients.map((i) => `${ITEMS[i.itemId].name} ×${i.qty}`).join(', ');
      const card = document.createElement('div');
      card.className = 'card-tile';
      card.innerHTML = `
        <div>
          <strong>${r.name}</strong>
          <div style="color:#9e8647;margin:2px 0;">Req: ${ingText}${r.devotionReq > 0 ? ` · ${r.devotionReq} Dev` : ''}</div>
          <div style="opacity:0.85;">${r.description}</div>
        </div>
      `;
      const btn = document.createElement('button');
      btn.className = 'eldritch-btn primary';
      btn.textContent = canDev ? (hasIng ? 'Craft' : 'Missing Parts') : `Needs ${r.devotionReq} Devotion`;
      btn.disabled = !canDev || !hasIng;
      btn.addEventListener('click', () => {
        if (!canDev || !hasIng) return;
        for (const ing of r.ingredients) removeItem(state, ing.itemId, ing.qty);
        addItem(state, r.resultId, 1);
        soundEngine.playSfx('craft');
        showToast(`Crafted ${r.name}!`);
        saveState(state);
        openModal('craft');
      });
      card.appendChild(btn);
      grid.appendChild(card);
    }
    modalContent.appendChild(grid);
    return;
  }

  // Reliquary Museum catalog & donations
  modalTitle.textContent = `The Reliquary (${state.donations.length} Specimens Preserved)`;
  const donatable = Object.keys(state.inventory).filter(
    (id) => ITEMS[id]?.museumWing && !state.donations.includes(id)
  );
  const section = document.createElement('div');
  section.innerHTML = `<p style="margin-top:0;font-size:0.82rem;">Donate newly discovered fish, coastal insects, and sunken relics. Wings mutate as the archive swells.</p>`;
  if (donatable.length > 0) {
    const grid = document.createElement('div');
    grid.className = 'grid-cards';
    for (const id of donatable) {
      const def = ITEMS[id];
      const card = document.createElement('div');
      card.className = 'card-tile';
      card.innerHTML = `<div><strong>${def.name}</strong><div>Wing: ${def.museumWing}</div></div>`;
      const b = document.createElement('button');
      b.className = 'eldritch-btn primary';
      b.textContent = 'Donate to Reliquary';
      b.addEventListener('click', () => {
        if (removeItem(state, id, 1)) {
          state.donations.push(id);
          state.devotion += 10;
          state.pearls += 1;
          soundEngine.playSfx('sigil');
          showToast(`Donated ${def.name}! (+10 Devotion, +1 Pearl)`);
          saveState(state);
          openModal('museum');
        }
      });
      card.appendChild(b);
      grid.appendChild(card);
    }
    section.appendChild(grid);
  } else {
    section.innerHTML += '<p style="color:#9e8647;font-size:0.8rem;">No uncatalogued specimens currently in your satchel.</p>';
  }
  modalContent.appendChild(section);
}

function closeModal(): void {
  activeModal = null;
  modalBackdrop.style.display = 'none';
}

function updateLurkers(dt: number): void {
  if (state.location !== 'peninsula' || state.dread < 35) {
    lurkers = [];
    return;
  }
  const desired = Math.min(4, Math.floor((state.dread - 25) / 18));
  while (lurkers.length < desired) {
    // Spawn strictly behind the player outside the lantern cone
    const behindAng = aimAngle + Math.PI + (Math.random() - 0.5) * 1.3;
    const dist = 3.8 + Math.random() * 2.4;
    lurkers.push({
      id: `lk_${Math.random()}`,
      x: Math.max(2, Math.min(PENINSULA_W - 3, state.playerX + Math.cos(behindAng) * dist)),
      y: Math.max(2, Math.min(PENINSULA_H - 4, state.playerY + Math.sin(behindAng) * dist)),
      scale: 0.9 + Math.random() * 0.55,
      eyeCount: 3 + Math.floor(Math.random() * 4),
      alpha: 0,
      fadeOut: false,
    });
  }

  for (let i = lurkers.length - 1; i >= 0; i--) {
    const lk = lurkers[i];
    const angToLk = Math.atan2(lk.y - state.playerY, lk.x - state.playerX);
    let diff = Math.abs(angToLk - aimAngle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < 0.62 || Math.hypot(lk.x - state.playerX, lk.y - state.playerY) < 3.0) {
      lk.fadeOut = true; // seen head-on, or approached: it simply isn't there
    }
    if (lk.fadeOut) {
      lk.alpha -= dt * 3.5;
      if (lk.alpha <= 0) lurkers.splice(i, 1);
    } else {
      lk.alpha = Math.min(0.82, lk.alpha + dt * 0.9);
    }
  }
}

function updateHud(): void {
  const phase = getTimePhase(state.minuteOfDay);
  const tide = getTideLevel(state.day, state.minuteOfDay);
  const hh = Math.floor(state.minuteOfDay / 60) % 24;
  const mm = Math.floor(state.minuteOfDay % 60);
  const timeStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  document.getElementById('hud-clock')!.textContent =
    `Day ${state.day} · ${timeStr} · ${getPhaseLabel(phase)} · ${tide.toUpperCase()} Tide`;

  const dev = computeCompoundDevotion(state);
  document.getElementById('val-sanity')!.textContent = String(Math.round(state.sanity));
  document.getElementById('bar-sanity')!.style.width = `${Math.round(state.sanity)}%`;
  document.getElementById('val-dread')!.textContent = String(Math.round(state.dread));
  document.getElementById('bar-dread')!.style.width = `${Math.round(state.dread)}%`;
  document.getElementById('val-devotion')!.textContent = String(dev);
  document.getElementById('val-teeth')!.textContent = String(state.teeth);
  document.getElementById('val-pearls')!.textContent = String(state.pearls);

  // Context prompt
  let prompt = '';
  if (state.location === 'peninsula') {
    if (Math.hypot(state.playerX - (SANCTUM_DOOR.tx + 0.5), state.playerY - (SANCTUM_DOOR.ty + 0.2)) < 1.6) {
      prompt = 'Press E / Click to enter Sanctum';
    } else if (Math.hypot(state.playerX - (RELIQUARY_DOOR.tx + 0.5), state.playerY - (RELIQUARY_DOOR.ty + 0.2)) < 1.6) {
      prompt = 'Press E / Click to enter The Reliquary';
    } else if (Math.hypot(state.playerX - (WORKBENCH_POS.tx + 0.5), state.playerY - (WORKBENCH_POS.ty + 0.5)) < 1.7) {
      prompt = 'Press E / Click to use Crafting Workbench';
    }
  } else if (Math.hypot(state.playerX - (INTERIOR_EXIT_POS.tx + 0.5), state.playerY - (INTERIOR_EXIT_POS.ty + 0.5)) < 1.6) {
    prompt = 'Press E / Click to exit to Peninsula';
  } else if (
    state.location === 'sanctum' &&
    Math.hypot(state.playerX - (SANCTUM_REST_POS.tx + 0.5), state.playerY - (SANCTUM_REST_POS.ty + 0.5)) < 1.8
  ) {
    prompt = 'Press E / Click to Rest until Dawn (+Sanity)';
  }
  contextPromptEl.style.display = prompt ? 'block' : 'none';
  contextPromptEl.textContent = prompt;

  // Fishing HUD
  fishingHudEl.style.display = fishing.active ? 'block' : 'none';
  if (fishing.active) {
    const lbl = document.getElementById('fishing-label')!;
    lbl.textContent =
      fishing.phase === 'waiting'
        ? 'Bobber drifting... wait for a tug.'
        : fishing.phase === 'biting'
          ? 'A TUG FROM BELOW! Press E / Space / Click!'
          : `Reeling ${ITEMS[fishing.targetFishId].name}! Tap E / Space!`;
    document.getElementById('fishing-progress')!.style.width = `${Math.min(100, Math.round(fishing.progress))}%`;
    document.getElementById('fishing-tension')!.style.width = `${Math.min(100, Math.round(fishing.tension))}%`;
  }
}

let readyPublished = false;
let lastFrame = performance.now();
let autoSaveTimer = 0;

function tick(now: number): void {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  timeSec += dt;

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) toastEl.classList.remove('visible');
  }

  if (flashIntensity > 0) {
    flashIntensity = Math.max(0, flashIntensity - dt * 1.45);
  }
  if (netSwingTimer > 0) {
    netSwingTimer = Math.max(0, netSwingTimer - dt);
  }

  if (started) {
    // Advance clock (1 game hour = ~18 real seconds)
    state.minuteOfDay = (state.minuteOfDay + dt * 3.33) % 1440;
    const phase = getTimePhase(state.minuteOfDay);

    // Passive Dread & Sanity drift
    if (phase === 'witching' && state.location === 'peninsula') {
      state.dread = Math.min(100, state.dread + dt * 0.45);
      state.sanity = Math.max(0, state.sanity - dt * 0.25);
    } else if (state.location === 'sanctum') {
      state.dread = Math.max(8, state.dread - dt * 0.35);
    }

    // Periodic lightning flash in Witching Hour at high Dread
    if (phase === 'witching' && state.dread > 60 && Math.random() < dt * 0.03) {
      flashIntensity = 0.85;
      soundEngine.playSfx('thunder');
    }

    // Movement
    let mx = joyX;
    let my = joyY;
    if (keys.has('w') || keys.has('arrowup')) my -= 1;
    if (keys.has('s') || keys.has('arrowdown')) my += 1;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
    if (keys.has('d') || keys.has('arrowright')) mx += 1;

    const moving = !activeModal && !activeDialogueNpcId && !fishing.active && (Math.abs(mx) > 0.05 || Math.abs(my) > 0.05);
    if (moving) {
      const mag = Math.hypot(mx, my);
      const nx = mx / mag;
      const ny = my / mag;
      const speed = 4.4;
      if (joyPointerId === null) {
        // keyboard: the avatar, lantern and interaction cone lead the way
        aimAngle = Math.atan2(ny, nx);
        playerFacing = aimAngle;
      }
      const candX = state.playerX + nx * speed * dt;
      const candY = state.playerY + ny * speed * dt;

      if (isTileWalkable(state, state.location, Math.floor(candX), Math.floor(state.playerY))) {
        state.playerX = candX;
      }
      if (isTileWalkable(state, state.location, Math.floor(state.playerX), Math.floor(candY))) {
        state.playerY = candY;
      }

      stepAccum += dt;
      if (stepAccum > 0.32) {
        stepAccum = 0;
        soundEngine.playStep(state.location === 'sanctum' ? 'wood' : 'cobble');
      }
    }

    // Record player position history for 0.5s delayed False Reflections
    history.push({ x: state.playerX, y: state.playerY, t: timeSec, facing: playerFacing });
    if (history.length > 90) history.shift();

    // Update fishing state
    if (fishing.active) {
      if (fishing.phase === 'waiting') {
        fishing.waitTimer -= dt;
        if (fishing.waitTimer <= 0) {
          fishing.phase = 'biting';
          soundEngine.playSfx('bite');
        }
      } else if (fishing.phase === 'biting') {
        fishing.biteTimer -= dt;
        if (fishing.biteTimer <= 0) {
          fishing.active = false;
          showToast('It slipped back into the deep trench.');
        }
      } else if (fishing.phase === 'reeling') {
        fishing.tension = Math.max(0, fishing.tension - dt * 18);
        fishing.progress = Math.max(0, fishing.progress - dt * 7);
        if (fishing.tension >= 100) {
          fishing.active = false;
          showToast('Line snapped under abyssal weight!');
        }
      }
    }

    // Respawn pickups occasionally
    if (timeSec - lastSpawnCheck > 20) {
      lastSpawnCheck = timeSec;
      if (pickups.length < 6) pickups = spawnPickups(state);
    }

    // Typewriter NPC dialogue & live portrait overlay
    if (activeDialogueNpcId) {
      const def = NPCS.find((n) => n.id === activeDialogueNpcId)!;
      if (dlgShownChars < dlgFullText.length) {
        dlgCharTimer += dt;
        while (dlgCharTimer >= 0.026 && dlgShownChars < dlgFullText.length) {
          dlgCharTimer -= 0.026;
          const ch = dlgFullText[dlgShownChars];
          dlgShownChars += 1;
          if (dlgShownChars % 2 === 1) {
            soundEngine.playSyllable(def, ch, state.dread);
          }
        }
        renderDialogueText();
      }
      portraitOverlay.draw(
        portraitCanvas,
        def.id,
        def.portraitUrl,
        pointerNormX,
        pointerNormY,
        timeSec,
        state.dread,
        computeCompoundDevotion(state)
      );
    }

    updateLurkers(dt);
    soundEngine.updateAmbience(state.dread, timeSec);
    updateHud();

    autoSaveTimer += dt;
    if (autoSaveTimer >= 12) {
      autoSaveTimer = 0;
      saveState(state);
    }
  }

  // Render
  const vw = Math.max(320, window.innerWidth);
  const vh = Math.max(240, window.innerHeight);

  const ptx = Math.floor(state.playerX + Math.cos(aimAngle) * 1.1);
  const pty = Math.floor(state.playerY + Math.sin(aimAngle) * 1.1);
  const placementPreview = placementItemId
    ? {
        itemId: placementItemId,
        tx: ptx,
        ty: pty,
        valid: isTileWalkable(state, state.location === 'sanctum' ? 'sanctum' : 'peninsula', ptx, pty),
        rotation: placementRotation,
      }
    : null;

  if (world) {
    const rc: RenderContext = {
      state,
      pickups,
      lurkers,
      fishing,
      aimAngle,
      timeSec,
      history,
      placementPreview,
      playerFacing,
      playerMoving: !activeModal && !activeDialogueNpcId && !fishing.active && (keys.size > 0 || Math.abs(joyX) > 0.05 || Math.abs(joyY) > 0.05),
      netSwingTimer,
      flash: flashIntensity,
    };
    world.render(rc, vw, vh);
    if (started && !readyPublished) {
      readyPublished = true;
      // Contract with scripts/verify_3d.mjs: set once the first real 3D frame of the game has been drawn.
      (window as unknown as Record<string, unknown>).__GC_READY__ = { scene: 'game', dread: Math.round(state.dread), models: world.modelReport };
    }
  }

  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);

// Dev / visual-gate hooks: /?autostart=1&dread=50&minute=1140&loc=sanctum&x=16.5&y=14.5
{
  const q = new URLSearchParams(location.search);
  if (q.has('autostart')) {
    beginGame(true);
    const num = (k: string): number | null => (q.has(k) && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : null);
    const dread = num('dread'), minute = num('minute'), px = num('x'), py = num('y');
    if (dread !== null) state.dread = Math.max(0, Math.min(100, dread));
    if (minute !== null) state.minuteOfDay = minute;
    if (px !== null) state.playerX = px;
    if (py !== null) state.playerY = py;
    const loc = q.get('loc');
    if (loc === 'sanctum' || loc === 'reliquary') {
      state.location = loc;
      state.playerX = px ?? INTERIOR_EXIT_POS.tx + 0.5;
      state.playerY = py ?? INTERIOR_EXIT_POS.ty - 1.5;
    }
    if (q.has('donate')) state.donations = String(q.get('donate')).split(',').filter((id) => ITEMS[id]);
    if (q.has('tier')) state.manorTier = Math.max(0, Math.min(2, Number(q.get('tier')))) as 0 | 1 | 2;
    pickups = spawnPickups(state);
  }
}
