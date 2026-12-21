import './ui/style.css';
import './ui/acnhUi.css';
import { createToolWheel } from './ui/toolWheel';
import { soundEngine, type StepSurface } from './audio/soundEngine';
import { ITEMS, RECIPES } from './data/catalog';
import { RECIPE_TABS, rollBugDrops, rollFishDrops } from './data/craftCatalog';
import { ownsTool, AXE_NAMES, AXE_SWINGS, BLUEPRINTS, DIG_NEED_TIER, NET_TIERS, rollBrush, rollChop, rollDig, SHOVEL_NAMES, TOOL_ITEMS, toolTier } from './data/toolCatalog';
import { CLUTTER_KINDS, ladderKey, LADDER_SPOTS, LANDMARKS, LAYOUT, NODES, PLOT_SITES, PlotSite, sectorAt, VAULT_CROSSINGS, WorldNode } from './data/worldMap';
import { ARCHETYPE_LABEL, errandFor, giftLevel, GIFT_AFFINITY, greetingFor, MILESTONES, moodOf, MOOD_LABEL, PROFILES, spotOf } from './data/villagers';
import { GATE_HINT, TENT_SPOT, clearedCount, homeTile, newMilestones, npcHome, plotBuilt, reliquaryStage, villagersActive, visitorUnlocked } from './data/unlocks';
import { CURIO_BUYS, curioStock, daysUntil, isVisitorHere, LAMPLIGHTER_WARD, MARROW_STEPS, progressOf, VISITORS, VISITOR_BY_ID, visitorsPresent, visitorReaction, visitorSpotFor } from './data/visitors';
import { PROJECTS, PROJECT_BY_ID, projectDone } from './data/projects';
import { ALTAR_READ_R, GROTTO_ALTAR, isGrottoWater, GROTTO_EXIT, GROTTO_NODES, GROTTO_SPAWN, GROTTO_SURFACE, GROTTO_WHISPERS, GrottoNode, NODE_LABEL, nodeUpG, PRESSURE } from './data/grotto';
import { NODE_YIELDS } from './data/abyssCatalog';
import { planTraverse, TraversePlan } from './state/traversal';
import { DAYS_PER_SEASON, FISH_BY_ID, ROD_NAMES, SEASON_INFO, SEASON_ORDER } from './data/fishCatalog';
import { RenderContext, World3D } from './render3d/world3d';
import { villagerOuting } from './state/outings';
import {
  addItem,
  assignChoreEffect,
  computeCompoundDevotion,
  createInitialState,
  getPhaseLabel,
  getSeason,
  getSeasonDay,
  getTideLevel,
  getTimePhase,
  INTERIOR_EXIT_POS,
  isNearWater,
  canPlaceProp,
  canStep,
  clearNearest,
  isTileWalkable,
  nodeUp,
  tileElev,
  tileHeight,
  groundHeight,
  inCutCorner,
  clearSaveResetNotice,
  rescuePlayer,
  restoreSaveBackup,
  saveResetNotice,
  saveWasReset,
  saveWriteError,
  setSaveWriteErrorHandler,
  waterLevelAt,
  loadState,
  PENINSULA_H,
  PENINSULA_GRID,
  PENINSULA_W,
  RELIQUARY_DOOR,
  removeItem,
  SANCTUM_DOOR,
  SANCTUM_MIRROR_POS,
  SANCTUM_REST_POS,
  SAVE_BACKUP_KEY,
  SAVE_KEY,
  TIDEPOOLS,
  saveState,
  setSeason,
  spawnPickups,
  WORKBENCH_POS,
} from './state/gameState';
import { FishSim, SimEnv, SimEvent } from './state/fishSim';
import { dateLabel, freezeClock, gameNowMs, resumeClock, ResumeReport, setClockTo, stepClock } from './state/clock';
import { fishingMood, fmtDuration, forceTide, tideEffect, tideInfo, tideName, tideRemark, tideTable, TideInfo, WeatherInfo, weatherAt, weatherDrift, weatherName, weatherOutlook, weatherRemark, wxDebug } from './data/weather';
import { RoomId, CatchResult, ChoreType, LurkerEntity, NpcDef, PassportSave, PlacedProp, RecipeCategory, RecipeDef, SaveState, Season, TideLevel, ToolId, TutorialSave, WeatherKind, WorldPickup } from './types';
import { GuideTab, guideCounts, isKnown, renderFieldGuide } from './ui/fieldGuide';
import { renderExhibits } from './ui/exhibits';
import { EXHIBITS, EXHIBIT_BY_ID, exhibitOf, ExhibitId } from './data/museum';
import { PortraitOverlay } from './ui/portraitCanvas';
import { itemIconSvg } from './ui/itemIcon';
import { celestialNight, LESSONS, malakorGreeting, malakorNag, performanceOn, syncWisp, TITHE_INSTALMENT, trackOn, FINISH_BY_ID, TRACKS, LESSONS_NAMES } from './data/roster';
import { PIECE_BY_ID, pieceItemId } from './data/rosterItems';
import { SEA_ALL_IDS } from './data/contentFauna';
import { barkFor } from './data/banter';
import { claimFestivalKeepsake, DROWNED_LANTERN_FESTIVAL, FESTIVAL_KEEPSAKE, festivalAt, festivalDebug, festivalEntryToast, festivalExitToast, festivalGreeting, festivalNextLabel, festivalRecipeLock, nextFestival, type FestivalInfo } from './data/festival';
import { COSTS, fmtT } from './data/economy';
import { isTreeProp, MAX_TREES, treeCount, treeDaysLeft, treeReady, treeSpeciesOf, treeYield, treeYoung } from './data/orchard';
import { ARCHIVE_LINES, CELLAR_LINES, doorAt, doorOpen, DOORS, MANOR_FOR_TIER, ROOM_BY_ID, ROOM_SPOTS, roomNear, RoomSpot, roomUnlocked, ROOMS, setFinish } from './data/sanctumRooms';
import { currentShop, donationBanner, gatherMote, loadBait, malakorReply, nearMote, openInspectOwned, renderLedgerRoster, renderShop, rosterChoices, setPipTab, setShop, tickPerformance, toggleWear, Ui, visitorGreeting, curatorLineNow, setCuratorLine, forgeryCount } from './ui/rosterUi';
import { ARRIVAL_PLAQUES } from './data/arrivalIntro';
import { defaultTutorial, dismissTutorial, FIRST_TIDE_DONE_TOAST, FIRST_TIDE_STEPS, firstTideObediahGreeting, FORAGE_GOAL, legacyTutorial, restartTutorial, tutorialNoteCatch, tutorialNoteEarned, tutorialNoteForage, tutorialNoteGear, tutorialNoteMeetObediah, tutorialNoteWheel, tutorialView } from './data/tutorial';
import { paginateSpeech } from './data/dialogue';
import { renderTutorialPlaque } from './ui/tutorialPlaque';
import { ALL_PACK_IDS, BLUSHES, cleanName, defaultPassport, EYE_COLORS, EYE_SHAPES, HAIR_COLORS, HAIR_STYLES, legacyPassport, MAX_NAME, monthDays, MONTHS, MOUTHS, NOSES, PACK_LABEL, PASSPORT_PACKS, playerHeadLook, refreshPassportUnlocks, SIGIL_COLORS, SIGILS, SKINS, stagedPassport, tideSign, type PassportChoice } from './data/passport';
import { createPassportPreview, type PassportPreview } from './render3d/passportPreview';
import { facePortrait } from './render3d/charHeads';

const root = document.getElementById('app')!;

root.innerHTML = `
  <div class="game-shell" id="game-shell">
    <canvas class="viewport-canvas" id="scene-3d"></canvas>
    <div class="sky-haze"></div>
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
        <div id="hud-season"><span class="season-dot" id="season-dot"></span><span id="val-season">Salt Fog Spring</span> · Day <b id="val-day">1</b> <i id="val-seasonday">(1/7)</i></div>
        <div id="hud-clock">Thu 1 Jan · 07:00</div>
        <div id="hud-wx">Low Tide · Clear &amp; Crisp</div>
        <div class="stat-meters">
          <div title="Sanity: fades in the dark and the storm; rest, sit and music restore it">
            Sanity <span id="val-sanity">88</span>
            <div class="meter-bar"><div class="meter-fill" id="bar-sanity" style="width:88%;background:#d8cfb8;"></div></div>
          </div>
          <div title="Dread: the island notices you">
            Dread <span id="val-dread">16</span>
            <div class="meter-bar"><div class="meter-fill" id="bar-dread" style="width:16%;background:#7a3b2a;"></div></div>
          </div>
        </div>
        <div class="hud-wallet" title="Devotion · Teeth · Pearls"><span>✦ <span id="val-devotion">12</span></span><span>🦷 <span id="val-teeth">500</span></span><span>◉ <span id="val-pearls">1</span></span></div>
      </div>
      <div class="hud-actions">
        <button class="eldritch-btn" id="btn-inv">Bag (I)</button>
        <button class="eldritch-btn" id="btn-craft">Craft (C)</button>
        <button class="eldritch-btn" id="btn-ledger">Ledger (L)</button>
        <button class="eldritch-btn" id="btn-museum">Reliquary (M)</button>
        <button class="eldritch-btn" id="btn-menu" aria-expanded="false">Menu ☰</button>
        <div class="hud-menu" id="hud-menu" style="display:none;">
          <button class="eldritch-btn" id="btn-sigil">Sigil (Q)</button>
          <button class="eldritch-btn" id="btn-mute">Mute</button>
          <button class="eldritch-btn" id="btn-save">Save</button>
          <button class="eldritch-btn" id="btn-season" style="display:none;">Season ▸ (T)</button>
        </div>
      </div>
    </div>

    <aside class="quest-plaque" id="quest-plaque" aria-live="polite" aria-label="First-Tide guide" style="display:none;"></aside>
    <div class="grotto-vignette" id="grotto-vignette"></div>
    <div class="dread-vignette" id="dread-vignette" aria-hidden="true"></div>
    <div class="toast-banner" id="toast-banner"></div>
    <div class="save-warning" id="save-warning" role="alert" style="display:none;"></div>
    <div class="room-banner" id="room-banner"></div>
    <div class="room-fade" id="room-fade"></div>
    <div class="context-prompt" id="context-prompt" style="display:none;"></div>

    <div class="fishing-hud" id="fishing-hud" style="display:none;">
      <div id="fishing-label">Waiting for a bite...</div>
      <div class="fishing-track"><div class="fishing-fill" id="fishing-progress" style="width:0%;"></div></div>
    </div>

    <div class="catch-card" id="catch-card" style="display:none;">
      <div class="catch-top"><span class="catch-new" id="catch-new">NEW!</span><span class="catch-record" id="catch-record">Record!</span></div>
      <div class="catch-name" id="catch-name"></div>
      <div class="catch-size" id="catch-size"></div>
      <div class="catch-quip" id="catch-quip"></div>
      <div class="catch-hint">E · Space · Click to continue</div>
    </div>

    <div class="dialogue-box" id="dialogue-box" style="display:none;">
      <svg class="dlg-flourish tl" viewBox="0 0 56 56" aria-hidden="true"><path d="M53 5C34 4 20 11 14 23c-5 10-1 20 8 23 8 2 15-3 15-10 0-6-5-10-11-9-4 1-6 4-6 7"/><path d="M5 5c9 1 15 6 17 15"/><circle cx="45" cy="12" r="3.1" class="barnacle"/><circle cx="51" cy="20" r="1.9" class="barnacle"/><circle cx="39" cy="8" r="1.5" class="barnacle"/></svg>
      <svg class="dlg-flourish tr" viewBox="0 0 56 56" aria-hidden="true"><path d="M53 5C34 4 20 11 14 23c-5 10-1 20 8 23 8 2 15-3 15-10 0-6-5-10-11-9-4 1-6 4-6 7"/><path d="M5 5c9 1 15 6 17 15"/><circle cx="45" cy="12" r="3.1" class="barnacle"/><circle cx="51" cy="20" r="1.9" class="barnacle"/><circle cx="39" cy="8" r="1.5" class="barnacle"/></svg>
      <svg class="dlg-flourish bl" viewBox="0 0 56 56" aria-hidden="true"><path d="M53 5C34 4 20 11 14 23c-5 10-1 20 8 23 8 2 15-3 15-10 0-6-5-10-11-9-4 1-6 4-6 7"/><path d="M5 5c9 1 15 6 17 15"/><circle cx="45" cy="12" r="3.1" class="barnacle"/><circle cx="51" cy="20" r="1.9" class="barnacle"/><circle cx="39" cy="8" r="1.5" class="barnacle"/></svg>
      <svg class="dlg-flourish br" viewBox="0 0 56 56" aria-hidden="true"><path d="M53 5C34 4 20 11 14 23c-5 10-1 20 8 23 8 2 15-3 15-10 0-6-5-10-11-9-4 1-6 4-6 7"/><path d="M5 5c9 1 15 6 17 15"/><circle cx="45" cy="12" r="3.1" class="barnacle"/><circle cx="51" cy="20" r="1.9" class="barnacle"/><circle cx="39" cy="8" r="1.5" class="barnacle"/></svg>
      <div class="dialogue-plaque">
        <div class="dialogue-plaque-inner">
          <canvas class="portrait-frame" id="portrait-canvas" width="128" height="128"></canvas>
          <div class="dialogue-body">
            <div class="dialogue-top">
              <div class="dialogue-speaker" id="dlg-speaker"></div>
              <div class="dialogue-speech">
                <div class="dialogue-text" id="dlg-text"></div>
                <button type="button" class="dlg-more" id="dlg-more" aria-label="Continue speech" style="display:none;">▾</button>
              </div>
            </div>
            <div class="dialogue-choices" id="dlg-choices"></div>
          </div>
        </div>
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

    <div class="save-notice-backdrop" id="save-notice" style="display:none;" role="dialog" aria-modal="true" aria-labelledby="save-notice-title">
      <section class="save-notice">
        <h2 id="save-notice-title">Save reset</h2>
        <p id="save-notice-body"></p>
        <p class="save-notice-meta" id="save-notice-meta"></p>
        <p class="save-notice-status" id="save-notice-status" role="status"></p>
        <div class="btn-row">
          <button class="eldritch-btn" id="btn-notice-export">Export backup</button>
          <button class="eldritch-btn" id="btn-notice-restore">Restore to slot</button>
          <button class="eldritch-btn primary" id="btn-notice-dismiss">Continue fresh</button>
        </div>
      </section>
    </div>

    <div class="intro-layer" id="intro-layer" role="dialog" aria-modal="true" aria-labelledby="intro-title" aria-hidden="true">
      <div class="intro-plaque">
        <svg class="intro-flourish tl" viewBox="0 0 56 56" aria-hidden="true"><path d="M53 5C34 4 20 11 14 23c-5 10-1 20 8 23 8 2 15-3 15-10 0-6-5-10-11-9-4 1-6 4-6 7"/><path d="M5 5c9 1 15 6 17 15"/><circle cx="45" cy="12" r="3.1" class="barnacle"/><circle cx="51" cy="20" r="1.9" class="barnacle"/><circle cx="39" cy="8" r="1.5" class="barnacle"/></svg>
        <svg class="intro-flourish tr" viewBox="0 0 56 56" aria-hidden="true"><path d="M53 5C34 4 20 11 14 23c-5 10-1 20 8 23 8 2 15-3 15-10 0-6-5-10-11-9-4 1-6 4-6 7"/><path d="M5 5c9 1 15 6 17 15"/><circle cx="45" cy="12" r="3.1" class="barnacle"/><circle cx="51" cy="20" r="1.9" class="barnacle"/><circle cx="39" cy="8" r="1.5" class="barnacle"/></svg>
        <svg class="intro-flourish bl" viewBox="0 0 56 56" aria-hidden="true"><path d="M53 5C34 4 20 11 14 23c-5 10-1 20 8 23 8 2 15-3 15-10 0-6-5-10-11-9-4 1-6 4-6 7"/><path d="M5 5c9 1 15 6 17 15"/><circle cx="45" cy="12" r="3.1" class="barnacle"/><circle cx="51" cy="20" r="1.9" class="barnacle"/><circle cx="39" cy="8" r="1.5" class="barnacle"/></svg>
        <svg class="intro-flourish br" viewBox="0 0 56 56" aria-hidden="true"><path d="M53 5C34 4 20 11 14 23c-5 10-1 20 8 23 8 2 15-3 15-10 0-6-5-10-11-9-4 1-6 4-6 7"/><path d="M5 5c9 1 15 6 17 15"/><circle cx="45" cy="12" r="3.1" class="barnacle"/><circle cx="51" cy="20" r="1.9" class="barnacle"/><circle cx="39" cy="8" r="1.5" class="barnacle"/></svg>
        <div class="intro-inner">
          <div class="intro-kicker" id="intro-kicker">I · The Shore</div>
          <div class="intro-art" id="intro-art"></div>
          <h2 class="intro-title" id="intro-title">Washed Ashore</h2>
          <p class="intro-body" id="intro-body"></p>
          <div class="intro-dots" id="intro-dots" aria-hidden="true"></div>
          <div class="intro-actions">
            <button type="button" class="eldritch-btn" id="intro-back">Back</button>
            <button type="button" class="eldritch-btn" id="intro-skip">Skip Intro</button>
            <button type="button" class="eldritch-btn primary" id="intro-next">Next</button>
          </div>
        </div>
      </div>
    </div>

    <div class="passport-layer" id="passport-layer" role="dialog" aria-modal="true" aria-labelledby="pp-title" aria-hidden="true">
      <div class="passport-plaque">
        <svg class="intro-flourish tl" viewBox="0 0 56 56" aria-hidden="true"><path d="M53 5C34 4 20 11 14 23c-5 10-1 20 8 23 8 2 15-3 15-10 0-6-5-10-11-9-4 1-6 4-6 7"/><path d="M5 5c9 1 15 6 17 15"/><circle cx="45" cy="12" r="3.1" class="barnacle"/><circle cx="51" cy="20" r="1.9" class="barnacle"/><circle cx="39" cy="8" r="1.5" class="barnacle"/></svg>
        <svg class="intro-flourish tr" viewBox="0 0 56 56" aria-hidden="true"><path d="M53 5C34 4 20 11 14 23c-5 10-1 20 8 23 8 2 15-3 15-10 0-6-5-10-11-9-4 1-6 4-6 7"/><path d="M5 5c9 1 15 6 17 15"/><circle cx="45" cy="12" r="3.1" class="barnacle"/><circle cx="51" cy="20" r="1.9" class="barnacle"/><circle cx="39" cy="8" r="1.5" class="barnacle"/></svg>
        <svg class="intro-flourish bl" viewBox="0 0 56 56" aria-hidden="true"><path d="M53 5C34 4 20 11 14 23c-5 10-1 20 8 23 8 2 15-3 15-10 0-6-5-10-11-9-4 1-6 4-6 7"/><path d="M5 5c9 1 15 6 17 15"/><circle cx="45" cy="12" r="3.1" class="barnacle"/><circle cx="51" cy="20" r="1.9" class="barnacle"/><circle cx="39" cy="8" r="1.5" class="barnacle"/></svg>
        <svg class="intro-flourish br" viewBox="0 0 56 56" aria-hidden="true"><path d="M53 5C34 4 20 11 14 23c-5 10-1 20 8 23 8 2 15-3 15-10 0-6-5-10-11-9-4 1-6 4-6 7"/><path d="M5 5c9 1 15 6 17 15"/><circle cx="45" cy="12" r="3.1" class="barnacle"/><circle cx="51" cy="20" r="1.9" class="barnacle"/><circle cx="39" cy="8" r="1.5" class="barnacle"/></svg>
        <div class="passport-inner">
          <div class="pp-head">
            <div class="pp-heading">
              <div class="pp-kicker" id="pp-kicker">The Shore · New Arrival</div>
              <h2 class="pp-title" id="pp-title">Arrival Passport</h2>
            </div>
            <div class="pp-tools">
              <button type="button" class="eldritch-btn pp-turn" id="pp-turn-l" aria-label="Turn left" title="Turn left">⟲</button>
              <button type="button" class="eldritch-btn pp-turn" id="pp-turn-r" aria-label="Turn right" title="Turn right">⟳</button>
            </div>
          </div>
          <div class="pp-body">
            <div class="pp-stage" id="pp-stage">
              <canvas id="pp-canvas" class="pp-canvas" width="300" height="200" aria-label="Live character preview"></canvas>
              <canvas id="pp-fallback" class="pp-fallback" width="128" height="128" style="display:none;"></canvas>
              <div class="pp-stage-name" id="pp-stage-name">Groundskeeper</div>
              <div class="pp-stage-omen" id="pp-stage-omen"></div>
            </div>
            <div class="pp-form" id="pp-form">
              <section class="pp-sec">
                <div class="pp-sec-h">Identity</div>
                <div class="pp-row">
                  <label class="pp-field pp-name-field"><span>Name</span><input id="pp-name" class="pp-input" type="text" maxlength="16" autocomplete="off" spellcheck="false" value="Groundskeeper"></label>
                  <label class="pp-field"><span>Birth month</span><select id="pp-month" class="pp-select"></select></label>
                  <label class="pp-field"><span>Day</span><select id="pp-day" class="pp-select"></select></label>
                </div>
                <div class="pp-sign" id="pp-sign"></div>
              </section>
              <section class="pp-sec"><div class="pp-sec-h">Brine Tone</div><div class="pp-chips" id="pp-skin"></div></section>
              <section class="pp-sec"><div class="pp-sec-h">Hair, Hood or Crest</div><div class="pp-chips" id="pp-hair-style"></div><div class="pp-chips" id="pp-hair-color"></div></section>
              <section class="pp-sec"><div class="pp-sec-h">Eyes</div><div class="pp-chips" id="pp-eye-shape"></div><div class="pp-chips" id="pp-eye-color"></div></section>
              <section class="pp-sec"><div class="pp-sec-h">Nose &amp; Mouth</div><div class="pp-chips" id="pp-nose"></div><div class="pp-chips" id="pp-mouth"></div></section>
              <section class="pp-sec"><div class="pp-sec-h">Cheek Blush &amp; Sigil Paint</div><div class="pp-chips" id="pp-blush"></div><div class="pp-chips" id="pp-sigil"></div><div class="pp-chips" id="pp-sigil-color"></div></section>
              <section class="pp-sec"><div class="pp-sec-h">Unlockable Passport Packs</div><ul class="pp-packs" id="pp-packs"></ul></section>
            </div>
          </div>
          <div class="pp-actions">
            <span class="pp-hint" id="pp-hint"></span>
            <button type="button" class="eldritch-btn" id="pp-cancel">Cancel</button>
            <button type="button" class="eldritch-btn primary" id="pp-done">Step Ashore</button>
          </div>
        </div>
      </div>
    </div>

    <div class="hud-bottom" id="hud-bottom" style="display:none;">
      <button class="tool-btn active" data-tool="hand">1 Hand</button>
      <button class="tool-btn" data-tool="net">2 Net</button>
      <button class="tool-btn" data-tool="rod" id="tool-rod">3 Rod</button>
      <button class="tool-btn" data-tool="lantern">4 Lantern</button>
      <button class="tool-btn" data-tool="shovel" id="tool-shovel" style="display:none;">5 Spade</button>
      <button class="tool-btn" data-tool="axe" id="tool-axe" style="display:none;">6 Axe</button>
      <button class="tool-btn" id="btn-rotate-prop" style="display:none;">Rotate (R)</button>
      <button class="tool-btn" id="btn-cancel-place" style="display:none;">Cancel</button>
      <button class="tool-btn" id="btn-stash" style="display:none;">Stash (X)</button>
    </div>

    <div class="touch-controls" id="touch-controls">
      <div class="joystick-base" id="joystick-base"><div class="joystick-knob" id="joystick-knob"></div></div>
      <button class="touch-sprint-btn" id="touch-sprint" type="button" aria-label="Hold to sprint (B)" aria-pressed="false">B</button>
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
    applyPassportLook();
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
/** Active Vaulting Pole jump / Ladder climb. `freeze` holds a pose for the verification demos. */
let trav: { plan: TraversePlan; t: number; fx: number; sfx: number; freeze?: boolean } | null = null;
let playerH = 0;
let toolSig = '';
const nodeHits = new Map<string, number>();
let stepAccum = 0;
// Pass 21 movement feel: velocity-driven walk, hold-B sprint ramp, ACNH release/reversal skid, stride-synced footsteps and skid foley.
const WALK_SPEED = 4.2;
const SPRINT_SPEED = 6.6;
const SPRINT_RAMP = 0.42;      // seconds for a held sprint to reach full speed
const SKID_RELEASE = 0.30;     // braking slide after releasing B at sprint speed
const SKID_TURN = 0.20;        // short pivot slide on a sharp reversal
let velX = 0, velY = 0;        // planar velocity in tiles/s (moved with the same tile collision + body-radius probes)
let sprintRamp = 0;            // 0..1 eased sprint ramp
let sprintHeldPrev = false;    // edge detect for the release skid
let touchSprint = false;       // the touch B button is held
let skidT = 0, skidDur = 0, skidKind = 0; // skidKind: 1 release brake, 2 reversal pivot
let revAng = 0, revSpeed = 0, revAge = 9; // last moving heading/speed: a quick D->A key flick (a frame or two of no input) still reads as a reversal
const skidStarts = [0, 0, 0]; // debug: skids started per kind (the gate polls slower than a SwiftShader pivot skid lasts)
let skidFxAccum = 0, skidDustDone = true;
let playerSpeed = 0;           // actual ground speed this frame (after collision), tiles/s
let moveDemo: 0 | 1 | 2 = 0;   // &moveshot=skid|turn: holds a skid pose + ground puffs for screenshots (never set in play)
/** Reset all movement-feel state (new game, Continue, traversal start). */
function resetMovementFeel(): void {
  velX = 0; velY = 0; revSpeed = 0; revAge = 9; sprintRamp = 0; sprintHeldPrev = false; skidT = 0; skidDur = 0; skidKind = 0; skidDustDone = true; skidFxAccum = 0; stepAccum = 0; playerSpeed = 0; playerMoving = false; playerSprinting = false; touchSprint = false;
  document.getElementById('touch-sprint')?.classList.remove('held');
  document.getElementById('touch-sprint')?.setAttribute('aria-pressed', 'false');
}
/** Ground surface under the player's feet, for stride-synced footsteps and skid foley. */
function stepSurface(): StepSurface {
  if (state.location === 'sanctum') {
    const sx = Math.floor(state.playerX), sy = Math.floor(state.playerY);
    return state.placedProps.some((p) => p.location === 'sanctum' && p.tx === sx && p.ty === sy && ITEMS[p.itemId]?.prop?.rug) ? 'rug' : 'wood';
  }
  if (state.location === 'reliquary' || state.location === 'grotto') return 'stone';
  const tx = Math.floor(state.playerX), ty = Math.floor(state.playerY);
  const tile = PENINSULA_GRID[ty]?.[tx];
  if (tile === 'plank') return 'wood';
  if (tile === 'cobble') return 'stone';
  if (tile === 'shallow_water' || tile === 'channel') return 'wet';
  if (tile === 'sand') return TIDEPOOLS.some((p) => Math.hypot(p.x - state.playerX, p.z - state.playerY) < p.r + 0.35) || isNearWater(tx, ty) ? 'wet' : 'sand';
  return 'grass';
}
let lastSpawnCheck = 0;
let placementItemId: string | null = null;
let placementRotation: 0 | 1 | 2 | 3 = 0;
let activeModal: 'inventory' | 'craft' | 'museum' | 'ledger' | 'gift' | 'shop' | null = null;
let introActive = false;
let introIndex = 0;
let introReplay = false;
// Pass 21: Arrival Passport overlay + live turnaround preview
let passportActive = false;
let passportMode: 'arrival' | 'mirror' = 'arrival';
let passportDraft: PassportSave | null = null;
let passportPreview: PassportPreview | null = null;
let ppCanvasEl: HTMLCanvasElement | null = null;
let ppOpenToken = 0;
let giftTarget = '';
let lastVisitors = '__init';
let lastPerf = false;
let lastSeason: Season | null = null;

const history: Array<{ x: number; y: number; t: number; facing: number }> = [];

const sim = new FishSim();
const fishing = sim.fishing;
let playerMoving = false;
let playerSprinting = false;
let lastScareSfx = 0;
let museumTab: 'donate' | 'exhibits' | GuideTab = 'donate';
let museumFocus: ExhibitId | null = null;
let craftTab: RecipeCategory = 'tools';
let craftOnlyNow = false;
let craftSearch = '';
let craftKind = 'all';
let craftGroup = 'all';
const CRAFT_PAGE = 24;
let craftShown = CRAFT_PAGE;
let seatedOn: PlacedProp | null = null;     // the bench / chair the player is sitting on (not saved)
let whisperTimer = 12;

// Active Dialogue state
let activeDialogueNpcId: string | null = null;
let dlgFullText = '';
let dlgPages: string[] = [''];
let dlgPage = 0;
let dlgShownChars = 0;
let dlgCharTimer = 0;
let malakorMenu: 'root' | 'upgrades' | 'blueprints' = 'root';
let satchelSelectedId: string | null = null;

// UI element handles
const titleScreen = document.getElementById('title-screen')!;
const btnContinue = document.getElementById('btn-continue')!;
const hudTop = document.getElementById('hud-top')!;
const hudBottom = document.getElementById('hud-bottom')!;
const toastEl = document.getElementById('toast-banner')!;
const saveWarningEl = document.getElementById('save-warning')!;
const contextPromptEl = document.getElementById('context-prompt')!;
const fishingHudEl = document.getElementById('fishing-hud')!;
const dialogueBoxEl = document.getElementById('dialogue-box')!;
const dlgTextEl = document.getElementById('dlg-text')!;
const dlgMoreBtn = document.getElementById('dlg-more') as HTMLButtonElement;
const portraitCanvas = document.getElementById('portrait-canvas') as HTMLCanvasElement;
const modalBackdrop = document.getElementById('modal-backdrop')!;
const modalTitle = document.getElementById('modal-title')!;
const modalContent = document.getElementById('modal-content')!;
{ // sticky tab rows dock right under the (sticky) modal header, whose ribbon title may wrap to two lines on a phone
  const hdr = modalTitle.parentElement!, panel = hdr.parentElement!;
  const dock = (): void => { panel.style.setProperty('--tabs-top', `${Math.max(0, hdr.offsetHeight - parseFloat(getComputedStyle(panel).paddingTop || '0'))}px`); };
  new ResizeObserver(dock).observe(hdr);
}
const touchControlsEl = document.getElementById('touch-controls')!;
const introLayerEl = document.getElementById('intro-layer')!;
const introKickerEl = document.getElementById('intro-kicker')!;
const introArtEl = document.getElementById('intro-art')!;
const introTitleEl = document.getElementById('intro-title')!;
const introBodyEl = document.getElementById('intro-body')!;
const introDotsEl = document.getElementById('intro-dots')!;
const introBackBtn = document.getElementById('intro-back') as HTMLButtonElement;
const introSkipBtn = document.getElementById('intro-skip') as HTMLButtonElement;
const introNextBtn = document.getElementById('intro-next') as HTMLButtonElement;
const questPlaqueEl = document.getElementById('quest-plaque')!;
const ppLayerEl = document.getElementById('passport-layer')!;
const ppKickerEl = document.getElementById('pp-kicker')!;
const ppTitleEl = document.getElementById('pp-title')!;
const ppStageNameEl = document.getElementById('pp-stage-name')!;
const ppStageOmenEl = document.getElementById('pp-stage-omen')!;
const ppSignEl = document.getElementById('pp-sign')!;
const ppPacksEl = document.getElementById('pp-packs')!;
const ppHintEl = document.getElementById('pp-hint')!;
const ppNameEl = document.getElementById('pp-name') as HTMLInputElement;
const ppMonthEl = document.getElementById('pp-month') as HTMLSelectElement;
const ppDayEl = document.getElementById('pp-day') as HTMLSelectElement;
const ppDoneBtn = document.getElementById('pp-done') as HTMLButtonElement;
const ppCancelBtn = document.getElementById('pp-cancel') as HTMLButtonElement;
const ppFallbackEl = document.getElementById('pp-fallback') as HTMLCanvasElement;

try {
  if (!saveWasReset && localStorage.getItem(SAVE_KEY)) {
    btnContinue.style.display = 'inline-block';
  }
} catch {
  // Storage is unavailable: the title screen can still start a fresh game.
}

let toastTimer = 0;
function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.add('visible');
  toastTimer = 3.2;
}

function showSaveWarning(message: string | null): void {
  saveWarningEl.textContent = message ?? '';
  saveWarningEl.style.display = message ? 'block' : 'none';
}

/** Tell the player why their save was reset, and let them export or restore the untouched backup. */
function showSaveResetNotice(): void {
  const notice = saveResetNotice;
  if (!notice) return;
  const backdrop = document.getElementById('save-notice')!;
  const title = document.getElementById('save-notice-title')!;
  const body = document.getElementById('save-notice-body')!;
  const meta = document.getElementById('save-notice-meta')!;
  const statusEl = document.getElementById('save-notice-status')!;
  const exportBtn = document.getElementById('btn-notice-export')!;
  const restoreBtn = document.getElementById('btn-notice-restore')!;
  const dismissBtn = document.getElementById('btn-notice-dismiss')!;
  const oldMap = notice.reason === 'pre-v13';
  title.textContent = oldMap ? 'Old-island save reset' : 'Unreadable save reset';
  body.textContent = oldMap
    ? 'Drowned Hollow has been redrawn from the ground up. Your old save belonged to the old map, so a fresh game has started.'
    : 'Drowned Hollow could not read your save, so a fresh game has started.';
  const backupWhere = notice.backedUp
    ? `The original save was copied unchanged into the browser backup slot (${SAVE_BACKUP_KEY}).`
    : `The original save could not be copied to backup storage (${notice.backupError ?? 'storage unavailable'}). Export it now to keep a copy.`;
  meta.textContent = `${backupWhere} Restore to slot puts the original data back in the active save slot${oldMap ? '; it will reset again when loaded on this map' : ''}.`;
  statusEl.textContent = '';

  exportBtn.onclick = () => {
    const blob = new Blob([notice.raw], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `drowned-hollow-backup-${notice.reason}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    statusEl.textContent = 'Backup exported.';
  };
  restoreBtn.onclick = () => {
    if (!restoreSaveBackup(notice.raw)) {
      statusEl.textContent = saveWriteError ?? 'The backup could not be restored. Check browser storage permissions and try again.';
      return;
    }
    statusEl.textContent = 'Backup restored to the active save slot. Reloading...';
    setTimeout(() => location.reload(), 250);
  };
  dismissBtn.onclick = () => {
    backdrop.style.display = 'none';
    clearSaveResetNotice();
  };
  backdrop.style.display = 'flex';
}

setSaveWriteErrorHandler((message) => {
  showSaveWarning(message);
  if (message) showToast(message);
});
if (saveWriteError) showSaveWarning(saveWriteError);
showSaveResetNotice();

// ---- Pass 20/22: diegetic Arrival Intro + First-Tide guide ------------------------------------------
function paintArrivalIntro(): void {
  const p = ARRIVAL_PLAQUES[introIndex] ?? ARRIVAL_PLAQUES[0];
  introKickerEl.textContent = p.kicker;
  introArtEl.innerHTML = p.art;
  introTitleEl.textContent = p.title;
  introBodyEl.textContent = p.body;
  introDotsEl.innerHTML = ARRIVAL_PLAQUES.map((_, i) => `<span class="intro-dot${i === introIndex ? ' on' : ''}"></span>`).join('');
  introBackBtn.style.display = introIndex === 0 ? 'none' : '';
  introSkipBtn.textContent = introReplay ? 'Close' : 'Skip Intro';
  introNextBtn.textContent = introIndex === ARRIVAL_PLAQUES.length - 1 ? (introReplay ? 'Close' : 'Step Ashore') : 'Next';
}
function showArrivalIntro(index: number, replay: boolean): void {
  introActive = true;
  introReplay = replay;
  introIndex = Math.max(0, Math.min(ARRIVAL_PLAQUES.length - 1, index));
  introLayerEl.classList.add('show');
  introLayerEl.setAttribute('aria-hidden', 'false');
  paintArrivalIntro();
  updateTutorialHud();
  checkTouchMode();
}
function finishArrivalIntro(): void {
  if (!introActive) return;
  introActive = false;
  introLayerEl.classList.remove('show');
  introLayerEl.setAttribute('aria-hidden', 'true');
  if (!introReplay) {
    state.tutorial.introSeen = true;
    saveState(state);
    // Pass 21: the Arrival Passport creator opens right after the intro plaques on a new game.
    if (!state.passport.creatorSeen) openPassport('arrival');
    else showToast(`Welcome ashore, ${state.passport.name}.`);
  }
  updateTutorialHud();
  checkTouchMode();
}
function stepArrivalIntro(delta: number): void {
  if (!introActive) return;
  const next = introIndex + delta;
  if (next < 0) return;
  if (next >= ARRIVAL_PLAQUES.length) { finishArrivalIntro(); return; }
  introIndex = next;
  paintArrivalIntro();
}
introBackBtn.addEventListener('click', () => stepArrivalIntro(-1));
introNextBtn.addEventListener('click', () => stepArrivalIntro(1));
introSkipBtn.addEventListener('click', finishArrivalIntro);
questPlaqueEl.addEventListener('click', (e) => {
  const target = e.target as HTMLElement | null;
  if (!target?.closest('#quest-skip')) return;
  dismissTutorial(state.tutorial);
  saveState(state);
  updateTutorialHud();
  showToast('First-Tide skipped. Restart it any time from the Ledger (L).');
});
/** Record a First-Tide milestone, save it, and announce the new beat once. */
function tutorialNote(mut: (t: TutorialSave) => boolean): void {
  const before = state.tutorial.step;
  if (!mut(state.tutorial)) return;
  saveState(state);
  if (state.tutorial.step !== before) {
    if (state.tutorial.step >= FIRST_TIDE_STEPS) {
      showToast(FIRST_TIDE_DONE_TOAST);
      if (started) soundEngine.playSfx('fanfare');
    } else {
      const v = tutorialView(state);
      if (v) showToast(`First-Tide: ${v.title}.`);
    }
  }
  updateTutorialHud();
}
/** Direction (screen-clockwise degrees from up) and distance to Obediah's live post for the meet cue. */
function firstTideCuePoint(): { x: number; z: number } | null {
  if (!started || state.location !== 'peninsula') return null;
  const v = tutorialView(state);
  if (!v || v.step !== 0) return null;
  const def = findNpc('malakor');
  if (!def) return null;
  const sp = npcSpot(def);
  return { x: sp.x, z: sp.z };
}
function firstTideCue(): { deg: number; dist: number; label: string } | null {
  const pt = firstTideCuePoint();
  if (!pt) return null;
  const dx = pt.x - state.playerX, dz = pt.z - state.playerY;
  return { deg: Math.round((Math.atan2(dx, -dz) * 180) / Math.PI), dist: Math.hypot(dx, dz), label: 'Obediah Marsh' };
}
function updateTutorialHud(): void {
  if (!started || introActive || passportActive || activeModal || activeDialogueNpcId || (fishing.active && fishing.phase === 'result')) {
    if (questPlaqueEl.style.display !== 'none') questPlaqueEl.style.display = 'none';
    questPlaqueEl.dataset.sig = '';
    return;
  }
  renderTutorialPlaque(questPlaqueEl, state, firstTideCue());
}

// ---- Pass 21: ACNH-style Arrival Passport creator + Sanctum Mirror ------------------------------
const PASSPORT_GROUPS: Array<{ key: keyof PassportSave; el: string; options: readonly PassportChoice[] }> = [
  { key: 'skin', el: 'pp-skin', options: SKINS },
  { key: 'hairStyle', el: 'pp-hair-style', options: HAIR_STYLES },
  { key: 'hairColor', el: 'pp-hair-color', options: HAIR_COLORS },
  { key: 'eyeShape', el: 'pp-eye-shape', options: EYE_SHAPES },
  { key: 'eyeColor', el: 'pp-eye-color', options: EYE_COLORS },
  { key: 'nose', el: 'pp-nose', options: NOSES },
  { key: 'mouth', el: 'pp-mouth', options: MOUTHS },
  { key: 'blush', el: 'pp-blush', options: BLUSHES },
  { key: 'sigil', el: 'pp-sigil', options: SIGILS },
  { key: 'sigilColor', el: 'pp-sigil-color', options: SIGIL_COLORS },
];
/** The Main Hall mirror fixture or a placed Standing Mirror (furniture shape 'mirror'). */
function isMirrorProp(p: PlacedProp): boolean {
  return ITEMS[p.itemId]?.furn?.shape === 'mirror';
}
function nearSanctumMirror(): boolean {
  return state.location === 'sanctum' && Math.hypot(state.playerX - (SANCTUM_MIRROR_POS.tx + 0.5), state.playerY - (SANCTUM_MIRROR_POS.ty + 0.5)) < 1.9;
}
/** Push the saved Passport look onto the 3D player (no-op until the world has loaded; it applies on create too). */
function applyPassportLook(): void {
  world?.setPlayerLook(playerHeadLook(state.passport));
}
/** 2D face-atlas portrait used only when a WebGL preview context cannot be created. */
function drawPassportFallback(): void {
  if (!passportDraft) return;
  if (ppCanvasEl) ppCanvasEl.style.display = 'none';
  ppFallbackEl.style.display = 'block';
  facePortrait(ppFallbackEl, playerHeadLook(passportDraft), 'neutral', state.dread / 100);
}
function syncPassportPreview(): void {
  if (!passportDraft) return;
  const look = playerHeadLook(passportDraft);
  if (passportPreview) passportPreview.setLook(look);
  else if (ppFallbackEl.style.display !== 'none') drawPassportFallback();
}
/** Redraw the chips, tide-sign, stage captions and pack list from the current draft. Never rebuilds the name input. */
function renderPassport(): void {
  const d = passportDraft;
  if (!d) return;
  const month = Math.max(1, Math.min(12, Math.floor(d.month) || 1));
  const days = monthDays(month);
  if (ppDayEl.dataset.month !== String(month)) {
    ppDayEl.innerHTML = Array.from({ length: days }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
    ppDayEl.dataset.month = String(month);
  }
  ppMonthEl.value = String(month);
  ppDayEl.value = String(Math.min(days, d.day));
  if (document.activeElement !== ppNameEl) ppNameEl.value = d.name;
  for (const g of PASSPORT_GROUPS) {
    const host = document.getElementById(g.el)!;
    const cur = String(d[g.key]);
    host.innerHTML = g.options.map((o) => {
      const locked = !d.packs.includes(o.pack);
      const on = o.id === cur;
      const sw = o.hex ? `<i class="pp-swatch" style="background:${o.hex}"></i>` : '';
      const tip = locked ? `Locked - ${PASSPORT_PACKS.find((p) => p.id === o.pack)?.how ?? o.pack}` : o.label;
      return `<button type="button" class="pp-chip${on ? ' on' : ''}${locked ? ' locked' : ''}" data-group="${g.key}" data-id="${o.id}" aria-pressed="${on ? 'true' : 'false'}"${locked ? ' disabled' : ''} title="${tip}">${sw}${o.label}</button>`;
    }).join('');
  }
  const sign = tideSign(month, d.day);
  ppSignEl.innerHTML = `<b>${sign.name}</b><span>${sign.omen}</span>`;
  ppStageNameEl.textContent = d.name || 'Groundskeeper';
  ppStageOmenEl.textContent = `${sign.name} · ${sign.omen}`;
  ppHintEl.textContent = `${d.name || 'Groundskeeper'} · ${sign.name} · ${MONTHS[month - 1]} ${d.day}`;
  ppPacksEl.innerHTML = PASSPORT_PACKS.map((p) => {
    const has = d.packs.includes(p.id);
    return `<li class="pp-pack${has ? ' on' : ''}"><b>${p.label}${has ? ' ✓' : ''}</b> <span>${has ? p.reward : `Locked - ${p.how}`}</span></li>`;
  }).join('');
}
/** A fresh canvas for each open (the previous WebGL context is released on close). */
function freshPassportCanvas(): HTMLCanvasElement {
  const cur = document.getElementById('pp-canvas') as HTMLCanvasElement;
  const fresh = cur.cloneNode(false) as HTMLCanvasElement;
  cur.replaceWith(fresh);
  return fresh;
}
function openPassport(mode: 'arrival' | 'mirror'): void {
  if (passportActive || introActive) return;
  const fresh = refreshPassportUnlocks(state.passport, state, state.devotion);
  if (fresh.length && started) showToast(`Passport packs unlocked: ${fresh.map((id) => PACK_LABEL[id] ?? id).join(', ')}.`);
  passportMode = mode;
  passportActive = true;
  resetMovementFeel();   // no sprint ramp, skid or held touch-B carries into (or out of) the creator
  passportDraft = { ...state.passport, packs: [...state.passport.packs] };
  ppTitleEl.textContent = mode === 'arrival' ? 'Arrival Passport' : 'Sanctum Mirror';
  ppKickerEl.textContent = mode === 'arrival' ? 'The Shore · New Arrival' : 'The Sanctum · A Quiet Look';
  ppDoneBtn.textContent = mode === 'arrival' ? 'Step Ashore' : 'Keep This Face';
  ppCancelBtn.textContent = mode === 'arrival' ? 'Use the Shore Defaults' : 'Cancel';
  ppMonthEl.innerHTML = MONTHS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('');
  ppDayEl.dataset.month = '';
  ppNameEl.value = passportDraft.name;
  renderPassport();
  ppLayerEl.classList.add('show');
  ppLayerEl.setAttribute('aria-hidden', 'false');
  const token = ++ppOpenToken;
  ppCanvasEl = freshPassportCanvas();
  ppCanvasEl.style.display = '';
  ppFallbackEl.style.display = 'none';
  passportPreview = null;
  void createPassportPreview(ppCanvasEl, playerHeadLook(passportDraft)).then((pv) => {
    if (token !== ppOpenToken || !passportActive || !passportDraft) { pv?.dispose(); return; }
    if (!pv) { drawPassportFallback(); return; }
    passportPreview = pv;
    pv.setLook(playerHeadLook(passportDraft));
  });
  checkTouchMode();
  updateTutorialHud();
}
/** Close the creator. `apply` keeps the edits; Cancel keeps the old look, while an arrival Skip applies the shore defaults. */
function closePassport(apply: boolean): void {
  if (!passportActive) return;
  const mode = passportMode;
  const draft = passportDraft;
  passportActive = false;
  passportDraft = null;
  ppOpenToken++;
  ppLayerEl.classList.remove('show');
  ppLayerEl.setAttribute('aria-hidden', 'true');
  passportPreview?.dispose();
  passportPreview = null;
  ppCanvasEl = null;
  if (mode === 'arrival') {
    state.passport = apply && draft ? { ...draft, name: cleanName(draft.name), creatorSeen: true } : { ...defaultPassport(), creatorSeen: true };
    refreshPassportUnlocks(state.passport, state, state.devotion);
    applyPassportLook();
    saveState(state);
    showToast(`Welcome ashore, ${state.passport.name}. First-Tide: meet Obediah Marsh at the plaza overlook.`);
  } else if (apply && draft) {
    state.passport = { ...draft, name: cleanName(draft.name), creatorSeen: true };
    refreshPassportUnlocks(state.passport, state, state.devotion);
    applyPassportLook();
    saveState(state);
    showToast('Your look is set. The mirror will remember it.');
  }
  checkTouchMode();
  updateTutorialHud();
}
ppLayerEl.addEventListener('click', (e) => {
  const target = e.target as HTMLElement | null;
  const chip = target?.closest('.pp-chip') as HTMLButtonElement | null;
  if (!chip || chip.disabled || !passportDraft) return;
  const group = chip.dataset.group as keyof PassportSave | undefined;
  const id = chip.dataset.id;
  const def = PASSPORT_GROUPS.find((g) => g.key === group);
  if (!def || id === undefined || !def.options.some((o) => o.id === id && passportDraft!.packs.includes(o.pack))) return;
  (passportDraft as unknown as Record<string, string>)[group as string] = id;
  renderPassport();
  syncPassportPreview();
});
ppNameEl.addEventListener('input', () => {
  if (!passportDraft) return;
  const raw = ppNameEl.value.replace(/[<>]/g, '');
  if (raw !== ppNameEl.value) ppNameEl.value = raw;
  if (raw.length > MAX_NAME) ppNameEl.value = raw.slice(0, MAX_NAME);
  passportDraft.name = ppNameEl.value.slice(0, MAX_NAME);
  ppStageNameEl.textContent = passportDraft.name || 'Groundskeeper';
  ppHintEl.textContent = `${passportDraft.name || 'Groundskeeper'} · ${tideSign(passportDraft.month, passportDraft.day).name} · ${MONTHS[passportDraft.month - 1]} ${passportDraft.day}`;
});
ppNameEl.addEventListener('change', () => {
  if (!passportDraft) return;
  passportDraft.name = cleanName(ppNameEl.value);
  ppNameEl.value = passportDraft.name;
  renderPassport();
});
ppMonthEl.addEventListener('change', () => {
  if (!passportDraft) return;
  passportDraft.month = Math.max(1, Math.min(12, Number(ppMonthEl.value) || 1));
  passportDraft.day = Math.min(passportDraft.day, monthDays(passportDraft.month));
  renderPassport();
});
ppDayEl.addEventListener('change', () => {
  if (!passportDraft) return;
  passportDraft.day = Math.max(1, Math.min(monthDays(passportDraft.month), Number(ppDayEl.value) || 1));
  renderPassport();
});
document.getElementById('pp-turn-l')!.addEventListener('click', () => passportPreview?.spin(-Math.PI / 4));
document.getElementById('pp-turn-r')!.addEventListener('click', () => passportPreview?.spin(Math.PI / 4));
ppDoneBtn.addEventListener('click', () => closePassport(true));
ppCancelBtn.addEventListener('click', () => closePassport(false));

// ---- real-time clock, tide & weather ---------------------------------------
let tideCache: { key: number; info: TideInfo } | null = null;
let wxCache: { key: number; dread: number; info: WeatherInfo } | null = null;
// Pass B: Drowned Lantern Festival (pure schedule + runtime-only debug override; the save only records claimed keepsake nights).
let festCache: { key: string; info: FestivalInfo } | null = null;
let lastFestival: boolean | null = null;
function currentFestival(): FestivalInfo {
  const key = `${state.day}:${Math.floor(state.minuteOfDay)}:${festivalDebug.force}`;
  if (!festCache || festCache.key !== key) festCache = { key, info: festivalAt(state.day, state.minuteOfDay, gameNowMs()) };
  return festCache.info;
}
/** Tide right now (recomputed once per in-game minute). */
function currentTide(): TideInfo {
  const key = state.day * 1440 + Math.floor(state.minuteOfDay) + wxDebug.tideShiftMin * 7;
  if (!tideCache || tideCache.key !== key) tideCache = { key, info: tideInfo(state.day, state.minuteOfDay) };
  return tideCache.info;
}
function currentWeather(): WeatherInfo {
  const key = state.day * 1440 + Math.floor(state.minuteOfDay);
  const dr = Math.floor(state.dread / 5);
  if (!wxCache || wxCache.key !== key || wxCache.dread !== dr || (wxDebug.weather !== null && wxCache.info.kind !== wxDebug.weather)) wxCache = { key, dread: dr, info: weatherAt(state.day, state.minuteOfDay, getSeason(state), state.dread) };
  return wxCache.info;
}
// ---- Pass 9: idle barks (weather / tide / time / Dread aware one-liners over nearby villagers)
const barks: Record<string, string> = {};
const barkUntil: Record<string, number> = {};
const barkNext: Record<string, number> = {};
let barkCount = 0;
let barkScan = 0;
let unlockTick = 0;
const FISH_WATCH = ['Anything biting?', 'Patience. The water decides.', 'Mind the line, friend.', 'Good spot, that.', 'Shh... I think something looked up.'];
const FISH_WATCH_DREAD = ['Something is watching the bobber back.', 'Do not reel in what looks at you.', 'The line is too still. Please stop.'];
function updateBarks(dt: number): void {
  for (const id of Object.keys(barks)) if (timeSec > (barkUntil[id] ?? 0)) delete barks[id];
  barkScan -= dt;
  if (barkScan > 0) return;
  barkScan = 1.2;
  if (state.location !== 'peninsula' || activeModal || activeDialogueNpcId || introActive || passportActive || Object.keys(barks).length) return;
  for (const def of liveNpcs()) {
    if (npcHome(state, def) !== 'peninsula') continue;
    const a = npcSpot(def);
    const d = Math.hypot(state.playerX - a.x, state.playerY - a.z);
    if (d > 4.8 || d < 1.2 || timeSec < (barkNext[def.id] ?? 0)) continue;
    if (fishing.active && fishing.phase !== 'casting') {
      // somebody watching you fish: a quiet remark, rarer
      const line = state.dread >= 60 ? FISH_WATCH_DREAD[barkCount++ % FISH_WATCH_DREAD.length] : FISH_WATCH[barkCount++ % FISH_WATCH.length];
      barks[def.id] = line; barkUntil[def.id] = timeSec + 5.5; barkNext[def.id] = timeSec + 70 + Math.random() * 40;
      return;
    }
    const arch = PROFILES[def.id]?.archetype ?? (VISITOR_BY_ID[def.id] as { archetype?: string } | undefined)?.archetype;
    barks[def.id] = barkFor({ archetype: arch, weather: currentWeather().kind, tide: currentTide().level, phase: getTimePhase(state.minuteOfDay), dread: state.dread, n: barkCount++ + def.id.length, festival: currentFestival().active });
    barkUntil[def.id] = timeSec + 6.5;
    barkNext[def.id] = timeSec + 45 + Math.random() * 40;
    return;
  }
}
let hazeTick = 0;
const shellEl = document.getElementById('game-shell')!;
let lastTideLevel: TideLevel | null = null;
let lastWeatherKind: WeatherKind | null = null;
/** A new calendar day (the real clock rolled past midnight). */
function onDayTurn(days: number): void {
  for (const id of Object.keys(state.npcs)) state.npcs[id].fulfilledToday = false;
  pickups = spawnPickups(state);
  checkSeasonTurn();
  showToast(`A new day: ${dateLabel(gameNowMs())} (Day ${state.day}).${days > 1 ? ` ${days} days have passed.` : ''}`);
}
/** Returning to a save after a break: the world moved on in real time. Capped and gentle (see state/clock.ts). */
function welcomeBack(rep: ResumeReport): void {
  if (rep.kind === 'rollback') { showToast('The system clock moved backwards. The calendar holds its day.'); return; }
  if (rep.kind !== 'away') return;
  const hrs = rep.hoursAway;
  state.dread = Math.max(Math.min(state.dread, 8), state.dread - Math.min(30, hrs * 2));
  state.sanity = Math.min(100, state.sanity + Math.min(40, hrs * 4));
  let goods = 0;
  const shifts = Math.min(3, Math.max(rep.appliedDays, hrs >= 6 ? 1 : 0));
  for (let i = 0; i < shifts; i++) for (const id of Object.keys(state.npcs)) if (state.npcs[id].chore !== 'none') { assignChoreEffect(state, state.npcs[id].chore); goods++; }
  const away = rep.realDays >= 1 ? `${rep.appliedDays} day${rep.appliedDays === 1 ? '' : 's'}${rep.realDays > rep.appliedDays ? ` (of ${rep.realDays})` : ''}` : fmtDuration(hrs * 60);
  showToast(`Welcome back. ${away} passed on the island. Dread eased${goods ? '; the cultists left goods' : ''}.`);
}
/** Pull day + time of day from the wall clock (once at load; every frame in tick). */
function syncClock(): void {
  const st = stepClock(state.clock, state.day);
  state.minuteOfDay = st.minuteOfDay;
  if (st.daysAdvanced > 0) { state.day = st.day; if (started) onDayTurn(st.daysAdvanced); }
}

function simEnv(): SimEnv {
  return {
    px: state.playerX,
    py: state.playerY,
    moving: playerMoving,
    sprint: playerSprinting,
    dread: state.dread,
    season: getSeason(state),
    phase: getTimePhase(state.minuteOfDay),
    tide: getTideLevel(state.day, state.minuteOfDay),
    weather: currentWeather().kind,
    rodTier: state.rodTier,
    arena: state.location === 'peninsula' ? 'peninsula' : state.location === 'grotto' ? 'grotto' : null,
  };
}

function beginGame(reset: boolean, opts: { skipIntro?: boolean } = {}): void {
  soundEngine.unlock();
  if (reset) {
    state = createInitialState();
    saveState(state);
  } else {
    state = loadState();
    if (saveResetNotice) showSaveResetNotice();
  }
  const resumeRep = reset ? null : resumeClock(state.clock);
  syncClock();
  soundEngine.setMuted(state.muted);
  pickups = spawnPickups(state);
  sim.cancel();
  sim.shadows = [];
  lastSeason = getSeason(state);
  lastFestival = null;
  festCache = null;
  applyPassportLook();
  refreshRodButton();
  refreshToolButtons();
  resetMovementFeel();
  started = true;
  titleScreen.style.display = 'none';
  hudTop.style.display = 'flex';
  hudBottom.style.display = 'flex';
  checkTouchMode();
  if (!opts.skipIntro && !state.tutorial.introSeen) {
    showArrivalIntro(0, false); // new games, or a Continue after quitting mid-intro (progress is kept)
  } else if (!opts.skipIntro && !state.passport.creatorSeen) {
    openPassport('arrival'); // quit during the passport: Continue opens it again, progress kept
  } else {
    showToast(`Welcome ashore, ${state.passport.name}.`);
  }
  if (resumeRep) welcomeBack(resumeRep);
  world?.snapWeather();
  updateTutorialHud();
}

document.getElementById('btn-start-new')!.addEventListener('click', () => beginGame(true));
btnContinue.addEventListener('click', () => beginGame(false));

function checkTouchMode(): void {
  const isNarrow = window.innerWidth <= 760 || 'ontouchstart' in window;
  touchControlsEl.classList.toggle('enabled', started && isNarrow && !introActive && !passportActive);
}
window.addEventListener('resize', checkTouchMode);

// Input tracking
const keys = new Set<string>();
let joyX = 0;
let joyY = 0;

window.addEventListener('keydown', (e) => {
  if (!started) return;
  const k = e.key.toLowerCase();
  // typing in a form field (the Passport name box) is never a held movement / hold-B sprint key
  const tgt = e.target as HTMLElement | null;
  if (!(tgt && /^(INPUT|TEXTAREA|SELECT)$/.test(tgt.tagName))) keys.add(k);

  if (introActive) {
    if (k === 'escape') { e.preventDefault(); finishArrivalIntro(); }
    else if (k === 'arrowleft') { e.preventDefault(); stepArrivalIntro(-1); }
    else if (k === 'enter' || k === ' ') { e.preventDefault(); stepArrivalIntro(1); }
    return;
  }
  if (passportActive) {
    if (k === 'escape') { e.preventDefault(); closePassport(false); }
    return;
  }

  if (k === 'escape') {
    if (toolWheel?.isOpen()) toolWheel.close();
    else if (activeModal) closeModal();
    else if (activeDialogueNpcId) closeDialogue();
    else if (placementItemId) cancelPlacement();
    else if (fishing.active) sim.cancel();
    return;
  }
  if (activeModal || activeDialogueNpcId) {
    if ((k === 'e' || k === ' ') && activeDialogueNpcId) { e.preventDefault(); advanceDialogue(); }
    return;
  }

  if (k === 'q' || k === 'tab') { e.preventDefault(); toolWheel?.toggle(); return; }
  if (toolWheel?.isOpen()) return;
  if (k === '1') selectTool('hand');
  else if (k === '2') selectTool('net');
  else if (k === '3') selectTool('rod');
  else if (k === '4') selectTool('lantern');
  else if (k === '5') selectTool('shovel');
  else if (k === '6') selectTool('axe');
  else if (k === 'i') openModal('inventory');
  else if (k === 'c') openModal('craft');
  else if (k === 'l') openModal('ledger');
  else if (k === 'm') { museumTab = 'donate'; openModal('museum'); }
  else if (k === 'g') { museumTab = 'fish'; openModal('museum'); }
  else if (k === 't') advanceSeason();
  else if (k === 'q') triggerElderSigil();
  else if (k === 'x') stashProp();
  else if (k === 'r' && placementItemId) {
    placementRotation = ((placementRotation + 1) % 4) as 0 | 1 | 2 | 3;
    showToast('Rotated prop');
  } else if (k === 'e' || k === ' ') {
    e.preventDefault();
    if (e.repeat && fishing.active) return;   // a held key must not count as a second press of the hook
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
  if (!started || activeModal || activeDialogueNpcId || introActive || passportActive) return;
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
  try { joyBase.setPointerCapture(e.pointerId); } catch { /* synthetic pointer events have no active pointer to capture */ }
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
{
  // Pass 21: touch B (hold to sprint) — pressed by pointer/touch, released on up/cancel; mirrors holding the B key.
  const sprintBtn = document.getElementById('touch-sprint')!;
  const setTouchSprint = (on: boolean): void => {
    touchSprint = on;
    sprintBtn.classList.toggle('held', on);
    sprintBtn.setAttribute('aria-pressed', String(on));
  };
  sprintBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    soundEngine.unlock();
    try { sprintBtn.setPointerCapture(e.pointerId); } catch { /* synthetic pointer events */ }
    setTouchSprint(true);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) sprintBtn.addEventListener(ev, () => setTouchSprint(false));
  sprintBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('blur', () => setTouchSprint(false));
}

// HUD button bindings
document.querySelectorAll<HTMLButtonElement>('.tool-btn[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => selectTool(btn.dataset.tool as ToolId));
});
document.getElementById('btn-inv')!.addEventListener('click', () => openModal('inventory'));
document.getElementById('btn-craft')!.addEventListener('click', () => openModal('craft'));
document.getElementById('btn-ledger')!.addEventListener('click', () => openModal('ledger'));
document.getElementById('btn-museum')!.addEventListener('click', () => { museumTab = 'donate'; openModal('museum'); });
document.getElementById('btn-sigil')!.addEventListener('click', () => triggerElderSigil());
{
  // HUD declutter: the rarely used buttons (Sigil, Mute, Save, debug Season) live behind one Menu button
  const menuBtn = document.getElementById('btn-menu')!;
  const menu = document.getElementById('hud-menu')!;
  const setMenu = (open: boolean): void => { menu.style.display = open ? 'flex' : 'none'; menuBtn.setAttribute('aria-expanded', String(open)); menuBtn.classList.toggle('primary', open); };
  menuBtn.addEventListener('click', (e) => { e.stopPropagation(); setMenu(menu.style.display === 'none'); });
  menu.addEventListener('click', () => setMenu(false));
  document.addEventListener('pointerdown', (e) => { if (menu.style.display !== 'none' && !menu.contains(e.target as Node) && e.target !== menuBtn) setMenu(false); });
}
document.getElementById('btn-mute')!.addEventListener('click', () => {
  state.muted = !state.muted;
  soundEngine.setMuted(state.muted);
  document.getElementById('btn-mute')!.textContent = state.muted ? 'Unmute' : 'Mute';
  saveState(state);
});
document.getElementById('btn-season')!.addEventListener('click', () => advanceSeason());
document.getElementById('btn-save')!.addEventListener('click', () => {
  if (saveState(state)) showToast('Saved.');
});
document.getElementById('btn-modal-close')!.addEventListener('click', closeModal);
document.getElementById('btn-rotate-prop')!.addEventListener('click', () => {
  placementRotation = ((placementRotation + 1) % 4) as 0 | 1 | 2 | 3;
});
document.getElementById('btn-cancel-place')!.addEventListener('click', cancelPlacement);
document.getElementById('btn-stash')!.addEventListener('click', () => stashProp());

function ownedToolTiers(): { net: number; shovel: number; axe: number } {
  return { net: toolTier(state, 'net'), shovel: toolTier(state, 'shovel'), axe: toolTier(state, 'axe') };
}
const ROMAN = ['I', 'II', 'III'];
/** Shovel / Axe hotbar buttons only exist once the tool does, and carry their tier numeral. */
function refreshToolButtons(): void {
  const t = ownedToolTiers();
  const set = (id: string, tier: number, label: string): void => {
    const b = document.getElementById(id) as HTMLElement | null;
    if (!b) return;
    b.style.display = tier >= 0 ? 'inline-block' : 'none';
    if (tier >= 0) b.textContent = `${label} ${ROMAN[tier]}`;
  };
  set('tool-shovel', t.shovel, '5 Spade');
  set('tool-axe', t.axe, '6 Axe');
  const net = document.querySelector<HTMLButtonElement>('.tool-btn[data-tool="net"]');
  if (net) net.textContent = `2 Net ${ROMAN[t.net]}`;
  toolWheel?.refresh();
  if ((state.activeTool === 'shovel' && t.shovel < 0) || (state.activeTool === 'axe' && t.axe < 0)) selectTool('hand');
}

let toolWheel: ReturnType<typeof createToolWheel> | null = null;
function wheelItems(): Array<{ id: string; label: string; tier?: string; key?: string; passive?: boolean; note?: string }> {
  const t = ownedToolTiers();
  const out: Array<{ id: string; label: string; tier?: string; key?: string; passive?: boolean; note?: string }> = [
    { id: 'hand', label: 'Hand', key: '1', note: 'Pick, talk, stash' },
    { id: 'net', label: 'Net', tier: ROMAN[t.net], key: '2', note: 'Catch critters' },
    { id: 'rod', label: 'Rod', tier: ROMAN[state.rodTier], key: '3', note: 'Cast at water' },
    { id: 'lantern', label: 'Lantern', key: '4', note: 'Light the dark' },
  ];
  if (t.shovel >= 0) out.push({ id: 'shovel', label: 'Spade', tier: ROMAN[t.shovel], key: '5', note: 'Dig mounds' });
  if (t.axe >= 0) out.push({ id: 'axe', label: 'Axe', tier: ROMAN[t.axe], key: '6', note: 'Fell pines, clear brush' });
  if (ownsTool(state, 'vaulting_pole')) out.push({ id: 'pole', label: 'Vaulting Pole', passive: true, note: 'Used at a channel (E)' });
  if (ownsTool(state, 'ladder')) out.push({ id: 'ladder', label: 'Ladder', passive: true, note: 'Used at a bracketed ledge (E)' });
  return out;
}
function initToolWheel(): void {
  const host = document.getElementById('game-shell') ?? document.body;
  toolWheel = createToolWheel(host, hudBottom, {
    items: wheelItems,
    active: () => state.activeTool,
    select: (id) => { if (id === 'pole' || id === 'ladder') showToast(id === 'pole' ? 'Vaulting Pole: face a teal-pennant crossing and press E / ACT.' : 'Portable Ladder: face brass brackets and press E / ACT to climb.'); else selectTool(id as ToolId); },
    onOpen: () => tutorialNote((t) => tutorialNoteWheel(t)),
  });
}

initToolWheel();
function selectTool(tool: ToolId): void {
  if ((tool === 'shovel' && toolTier(state, 'shovel') < 0) || (tool === 'axe' && toolTier(state, 'axe') < 0)) {
    showToast(tool === 'shovel' ? 'No spade yet. Craft one at the Workbench (Tools & Gear).' : 'No axe yet. Craft one at the Workbench (Tools & Gear).');
    return;
  }
  state.activeTool = tool;
  toolWheel?.refresh();
  if (fishing.active && tool !== 'rod') {
    sim.cancel();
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
    showToast('Curator Armitage forbids redecorating The Reliquary.');
    return;
  }
  if (state.location === 'grotto') {
    showToast('Nothing you set down here would stay where you left it.');
    return;
  }
  placementItemId = itemId;
  placementRotation = 0;
  closeModal();
  document.getElementById('btn-rotate-prop')!.style.display = 'inline-block';
  document.getElementById('btn-cancel-place')!.style.display = 'inline-block';
  showToast(`Placing ${ITEMS[itemId].name}: E to place, R to rotate, Esc to cancel.`);
}

function cancelPlacement(): void {
  placementItemId = null;
  document.getElementById('btn-rotate-prop')!.style.display = 'none';
  document.getElementById('btn-cancel-place')!.style.display = 'none';
}

function placePropAt(tx: number, ty: number): void {
  if (!placementItemId) return;
  const loc = state.location === 'sanctum' ? 'sanctum' : 'peninsula';
  if (!canPlaceProp(state, loc, tx, ty)) {
    showToast(isTileWalkable(state, loc, tx, ty) ? 'Keep doorways, water and people clear.' : 'Cannot place here.');
    return;
  }
  if (treeSpeciesOf(placementItemId)) {
    if (loc !== 'peninsula' || PENINSULA_GRID[ty][tx] !== 'grass') { showToast('Saplings only take root in island grass.'); return; }
    if (treeCount(state) >= MAX_TREES) { showToast(`The island cannot feed more than ${MAX_TREES} trees.`); return; }
    if (state.placedProps.some((p) => p.location === 'peninsula' && Math.abs(p.tx - tx) + Math.abs(p.ty - ty) === 1 && isTreeProp(p))) { showToast('Give the roots room: leave a tile between trees.'); return; }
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
    ...(loc === 'sanctum' ? { room: roomNear(tx, ty) } : {}),
    ...(treeSpeciesOf(placementItemId) ? { plantedDay: state.day } : {}),
  });
  soundEngine.playSfx('place');
  const item = ITEMS[placementItemId];
  showToast(`Placed ${item.name} (+${item.devotionBonus ?? 0} Devotion).`);
  if ((state.inventory[placementItemId] ?? 0) <= 0) {
    cancelPlacement();
  }
  saveState(state);
  tutorialNote((t) => tutorialNoteGear(t));
}

function performContextAction(): void {
  if (introActive || passportActive) return;
  if (trav) return;
  if (seatedOn) { standUp(); return; }
  if (placementItemId) {
    const tx = Math.floor(state.playerX + Math.cos(aimAngle) * 1.1);
    const ty = Math.floor(state.playerY + Math.sin(aimAngle) * 1.1);
    placePropAt(tx, ty);
    return;
  }

  // Fishing: ACT lands the catch on the bite, spooks the fish if too early, or reels in an idle line
  if (fishing.active) {
    const r = sim.act(simEnv());
    if (r === 'hook') soundEngine.playSfx('splash');
    return;
  }

  // Abyssal Grotto: stairs, harvest nodes, the colossus' plates
  if (state.location === 'grotto') {
    if (nearGrottoExit()) { leaveGrotto(); return; }
    const nd = state.activeTool === 'rod' ? null : pickGrottoNode();
    if (nd) { gatherGrottoNode(nd); return; }
    if (nearAltar() && state.activeTool !== 'rod') {
      showToast(`Carved plate: "${GROTTO_WHISPERS[altarLine++ % GROTTO_WHISPERS.length]}"`);
      state.dread = Math.min(100, state.dread + 1.5);
      soundEngine.playSfx('scare');
      return;
    }
  }

  // Fruit trees: E on a tree in reach picks (or says when) before any pine / dig node behind it takes the press
  if (state.location === 'peninsula' && state.activeTool === 'hand') {
    const tp = nearbyProp();
    if (tp && isTreeProp(tp) && Math.hypot(state.playerX - (tp.tx + 0.5), state.playerY - (tp.ty + 0.5)) < 1.6) { harvestTree(tp); return; }
  }

  // Sanctum rooms: barred doorways and each room's own interaction
  if (state.location === 'sanctum') {
    const sp = spotNear();
    if (sp) { useRoomSpot(sp); return; }
    if (nearSanctumMirror()) { openPassport('mirror'); return; }
    const mirrorProp = nearbyProp();
    if (mirrorProp && isMirrorProp(mirrorProp)) { openPassport('mirror'); return; }
    const ld = lockedDoorNear();
    if (ld) { showToast(`The door to the ${ROOM_BY_ID[ld.to].name} is barred. Ask Broker Obediah Marsh to raise your Sanctum to the ${MANOR_FOR_TIER[ROOM_BY_ID[ld.to].tier]}.`); soundEngine.playSfx('scare'); return; }
  }

  // Interior exits / specials
  if (state.location !== 'peninsula' && state.location !== 'grotto') {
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
      enterRoom('hall', true);
      showToast('Entered your Sanctum.');
      return;
    }
    if (Math.hypot(state.playerX - (RELIQUARY_DOOR.tx + 0.5), state.playerY - (RELIQUARY_DOOR.ty + 0.2)) < 1.6 && reliquaryStage(state) >= 2) {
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

  if (state.location === 'peninsula' && !trav && nearMote(state) >= 0 && gatherMote(state, rosterUi)) return;

  // Pass 3: ladders, channel vaults, dig spots, trees, brush, the sealed grotto
  if (state.location === 'peninsula' && !trav) {
    const plan = planTraverse(state, aimAngle);
    if (plan) {
      if (plan.missing) { showToast(plan.missing); return; }
      if (plan.install && plan.spot) {
        removeItem(state, 'fixed_ladder', 1);
        state.installedLadders.push(plan.spot);
        soundEngine.playSfx('craft');
        showToast('Fixed Ladder bolted to the rock. Anyone can climb here now.');
        saveState(state);
        return;
      }
      startTraverse(plan);
      return;
    }
    const node = pickNode();
    if (node && nodeToolOk(node)) { useNode(node); return; }
    const ruin = nearRuin();
    if (ruin) { showToast(ruinLine(ruin)); return; }
    if (nearPoleRack()) { takePole(); return; }
    if (nearGrotto()) { examineGrotto(); return; }
  }

  // Talk to nearby NPC (villagers idle around their home, visitors stand at their spot while they are in town)
  for (const def of liveNpcs()) {
    if (npcHome(state, def) !== state.location) continue;
    const sp = npcSpot(def);
    if (Math.hypot(state.playerX - sp.x, state.playerY - sp.z) < 2.0) {
      openDialogue(def.id);
      return;
    }
  }

  // Reliquary exhibits: read the plaques beside a tank, case or pedestal row
  if (state.location === 'reliquary') {
    const ex = nearExhibit();
    if (ex) { museumTab = 'exhibits'; museumFocus = ex.id; openModal('museum'); return; }
  }

  // Tool actions
  if (state.activeTool === 'net') {
    netSwingTimer = 0.25;
    soundEngine.playSfx('net');
    const nt = NET_TIERS[toolTier(state, 'net')];
    const myElev = tileElev(state.playerX, state.playerY);
    const reach = pickups
      .filter((p) => p.kind === 'bug' && tileElev(p.tx, p.ty) === myElev && Math.hypot(state.playerX - (p.tx + 0.5), state.playerY - (p.ty + 0.5)) < nt.radius)
      .sort((a, b) => Math.hypot(state.playerX - a.tx, state.playerY - a.ty) - Math.hypot(state.playerX - b.tx, state.playerY - b.ty))
      .slice(0, nt.max);
    if (reach.length) {
      const names: string[] = [];
      for (const caught of reach) {
        pickups.splice(pickups.indexOf(caught), 1);
        addItem(state, caught.itemId, 1);
        noteCritter(caught.itemId);
        const extras = rollBugDrops(caught.itemId);
        for (const x of extras) addItem(state, x, 1);
        names.push(`${ITEMS[caught.itemId].name}${extras.length ? ` (+ ${extras.map((x) => ITEMS[x].name).join(', ')})` : ''}`);
      }
      soundEngine.playSfx('pickup');
      showToast(`Netted ${names.join(' and ')}!`);
      tutorialNote((t) => tutorialNoteCatch(t));
      saveState(state);
    }
    return;
  }

  if (state.activeTool === 'rod' && (state.location === 'peninsula' || state.location === 'grotto')) {
    const nearPool = state.location === 'grotto'
      ? [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => isGrottoWater(Math.floor(state.playerX) + dx, Math.floor(state.playerY) + dy)))
      : isNearWater(state.playerX, state.playerY);
    if (!nearPool) {
      showToast(state.location === 'grotto' ? 'Stand at the edge of the deep pool to cast.' : 'Stand near dark water or the pier to cast your line.');
    } else if ((sim.baitBoost = state.roster.bait.casts > 0 ? state.roster.bait.boost : 1), sim.cast(simEnv(), aimAngle)) {
      soundEngine.playSfx('net');
      if (state.roster.bait.casts > 0) { state.roster.bait.casts -= 1; if (state.roster.bait.casts === 0) { state.roster.bait.boost = 1; showToast('Your bait is spent.'); } saveState(state); }
    } else {
      showToast('No water that way. Aim toward the surf, the pier or a tidepool.');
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
    tutorialNote((t) => tutorialNoteForage(t, 1));
    saveState(state);
    return;
  }

  // Placed props: sit on seats, otherwise stash with the Hand tool (E again)
  if (state.activeTool === 'hand') {
    const pr = nearbyProp();
    if (pr && pr.itemId === 'gramophone') { setShop('gramophone'); openModal('shop'); return; }
    if (pr && isTreeProp(pr)) { harvestTree(pr); return; }
    if (pr && ITEMS[pr.itemId]?.prop?.seat) { sitOn(pr); return; }
    if (pr) stashProp(pr);
  }
}

// ---------------------------------------------------------------- Pass 3: traversal, digging, chopping
function startTraverse(plan: TraversePlan): void {
  trav = { plan, t: 0, fx: 0, sfx: 0 };
  // A vault or climb starts from a standstill: drop any momentum/skid so the arc is always exact.
  velX = 0; velY = 0; revSpeed = 0; revAge = 9; skidT = 0; skidDur = 0; skidKind = 0; sprintRamp = 0; skidDustDone = true; stepAccum = 0;
  if (fishing.active) sim.cancel();
  soundEngine.playSfx(plan.kind === 'vault' ? 'vault' : 'climb');
  world?.burst('dust', plan.fromX, plan.fromH + 0.05, plan.fromY, 6, 0.8);
}

function updateTraverse(dt: number): void {
  if (!trav) return;
  const T = trav, pl = T.plan;
  if (!T.freeze) T.t += dt;
  const p = Math.min(1, T.t / pl.dur);
  const e = p * p * (3 - 2 * p);
  state.playerX = pl.fromX + (pl.toX - pl.fromX) * e;
  state.playerY = pl.fromY + (pl.toY - pl.fromY) * e;
  const base = pl.fromH + (pl.toH - pl.fromH) * e;
  playerH = pl.kind === 'vault' ? base + Math.sin(Math.PI * p) * (0.9 + pl.gap * 0.25) : base;
  playerFacing = aimAngle = Math.atan2(pl.dz, pl.dx);
  if (pl.kind === 'vault') {
    if (T.fx === 0 && p > 0.14) { T.fx = 1; world?.burst('splash', pl.fromX + pl.dx * 0.9, waterLevelAt(pl.fromX + pl.dx * 0.9, pl.fromY + pl.dz * 0.9) + 0.06, pl.fromY + pl.dz * 0.9, 14, 1); soundEngine.playSfx('splash'); }
    if (T.fx === 1 && p > 0.7) { T.fx = 2; world?.burst('splash', pl.toX - pl.dx * 1.1, waterLevelAt(pl.toX - pl.dx * 1.1, pl.toY - pl.dz * 1.1) + 0.06, pl.toY - pl.dz * 1.1, 8, 0.7); }
  } else {
    T.sfx -= dt;
    if (T.sfx <= 0 && !T.freeze) { T.sfx = 0.3; soundEngine.playSfx('climb'); world?.burst('dust', state.playerX, playerH + 0.1, state.playerY, 2, 0.4); }
  }
  if (p >= 1 && !T.freeze) {
    state.playerX = pl.toX; state.playerY = pl.toY; playerH = pl.toH;
    soundEngine.playSfx('land');
    world?.burst('dust', pl.toX, pl.toH + 0.05, pl.toY, 10, 0.9);
    showToast(pl.kind === 'vault' ? 'Vaulted across!' : pl.toH > pl.fromH ? 'Reached the ledge.' : 'Back on the ground.');
    trav = null;
    saveState(state);
  }
}

/** Pass 14: a ruined plot within reach (its E line says what restores it). */
function nearRuin(): PlotSite | null {
  if (state.location !== 'peninsula') return null;
  for (const p of PLOT_SITES) {
    if (plotBuilt(state, p.id) || tileElev(state.playerX, state.playerY) !== p.elev) continue;
    if (Math.hypot(state.playerX - (p.tx + p.w / 2), state.playerY - (p.ty + p.h / 2)) < Math.max(p.w, p.h) / 2 + 1.7) return p;
  }
  return null;
}
const ruinLine = (p: PlotSite): string => `${p.name}: overgrown ruin. ${p.need} (${clearedCount(state)} cleared so far).`;
function pickNode(): WorldNode | null {
  const elev = tileElev(state.playerX, state.playerY);
  let best: WorldNode | null = null, bd = 1.55;
  for (const n of NODES) {
    if (tileElev(n.tx, n.ty) !== elev || !nodeUp(state, n)) continue;
    const d = Math.hypot(state.playerX - (n.tx + 0.5), state.playerY - (n.ty + 0.5));
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}
/** Auto-use only with the Hand or the matching tool equipped, so the net and rod still work near mounds and trees. */
function nodeToolOk(n: WorldNode): boolean {
  if (CLUTTER_KINDS.has(n.kind)) return state.activeTool === 'hand';
  const own = n.kind === 'dig' ? 'shovel' : 'axe';
  return state.activeTool === 'hand' || state.activeTool === own;
}
const CLUTTER_VERB: Record<string, string> = { weed: 'Pull blight-weed', branch: 'Clear branch pile', boulder: 'Heave aside the boulder' };
function nodePrompt(n: WorldNode): string {
  if (CLUTTER_KINDS.has(n.kind)) return `E: ${CLUTTER_VERB[n.kind]}`;
  if (n.kind === 'dig') {
    const t = toolTier(state, 'shovel');
    if (t < 0) return 'A dig spot (X). Craft a Driftwood Spade at the Workbench.';
    if (t < DIG_NEED_TIER[n.depth ?? 0]) return `The ground rings: needs the ${SHOVEL_NAMES[DIG_NEED_TIER[n.depth ?? 0]]}.`;
    return `E: Dig (${SHOVEL_NAMES[t]})`;
  }
  const t = toolTier(state, 'axe');
  if (t < 0) return n.kind === 'tree' ? 'A pine. Craft a Driftwood Hatchet to fell it.' : 'Blighted brush blocks the way. Needs an axe.';
  if (n.kind === 'brush' && t < 1) return `Blighted brush: needs the ${AXE_NAMES[1]} or better.`;
  return `E: ${n.kind === 'tree' ? 'Chop pine' : 'Clear blighted brush'} (${AXE_NAMES[t]})`;
}
function useClutter(n: WorldNode): void {
  const cx = n.tx + 0.5, cz = n.ty + 0.5, gy = tileHeight(n.tx, n.ty);
  aimAngle = playerFacing = Math.atan2(cz - state.playerY, cx - state.playerX);
  netSwingTimer = 0.25;
  const need = n.kind === 'boulder' ? 3 : 1;
  const hits = (nodeHits.get(n.id) ?? 0) + 1;
  nodeHits.set(n.id, hits);
  soundEngine.playSfx(n.kind === 'boulder' ? 'thud' : 'chop');
  world?.burst(n.kind === 'boulder' ? 'dust' : 'leaf', cx, gy + 0.3, cz, n.kind === 'boulder' ? 8 : 10, 0.9);
  if (hits < need) { showToast(`Heave... (${hits}/${need})`); return; }
  nodeHits.delete(n.id);
  const before = clearedCount(state);
  state.nodeDay[n.id] = state.day;
  const r = h2n(n.tx, n.ty);
  const got: Array<[string, number]> = n.kind === 'weed' ? [['blight_sap', 1]] : n.kind === 'branch' ? [['driftwood', r < 0.5 ? 1 : 2]] : [['brass_scrap', 1], ...(r < 0.4 ? [['driftwood', 1] as [string, number]] : [])];
  got.forEach(([id, q]) => ITEMS[id] && addItem(state, id, q));
  soundEngine.playSfx('pickup');
  world?.burst('leaf', cx, gy + 0.4, cz, 16, 1.3);
  const total = before + 1;
  showToast(`Cleared! ${got.filter(([id]) => ITEMS[id]).map(([id, q]) => `${q > 1 ? `${q}x ` : ''}${ITEMS[id].name}`).join(', ')}. (${total} patches cleared)`);
  for (const line of newMilestones(state)) showToast(line);
  saveState(state);
}
const h2n = (x: number, y: number): number => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
function useNode(n: WorldNode): void {
  if (CLUTTER_KINDS.has(n.kind)) { useClutter(n); return; }
  const cx = n.tx + 0.5, cz = n.ty + 0.5, gy = tileHeight(n.tx, n.ty);
  const family = n.kind === 'dig' ? 'shovel' : 'axe';
  const tier = toolTier(state, family);
  if (tier < 0) { showToast(nodePrompt(n)); return; }
  if (n.kind === 'dig' && tier < DIG_NEED_TIER[n.depth ?? 0]) { showToast(nodePrompt(n)); soundEngine.playSfx('scare'); return; }
  if (n.kind === 'brush' && tier < 1) { showToast(nodePrompt(n)); return; }
  if (state.activeTool !== family) selectTool(family);
  aimAngle = playerFacing = Math.atan2(cz - state.playerY, cx - state.playerX);
  netSwingTimer = 0.25;
  const loot = (items: Array<[string, number]>, verb: string): void => {
    items.forEach(([id, q]) => addItem(state, id, q));
    state.nodeDay[n.id] = state.day;
    nodeHits.delete(n.id);
    showToast(`${verb} ${items.map(([id, q]) => `${q > 1 ? `${q}x ` : ''}${ITEMS[id].name}`).join(', ')}.`);
    saveState(state);
  };
  if (n.kind === 'dig') {
    soundEngine.playSfx('dig');
    world?.burst('dirt', cx, gy + 0.15, cz, 14, 1);
    const got = rollDig((n.depth ?? 0), tier);
    const tally = new Map<string, number>(); got.forEach((g) => tally.set(g, (tally.get(g) ?? 0) + 1));
    soundEngine.playSfx('pickup');
    loot([...tally.entries()], 'Dug up');
    if ((n.depth ?? 0) === 2) { state.dread = Math.min(100, state.dread + 2); state.sanity = Math.max(0, state.sanity - 1.5); }
    return;
  }
  const need = AXE_SWINGS[tier];
  const hits = (nodeHits.get(n.id) ?? 0) + 1;
  nodeHits.set(n.id, hits);
  soundEngine.playSfx('chop');
  world?.burst(n.kind === 'tree' ? 'chip' : 'leaf', cx, gy + 0.7, cz, 7, 0.9);
  if (hits < need) { showToast(`${n.kind === 'tree' ? 'Chop' : 'Hack'}... (${hits}/${need})`); return; }
  soundEngine.playSfx('thud');
  world?.burst(n.kind === 'tree' ? 'chip' : 'leaf', cx, gy + 0.5, cz, 18, 1.4);
  if (n.kind === 'tree') {
    loot(rollChop(tier, Math.random, n.hard), n.hard ? 'Hardwood!' : 'Timber!');
    if (n.hard && !state.blueprints.includes('ladder')) {
      state.blueprints.push('ladder');
      showToast('Hardwood this strong could bear a ladder. Learned: Ladder Plans (4 Hardwood + 1 Whalebone at the Workbench).');
      soundEngine.playSfx('fanfare');
      saveState(state);
    }
  } else { loot(rollBrush(tier), 'Cleared the brush:'); state.dread = Math.min(100, state.dread + 1); }
}

function nearExhibit(): (typeof EXHIBITS)[number] | null {
  let best: (typeof EXHIBITS)[number] | null = null, bd = Infinity;
  for (const ex of EXHIBITS) {
    const d = Math.hypot(state.playerX - ex.stand.x, state.playerY - ex.stand.y);
    if (d < ex.radius && d < bd) { bd = d; best = ex; }
  }
  return best;
}

// ---------------------------------------------------------------- Pass 5: the Abyssal Grotto
function enterGrotto(): void {
  if (fishing.active) sim.cancel();
  state.location = 'grotto';
  state.playerX = GROTTO_SPAWN.x;
  state.playerY = GROTTO_SPAWN.y;
  state.grottoVisits += 1;
  grottoSecs = 0;
  soundEngine.playSfx('choir');
  showToast(state.grottoVisits === 1
    ? 'You descend. The seal-light fades behind you; the water above is only a lid. The Abyssal Grotto.'
    : 'The stairs take you down again. The deep pool is waiting.');
  saveState(state);
}
function leaveGrotto(): void {
  if (fishing.active) sim.cancel();
  state.location = 'peninsula';
  state.playerX = GROTTO_SURFACE.x;
  state.playerY = GROTTO_SURFACE.y;
  playerH = tileHeight(state.playerX, state.playerY);
  state.dread = Math.max(0, state.dread - 3);
  showToast('Fresh salt air. Whatever you carried up, it came up with you.');
  saveState(state);
}
let grottoSecs = 0;
let altarLine = 0;
/** The harvest node you are aiming at (else the nearest within reach). */
function pickGrottoNode(): GrottoNode | null {
  const ax = state.playerX + Math.cos(aimAngle) * 0.9, ay = state.playerY + Math.sin(aimAngle) * 0.9;
  let best: GrottoNode | null = null, bd = 1.7;
  for (const nd of GROTTO_NODES) {
    if (!nodeUpG(state, nd)) continue;
    const d = Math.min(Math.hypot(state.playerX - (nd.tx + 0.5), state.playerY - (nd.ty + 0.5)), Math.hypot(ax - (nd.tx + 0.5), ay - (nd.ty + 0.5)) + 0.4);
    if (d < bd) { bd = d; best = nd; }
  }
  return best;
}
function gatherGrottoNode(nd: GrottoNode): void {
  aimAngle = playerFacing = Math.atan2(nd.ty + 0.5 - state.playerY, nd.tx + 0.5 - state.playerX);
  netSwingTimer = 0.25;
  const got: Array<[string, number]> = [];
  for (const [id, lo, hi, chance] of NODE_YIELDS[nd.kind]) {
    if (Math.random() > chance) continue;
    got.push([id, lo + Math.floor(Math.random() * (hi - lo + 1))]);
  }
  got.forEach(([id, q]) => { addItem(state, id, q); noteCritter(id); });
  state.nodeDay[nd.id] = state.day;
  if (nd.kind === 'relic') { state.dread = Math.min(100, state.dread + 2); state.sanity = Math.max(0, state.sanity - 1.5); }
  if (nd.kind === 'clam') state.dread = Math.min(100, state.dread + 1);
  soundEngine.playSfx(nd.kind === 'relic' || nd.kind === 'clam' ? 'sigil' : 'pickup');
  world?.burst(nd.kind === 'kelp' ? 'leaf' : 'spark', nd.tx + 0.5, 0.4, nd.ty + 0.5, 12, 1);
  showToast(`${NODE_LABEL[nd.kind]}: ${got.map(([id, q]) => `${q > 1 ? `${q}x ` : ''}${ITEMS[id].name}`).join(', ')}.`);
  saveState(state);
}
const nearGrottoExit = (): boolean => Math.hypot(state.playerX - (GROTTO_EXIT.tx + 0.5), state.playerY - (GROTTO_EXIT.ty + 0.5)) < 1.7;
const nearAltar = (): boolean => Math.hypot(state.playerX - (GROTTO_ALTAR.tx + 0.5), state.playerY - (GROTTO_ALTAR.ty + 1.2)) < ALTAR_READ_R;

const GROTTO = LANDMARKS.find((l) => l.kind === 'grotto');
/** Area 2's Vaulting Pole Unlock Zone: a weathered rack with one pole in it. */
function nearPoleRack(): boolean {
  return state.location === 'peninsula' && Math.hypot(state.playerX - (LAYOUT.poleRack.tx + 0.5), state.playerY - (LAYOUT.poleRack.ty + 0.5)) < 1.8;
}
function takePole(): void {
  if ((state.inventory.vaulting_pole ?? 0) > 0) { showToast('The rack is empty now. Your pole hangs on your back.'); return; }
  addItem(state, 'vaulting_pole', 1);
  if (!state.blueprints.includes('vaulting_pole')) state.blueprints.push('vaulting_pole');
  soundEngine.playSfx('fanfare');
  showToast('Took the Vaulting Pole! Face a river 1-3 tiles wide and press E / ACT to vault onto a bank of the same height (look for the teal pennants).');
  saveState(state);
}
function nearGrotto(): boolean {
  return !!GROTTO && Math.hypot(state.playerX - (GROTTO.tx + 0.5), state.playerY - (GROTTO.ty + 0.5)) < 2.2;
}
/** Late-game hook: the sealed mouth of the Underwater Abyssal Grotto. */
function examineGrotto(): void {
  const t = ownedToolTiers();
  const ck = (ok: boolean, label: string): string => `${ok ? '[x]' : '[ ]'} ${label}`;
  if (projectDone(state, 'abyssal_seal')) { enterGrotto(); return; }
  const ready = t.net >= 2 && t.shovel >= 2 && t.axe >= 2;
  showToast(
    `The sealed grotto breathes with the tide. ${ck(t.net >= 2, NET_TIERS[2].name)}  ${ck(t.shovel >= 2, SHOVEL_NAMES[2])}  ${ck(t.axe >= 2, AXE_NAMES[2])}` +
    (ready ? ' The seal stirs. Fund "Unseal the Abyssal Grotto" at the Village Ledger (L).' : ' Master all three to wake the seal.'));
  soundEngine.playSfx(ready ? 'choir' : 'scare');
}
function gatherPrompt(): string {
  if (state.location === 'grotto') {
    if (nearGrottoExit()) return 'E: Climb the stairs to the surface';
    if (state.activeTool === 'rod') return 'E: Cast into the deep pool (aim at the water)';
    const nd = pickGrottoNode();
    if (nd) return `E: Gather ${NODE_LABEL[nd.kind]}`;
    if (nearAltar()) return 'E: Read the plates on the Sunken Colossus';
    return '';
  }
  if (state.location === 'reliquary') {
    const ex = nearExhibit();
    return ex ? `E: Read the plaques (${ex.name})` : '';
  }
  if (state.location !== 'peninsula' || trav) return '';
  if (nearMote(state) >= 0) return 'E: Gather the Soul-Mote';
  const plan = planTraverse(state, aimAngle);
  if (plan) return plan.missing ?? plan.label;
  const node = pickNode();
  if (node && nodeToolOk(node)) return nodePrompt(node);
  const ruin = nearRuin();
  if (ruin) return `E: Inspect the ruin (${ruin.name})`;
  if (nearPoleRack()) return (state.inventory.vaulting_pole ?? 0) > 0 ? 'The rack is empty: you already carry its Vaulting Pole.' : 'E: Take the Vaulting Pole from the rack';
  if (nearGrotto()) return projectDone(state, 'abyssal_seal') ? 'E: Descend into the Abyssal Grotto' : 'E: Examine the sealed grotto';
  return '';
}
function checkDiscovery(): void {
  if (state.location !== 'peninsula' || introActive || passportActive) return;
  const sec = sectorAt(state.playerX, state.playerY);
  if (!sec || state.discovered.includes(sec.id)) return;
  state.discovered.push(sec.id);
  showToast(`Discovered: ${sec.name}. ${sec.blurb}`);
  soundEngine.playSfx('fanfare');
  saveState(state);
}

/** The placed prop the player is aiming at, else the nearest within reach. */
function nearbyProp(): PlacedProp | null {
  const ax = Math.floor(state.playerX + Math.cos(aimAngle) * 1.1);
  const ay = Math.floor(state.playerY + Math.sin(aimAngle) * 1.1);
  const here = state.placedProps.filter((p) => p.location === state.location);
  const aimed = here.find((p) => p.tx === ax && p.ty === ay);
  if (aimed) return aimed;
  let best: PlacedProp | null = null, bd = 1.7;
  for (const p of here) {
    const d = Math.hypot(state.playerX - (p.tx + 0.5), state.playerY - (p.ty + 0.5));
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

/** E on a fruit tree: shake loose 1-3 fruit when it is ripe, else say how long it needs. */
function harvestTree(pr: PlacedProp): void {
  const sp = treeSpeciesOf(pr.itemId)!;
  if (!treeReady(pr, state.day)) {
    const n = treeDaysLeft(pr, state.day);
    showToast(treeYoung(pr, state.day) ? `The ${sp.name} sapling is still growing: ${n} more day${n === 1 ? '' : 's'}.` : `The ${sp.name} is bare. Fruit again in ${n} day${n === 1 ? '' : 's'}. (X to uproot)`);
    return;
  }
  const n = treeYield(pr, state.day);
  addItem(state, sp.fruit, n);
  pr.harvestDay = state.day;
  soundEngine.playSfx('pickup');
  showToast(`Picked ${n} ${sp.fruitName}${n > 1 ? 's' : ''} (${fmtT(ITEMS[sp.fruit].valueTeeth)}T each). Back in 3 days.`);
  saveState(state);
  tutorialNote((t) => tutorialNoteForage(t, n));
}

/** Pick a placed prop (default: the nearby one) back up into the satchel. */
function stashProp(target?: PlacedProp | null): void {
  if (placementItemId || activeModal || activeDialogueNpcId) return;
  const pr = target ?? nearbyProp();
  if (!pr) { showToast('Nothing within reach to stash.'); return; }
  if (seatedOn?.uid === pr.uid) standUp();
  const idx = state.placedProps.findIndex((p) => p.uid === pr.uid);
  if (idx < 0) return;
  state.placedProps.splice(idx, 1);
  addItem(state, pr.itemId, 1);
  soundEngine.playSfx('place');
  showToast(`Stashed ${ITEMS[pr.itemId].name} back in your satchel.`);
  saveState(state);
  tutorialNote((t) => tutorialNoteGear(t));
}

function sitOn(pr: PlacedProp): void {
  if (fishing.active) return;
  seatedOn = pr;
  state.playerX = pr.tx + 0.5;
  state.playerY = pr.ty + 0.5;
  const a = -pr.rotation * (Math.PI / 2);                 // prop front (+Z in the model) in tile space is (sin a, cos a)
  playerFacing = aimAngle = Math.atan2(Math.cos(a), Math.sin(a));
  soundEngine.playSfx('place');
  showToast('You sit. Sanity returns, Dread eases. Move to stand.');
}

function standUp(): void {
  const pr = seatedOn;
  seatedOn = null;
  if (!pr) return;
  const a = -pr.rotation * (Math.PI / 2);
  const front: Array<[number, number]> = [[Math.round(Math.sin(a)), Math.round(Math.cos(a))], [0, 1], [0, -1], [1, 0], [-1, 0]];
  for (const [dx, dy] of front) {
    if (isTileWalkable(state, state.location, pr.tx + dx, pr.ty + dy)) {
      state.playerX = pr.tx + dx + 0.5;
      state.playerY = pr.ty + dy + 0.5;
      return;
    }
  }
}

/** Per-frame effects of nearby placed props: lantern/brazier light eases Dread, totems and graves whisper. */
function updatePropEffects(dt: number): void {
  if (seatedOn) {
    state.sanity = Math.min(100, state.sanity + 1.4 * dt);
    state.dread = Math.max(0, state.dread - 0.5 * dt);
  }
  let whisperer: PlacedProp | null = null;
  for (const p of state.placedProps) {
    if (p.location !== state.location) continue;
    const pb = ITEMS[p.itemId]?.prop;
    if (!pb) continue;
    const d = Math.hypot(state.playerX - (p.tx + 0.5), state.playerY - (p.ty + 0.5));
    if (pb.light && d < pb.light.radius * 0.9) state.dread = Math.max(0, state.dread - 0.09 * pb.light.i * dt);
    if (pb.whisper && d < pb.whisper.range) whisperer = p;
  }
  if (whisperer) {
    whisperTimer -= dt;
    if (whisperTimer <= 0) {
      const w = ITEMS[whisperer.itemId].prop!.whisper!;
      whisperTimer = 14 + Math.random() * 12;
      showToast(w.lines[Math.floor(Math.random() * w.lines.length)]);
      state.dread = Math.min(100, state.dread + w.dread);
      if (state.dread > 25) soundEngine.playSfx('choir');
    }
  } else {
    whisperTimer = Math.max(whisperTimer, 6);
  }
}

// ---- Sanctum rooms (Pass 10) -------------------------------------------------
let curRoom: RoomId = 'hall';
let roomBannerTimer = 0;
const roomBannerEl = document.getElementById('room-banner')!;
const roomFadeEl = document.getElementById('room-fade')!;

/** Fade + banner whenever the player crosses into another room (or steps in from outside). */
function enterRoom(id: RoomId, silent = false): void {
  curRoom = id;
  if (silent) return;
  const r = ROOM_BY_ID[id];
  const first = !state.sanctum.visited.includes(id);
  if (first) { state.sanctum.visited.push(id); saveState(state); }
  roomBannerEl.innerHTML = `<b>${r.name}</b><span>${first ? r.blurb : ROOM_FLAVOUR(id)}</span>`;
  roomBannerEl.classList.add('visible');
  roomBannerTimer = first ? 3.6 : 2.2;
  roomFadeEl.classList.remove('go'); void roomFadeEl.offsetWidth; roomFadeEl.classList.add('go');
  soundEngine.playStep('wood');
}
function ROOM_FLAVOUR(id: RoomId): string {
  const d = state.dread;
  const calm: Record<RoomId, string> = { hall: 'Warm. The hearth ticks.', study: 'Paper rustles somewhere behind you.', kitchen: 'Something simmers that you did not put on.', bedchamber: 'The quilts look freshly turned back.', cellar: 'The cold has a direction.' };
  const edge: Record<RoomId, string> = { hall: 'The hearth burns without sound.', study: 'The ledgers are open to your page.', kitchen: 'The pot is stirring itself, gently.', bedchamber: 'The bed is warm. You are not in it.', cellar: 'The chalk lines are brighter than they were.' };
  return d >= 55 ? edge[id] : calm[id];
}

function tickRoom(dt: number): void {
  if (state.location !== 'sanctum') return;
  const r = roomNear(state.playerX, state.playerY, curRoom);
  if (r !== curRoom) enterRoom(r);
  if (roomBannerTimer > 0) { roomBannerTimer -= dt; if (roomBannerTimer <= 0) roomBannerEl.classList.remove('visible'); }
  // each room has a mood: the kitchen and bedchamber soothe, the cellar slowly draws Dread up to a ceiling
  const mo = ROOM_BY_ID[curRoom].mood;
  if (mo.dread < 0) state.dread = Math.max(8, state.dread + dt * mo.dread);
  else if (state.dread < (mo.dreadCap ?? 100)) state.dread = Math.min(100, state.dread + dt * mo.dread);
  state.sanity = Math.max(0, Math.min(100, state.sanity + dt * mo.sanity));
}

function spotNear(): RoomSpot | null {
  if (state.location !== 'sanctum') return null;
  for (const sp of ROOM_SPOTS) {
    if (!roomUnlocked(state.manorTier, sp.room)) continue;
    if (Math.hypot(state.playerX - (sp.tx + 0.5), state.playerY - (sp.ty + 0.5)) < 1.7) return sp;
  }
  return null;
}
function lockedDoorNear(): ReturnType<typeof doorAt> {
  if (state.location !== 'sanctum') return null;
  for (const d of DOORS) {
    if (!roomUnlocked(state.manorTier, d.from) || doorOpen(state.manorTier, d)) continue;
    if (Math.hypot(state.playerX - (d.tx + 0.5), state.playerY - (d.ty + 0.5)) < 1.6) return d;
  }
  return null;
}
function useRoomSpot(sp: RoomSpot): void {
  const done = state.sanctum.daily[sp.room] === state.day;
  const pick = <T,>(a: T[]): T => a[(state.day + state.sanctum.visited.length) % a.length];
  soundEngine.unlock();
  if (sp.id === 'bed') { restInSanctum(); return; }
  if (sp.id === 'chest') { setShop('storage'); openModal('shop'); tutorialNote((t) => tutorialNoteGear(t)); return; }
  if (sp.id === 'lectern') {
    if (done) { showToast('The page you read today has already closed itself.'); return; }
    state.sanctum.daily.study = state.day;
    state.sanity = Math.min(100, state.sanity + 4);
    state.devotion += 1;
    if (state.dread > 50) state.dread = Math.min(100, state.dread + 2);
    showToast(`Archive: ${pick(ARCHIVE_LINES)} (+1 Devotion)`);
    soundEngine.playSfx('place');
  } else if (sp.id === 'larder') {
    if (done) { showToast('The pot is empty. It looks pleased with itself.'); return; }
    state.sanctum.daily.kitchen = state.day;
    state.sanity = Math.min(100, state.sanity + 12);
    state.dread = Math.max(8, state.dread - 6);
    showToast('Brine broth: salty, warm, and faintly sung to. (+12 Sanity, -6 Dread)');
    soundEngine.playSfx('pickup');
  } else if (sp.id === 'circle') {
    if (done) { showToast('The circle is quiet. It has what it wanted today.'); return; }
    state.sanctum.daily.cellar = state.day;
    state.devotion += 3;
    state.dread = Math.min(100, state.dread + 4);
    showToast(`${pick(CELLAR_LINES)} (+3 Devotion, +4 Dread)`);
    soundEngine.playSfx('choir');
  }
  saveState(state);
}

function restInSanctum(): void {
  // The calendar follows the real clock now, so resting no longer skips time: it restores you, and the cultists'
  // chores pay out once per (real) day.
  state.sanity = Math.min(100, state.sanity + 32);
  state.dread = Math.max(10, state.dread - 15);
  let goods = false;
  if (state.clock.restDay !== state.day) {
    state.clock.restDay = state.day;
    for (const id of Object.keys(state.npcs)) {
      const npc = state.npcs[id];
      npc.fulfilledToday = false;
      if (npc.chore !== 'none') { assignChoreEffect(state, npc.chore); goods = true; }
    }
    pickups = spawnPickups(state);
  }
  soundEngine.playSfx('sigil');
  saveState(state);
  showToast(goods ? 'You rest a while. Sanity restored & the cultists\' chores yielded goods.' : 'You rest a while. Sanity restored. (The cultists\' chores pay out once a day.)');
}

// ---- seasons ---------------------------------------------------------------
function checkSeasonTurn(): void {
  const cur = getSeason(state);
  if (lastSeason !== null && cur !== lastSeason) {
    showToast(`The season turns: ${SEASON_INFO[cur].name}. ${SEASON_INFO[cur].blurb}`);
    pickups = spawnPickups(state);
  }
  lastSeason = cur;
}

/** Dev / debug: jump to the next season (key T, or the Season button with ?debug=1). */
function advanceSeason(): void {
  if (!started) return;
  setSeason(state, SEASON_ORDER[(SEASON_ORDER.indexOf(getSeason(state)) + 1) % 4]);
  checkSeasonTurn();
  saveState(state);
}

// ---- fishing ---------------------------------------------------------------
const ROD_ROMAN = ['I', 'II', 'III'];
function refreshRodButton(): void {
  const b = document.getElementById('tool-rod');
  if (b) b.textContent = `3 Rod ${ROD_ROMAN[state.rodTier]}`;
}

function equipRod(tier: 0 | 1 | 2): void {
  state.rodTier = tier;
  refreshRodButton();
  showToast(`Equipped the ${ROD_NAMES[tier]}.`);
  saveState(state);
}

/** Pass 7: netted / dug-up critters and sea creatures count in the Field Guide records (Tillinghast commissions need them). */
function noteCritter(id: string): void {
  if (ITEMS[id]?.category !== 'bug') return;
  const rec = (state.records[id] ??= { count: 0, best: 0 });
  rec.count += 1;
}
/** Record the catch, hand over the fish and decorate the result the 3D fanfare / card will show. */
function applyCatch(result: CatchResult): void {
  const id = result.fishId;
  const item = ITEMS[id];
  const rec = (state.records[id] ??= { count: 0, best: 0 });
  result.isNew = rec.count === 0;
  result.isRecord = rec.count > 0 && result.cm > rec.best;
  rec.count += 1;
  rec.best = Math.max(rec.best, result.cm);
  addItem(state, id, 1);
  const extras = rollFishDrops(id);
  for (const x of extras) addItem(state, x, 1);
  if (extras.length) result.quip += `  (+ ${extras.map((x) => ITEMS[x].name).join(', ')})`;
  if (item?.rarity === 'eldritch') {
    state.dread = Math.min(100, state.dread + 6);
    state.sanity = Math.max(0, state.sanity - 2);
  }
  soundEngine.playSfx('fanfare');
  if (FISH_BY_ID[id]?.horror) soundEngine.playSfx('choir');
  tutorialNote((t) => tutorialNoteCatch(t));
  saveState(state);
}

function handleSimEvents(events: SimEvent[]): void {
  for (const e of events) {
    switch (e.kind) {
      case 'cast': soundEngine.playSfx('net'); break;
      case 'land': soundEngine.playSfx('splash'); break;
      case 'nibble': soundEngine.playSfx('plop'); break;
      case 'bite':
        soundEngine.playSfx('bigsplash');
        soundEngine.playSfx('bite');
        navigator.vibrate?.([40, 30, 60]);     // controller / phone micro-shake
        break;
      case 'scare':
        if (timeSec - lastScareSfx > 0.45) { lastScareSfx = timeSec; soundEngine.playSfx('scare'); }
        break;
      case 'tooSoon': showToast('Too soon! The fish bolted (and so did its neighbours).'); break;
      case 'miss': showToast('Too slow... it slipped off the hook.'); break;
      case 'nothing': showToast('Nothing seems interested here. Try another spot.'); break;
      case 'catch': if (e.result) applyCatch(e.result); break;
      default: break;
    }
  }
}

function npcSpot(def: NpcDef): { x: number; z: number } {
  const v = VISITOR_BY_ID[def.id];
  if (v) return visitorSpotFor(v, state);
  if (def.id === 'mordecai' && reliquaryStage(state) < 2) return TENT_SPOT;
  const rt = state.npcs[def.id];
  const ht = homeTile(state, def.id);
  const hx = ht ? ht.tx : rt ? rt.tx : def.tx, hz = ht ? ht.ty : rt ? rt.ty : def.ty;
  // Visual Pass 2: out and about (same pure schedule the renderer walks them to)
  const out = npcHome(state, def) === 'peninsula' ? villagerOuting(state, def.id, hx, hz) : null;
  if (out) return { x: out.x, z: out.z };
  const sp = spotOf(def.id, hx, hz, state.minuteOfDay);
  return { x: sp.x, z: sp.z };
}
/** Villagers plus whichever visitors are in town right now. */
function liveNpcs(): NpcDef[] { return [...villagersActive(state), ...visitorsPresent(state, state.minuteOfDay)]; }

function findNpc(id: string): NpcDef | undefined { return villagersActive(state).find((n) => n.id === id) ?? VISITOR_BY_ID[id]; }

/** Pass 6: the bridge the roster UI (src/ui/rosterUi.ts) uses to reach the game. */
const LESSON_IDS = LESSONS.map((l) => l.id);
const rosterUi: Ui = {
  st: () => state,
  toast: (m) => showToast(m),
  say: (id, t) => openDialogue(id, t),
  rerender: () => { if (activeModal === 'shop') { const k = modalContent.scrollTop; renderShop(modalContent, modalTitle, rosterUi); modalContent.scrollTop = k; } },
  openShop: (id) => { closeDialogue(); setShop(id); openModal('shop'); },
  openLedger: () => { closeDialogue(); openModal('ledger'); },
  openMuseum: () => { closeDialogue(); museumTab = 'donate'; openModal('museum'); },
  flash: (v) => { flashIntensity = v; },
};

function openDialogue(npcId: string, override?: string): void {
  const def = findNpc(npcId);
  if (!def) return;
  const rt = state.npcs[npcId];
  activeDialogueNpcId = npcId;
  const prof = PROFILES[npcId];

  let speech = override ?? '';
  if (override) speech = override;
  else if (!prof) {
    const vd = VISITOR_BY_ID[npcId];
    const greet = visitorGreeting(npcId, state);
    const base = greet ?? (npcId === 'marrow'
      ? (progressOf(state, 'marrow').step < MARROW_STEPS.length ? `${MARROW_STEPS[progressOf(state, 'marrow').step].title}: ${MARROW_STEPS[progressOf(state, 'marrow').step].ask}` : def.wantText)
      : def.wantText);
    const react = vd ? visitorReaction(npcId, currentWeather().kind, currentTide().level) : null;
    speech = base + (react ? ` ${react.line}` : '');
    if (currentFestival().active) speech += ` ${festivalGreeting(npcId, vd?.archetype)}`;
  } else {
    let t = greetingFor(state, npcId);
    if (npcId === 'mordecai') t = `The Reliquary holds ${state.donations.length}. ${t}${forgeryCount(state) ? ' (Show me any Pickman piece.)' : ''}`;
    if (npcId === 'malakor') t = firstTideObediahGreeting(state) ?? malakorGreeting(state);
    if (npcId === 'vespera' && celestialNight(state.day, state.minuteOfDay) >= 0) t += ' The stars are aligned tonight.';
    if (npcId === 'gideon' && performanceOn(state.minuteOfDay)) t = `Tonight's set is "${trackOn(state.day).name}"! ${t}`;
    {
      // weather / tide small talk: stable for a villager and weather block; Obediah skips it to keep his speech sharp
      if (npcId !== 'malakor') {
      const wxi = currentWeather();
      const pick = (npcId.length * 7 + state.day * 3 + Math.floor(state.minuteOfDay / 360)) % 3;
      if (pick === 0) t += ` "${weatherRemark(prof.archetype, wxi.kind)}"`;
      else if (pick === 1 && state.location === 'peninsula') t += ` ${tideRemark(currentTide().level)}`;
      const er = errandFor(state, npcId, (id) => ITEMS[id].name);
    if (!rt.fulfilledToday) t += ` ${def.wantText}`;
    if (er && state.errandDone[npcId] !== state.day) t += ` Request: ${er.text}`;
      }
    }
    if (currentFestival().active) t += ` ${festivalGreeting(npcId, prof.archetype)}`;
    speech = t;
  }

  setDialogueSpeech(speech);
  if (npcId === 'malakor') {
    malakorMenu = 'root';
    tutorialNote((t) => tutorialNoteMeetObediah(t));
  }
  const meta = prof ? ` · ${ARCHETYPE_LABEL[prof.archetype].split(' / ')[0]} · ${MOOD_LABEL[moodOf(state, npcId)]}` : ` · ${(def as typeof VISITORS[number]).role}`;
  document.getElementById('dlg-speaker')!.innerHTML = `${def.name} — ${def.title}<span class="dlg-meta">${meta}</span>`;
  showPanel(dialogueBoxEl);
  renderDialogueChoices(def.id);
}

// ---------------------------------------------------------------- Pass 4: gifts, errands, friendship milestones
function checkMilestones(npcId: string): void {
  const aff = state.npcs[npcId]?.affinity ?? 0;
  for (const m of MILESTONES) {
    if (m.npcId !== npcId || aff < m.affinity || state.milestones.includes(m.id)) continue;
    state.milestones.push(m.id);
    for (const [id, q] of m.items ?? []) addItem(state, id, q);
    if (m.blueprint && !state.blueprints.includes(m.blueprint)) state.blueprints.push(m.blueprint);
    const what = [...(m.items ?? []).map(([id, q]) => `${q}x ${ITEMS[id].name}`), m.blueprint ? 'a blueprint' : ''].filter(Boolean).join(' + ');
    showToast(`Friendship deepens! ${m.text} (+${what})`);
    soundEngine.playSfx('fanfare');
  }
}

function giveGift(npcId: string, itemId: string): void {
  if (state.giftDay[npcId] === state.day) { showToast('They already got a gift from you today.'); return; }
  if (!removeItem(state, itemId, 1)) return;
  const lvl = giftLevel(npcId, itemId, ITEMS[itemId].category);
  const rt = state.npcs[npcId];
  let gain = GIFT_AFFINITY[lvl];
  if (moodOf(state, npcId) === 'fervent' && gain > 0) gain += 1;
  rt.affinity = Math.max(0, rt.affinity + gain);
  state.giftDay[npcId] = state.day;
  if (lvl === 'loved') state.devotion += 3; else if (lvl === 'liked') state.devotion += 1;
  soundEngine.playSfx(lvl === 'disliked' ? 'scare' : lvl === 'loved' ? 'fanfare' : 'pickup');
  checkMilestones(npcId);
  saveState(state);
  closeModal();
  openDialogue(npcId, `${PROFILES[npcId].react[lvl]} (${lvl === 'disliked' ? 'Affinity -1' : `Affinity +${gain}`})`);
}

function deliverErrand(npcId: string): boolean {
  const e = errandFor(state, npcId, (id) => ITEMS[id].name);
  if (!e || state.errandDone[npcId] === state.day) return false;
  if ((state.inventory[e.itemId] ?? 0) < e.qty) { showToast(`You need ${e.qty} ${ITEMS[e.itemId].name}.`); return false; }
  removeItem(state, e.itemId, e.qty);
  state.teeth += e.teeth; state.pearls += e.pearls; state.devotion += e.devotion;
  for (const [id, q] of e.extra) addItem(state, id, q);
  state.npcs[npcId].affinity += 2;
  state.errandDone[npcId] = state.day;
  soundEngine.playSfx('craft');
  showToast(`Request done: +${fmtT(e.teeth)} Teeth${e.pearls ? `, +${e.pearls} Pearl` : ''}, +${e.devotion} Devotion, +2 affinity${e.extra.length ? `, +${e.extra.map(([id, q]) => `${q} ${ITEMS[id].name}`).join(', ')}` : ''}.`);
  checkMilestones(npcId);
  saveState(state);
  return true;
}

function renderGiftPicker(): void {
  const def = findNpc(giftTarget);
  modalTitle.textContent = `Give ${def?.name ?? 'someone'} a gift`;
  const done = state.giftDay[giftTarget] === state.day;
  const note = document.createElement('p');
  note.textContent = done ? 'They have already had a gift today.' : 'Pick one item. Every villager has loves, likes and things they would rather not see again.';
  modalContent.appendChild(note);
  const grid = document.createElement('div');
  grid.className = 'grid-cards';
  for (const [id, qty] of Object.entries(state.inventory)) {
    const d = ITEMS[id];
    if (!d || qty <= 0 || d.category === 'tool' || d.placeable) continue;
    const card = document.createElement('div');
    card.className = 'card-tile';
    card.innerHTML = `<div><strong>${d.name}</strong> ×${qty}</div>`;
    const b = document.createElement('button');
    b.className = 'eldritch-btn primary';
    b.textContent = 'Give';
    b.disabled = done;
    b.addEventListener('click', () => giveGift(giftTarget, id));
    card.appendChild(b);
    grid.appendChild(card);
  }
  if (!grid.children.length) note.textContent = 'Your satchel has nothing giftable.';
  modalContent.appendChild(grid);
}

// ---------------------------------------------------------------- Pass 4: the Village Ledger (requests, visitors, community projects)
function contributeProject(id: string): void {
  const pj = PROJECT_BY_ID[id];
  const step = state.projects[id] ?? 0;
  const st = pj.steps[step];
  if (!st || pj.locked(state)) return;
  if (st.need.some(([it, q]) => (state.inventory[it] ?? 0) < q) || state.teeth < (st.teeth ?? 0)) { showToast('You are missing materials for this step.'); return; }
  for (const [it, q] of st.need) removeItem(state, it, q);
  state.teeth -= st.teeth ?? 0;
  state.projects[id] = step + 1;
  soundEngine.playSfx('craft');
  if (step + 1 >= pj.steps.length) {
    const dev = id === 'causeway_lamps' ? 15 : id === 'tidewatch_obelisk' ? 30 : 50;
    state.devotion += dev;
    if (id === 'tidewatch_obelisk' && !state.blueprints.includes('grave_shovel')) state.blueprints.push('grave_shovel');
    flashIntensity = 0.7;
    soundEngine.playSfx('fanfare');
    showToast(`${pj.name} complete! ${pj.reward}`);
  } else showToast(`${pj.name}: "${st.label}" done (${step + 1}/${pj.steps.length}).`);
  saveState(state);
  renderLedger();
}

function renderLedger(): void {
  modalTitle.textContent = 'Village Ledger';
  const keep = modalContent.scrollTop;
  modalContent.innerHTML = '';
  const h = (t: string): void => { const e = document.createElement('h3'); e.className = 'ledger-h'; e.textContent = t; modalContent.appendChild(e); };
  const card = (html: string, cls = ''): HTMLDivElement => { const c = document.createElement('div'); c.className = `card-tile craft-card ${cls}`; c.innerHTML = html; modalContent.appendChild(c); return c; };
  const btn = (parent: HTMLElement, label: string, fn: () => void, primary = true, disabled = false): void => {
    const b = document.createElement('button'); b.className = `eldritch-btn${primary ? ' primary' : ''}`; b.textContent = label; b.disabled = disabled; b.addEventListener('click', fn); parent.appendChild(b);
  };
  const itemTags = (need: Array<[string, number]>): string => need.map(([id, q]) => { const have = state.inventory[id] ?? 0; return `<span class="ing${have >= q ? " ok" : " short"}">${ITEMS[id].name} ${Math.min(have, q)}/${q}</span>`; }).join(' ');

  h('Tide & Weather');
  {
    const ti = currentTide(), wxi = currentWeather();
    const next = tideTable(state.day, state.minuteOfDay, 4).map((e) => `${tideName(e.level)} in ${fmtDuration(e.inMin)}`).join(' · ');
    const outlook = weatherOutlook(state.day, state.minuteOfDay, (d) => getSeason({ day: d, seasonShift: state.seasonShift }), state.dread, 4).map((o) => `${weatherName(o.kind, state.dread)} in ${fmtDuration(o.inMin)}`).join(' · ');
    const te = tideEffect(ti.level);
    card(`<div><strong>${dateLabel(gameNowMs())}</strong> <span class="dim">Island time is your real clock. Day ${state.day}.</span><div><b>${tideName(ti.level)} tide</b> <span class="dim">${Math.round(ti.height * 100)}% · ${ti.incoming ? 'flooding' : 'ebbing'} · ${tideName(ti.next)} in ${fmtDuration(ti.minsToChange)}</span><div class="dim">${ti.hint} ${te.tidepools ? 'Tidepools exposed.' : 'Tidepools covered.'}</div></div><div class="dim">Tide table: ${next}</div><div>Weather: <b>${weatherName(wxi.kind, state.dread)}</b> <span class="dim">${wxi.kind !== wxi.prev && wxi.transition < 1 ? `— easing in from ${weatherName(wxi.prev, state.dread)}` : '—'} · ${fishingMood(wxi.kind, ti.level)}</span></div><div class="dim">Outlook: ${outlook}</div></div>`);
  }

  // Pass B: Drowned Lantern Festival status and the next evening window.
  h(DROWNED_LANTERN_FESTIVAL);
  {
    const fest = currentFestival();
    const nx = nextFestival(state.day, state.minuteOfDay, gameNowMs());
    const why = fest.reason === 'tide' ? 'The evening high tide has lit the lanterns.' : fest.reason === 'season' ? 'It is the last night of the season.' : fest.reason === 'calendar' ? 'The calendar turns tonight.' : 'The lanterns are lit.';
    const status = fest.active ? `<b class="ok">Underway now.</b> ${why}` : `Next lanterns ${festivalNextLabel(nx)}.`;
    card(`<div><strong>${DROWNED_LANTERN_FESTIVAL}</strong><div class="dim">Evening high tides (17:30-23:30) string lanterns across the plaza, the docks and the sanctuary approaches. The last night of each season and the first day of each month always host one. Drifting tide-lanterns bring one Drowned Lantern Keepsake per festival night, and its recipe is craftable while the lanterns burn.</div><div>${status}</div></div>`, fest.active ? 'ready' : '');
  }

  h(`Today's Requests (Day ${state.day})`);
  for (const def of villagersActive(state)) {
    const prof = PROFILES[def.id];
    const e = errandFor(state, def.id, (id) => ITEMS[id].name);
    if (!prof || !e) continue;
    const done = state.errandDone[def.id] === state.day;
    const mood = moodOf(state, def.id);
    const aff = state.npcs[def.id]?.affinity ?? 1;
    const c = card(`<div><strong>${def.name}</strong> <span class="dim">${ARCHETYPE_LABEL[prof.archetype]} · ${MOOD_LABEL[mood]} · Affinity ${aff}</span><div class="dim">${done ? 'Request fulfilled today. Thank you.' : e.text}</div>${done ? '' : `<div>${itemTags([[e.itemId, e.qty]])} <span class="dim">+${e.teeth}T${e.pearls ? ` +${e.pearls}P` : ''}</span></div>`}</div>`, done ? 'ready' : '');
    if (!done) btn(c, 'Deliver', () => { if (deliverErrand(def.id)) renderLedger(); }, true, (state.inventory[e.itemId] ?? 0) < e.qty);
  }

  h('Visitors');
  for (const v of VISITORS) {
    if (!visitorUnlocked(state, v.id)) { card(`<div><strong>???</strong> <span class="dim">Not yet in the Hollow</span><div class="dim">${GATE_HINT[v.id] ?? ''}</div></div>`); continue; }
    const here = isVisitorHere(state, v.id, state.minuteOfDay);
    const du = daysUntil(state, v.id);
    const finished = v.id === 'marrow' && progressOf(state, 'marrow').step >= MARROW_STEPS.length;
    const status = finished ? 'His keepsakes are home. He has sailed on.' : here ? '<b class="ok">Here now.</b>' : du === 0 ? 'Later today.' : du === 99 ? 'Not expected.' : `Next visit in ${du} day${du === 1 ? '' : 's'}.`;
    card(`<div><strong>${v.name}</strong> <span class="dim">${v.role}</span><div class="dim">${v.arrivalHint}</div><div>${status}</div></div>`, here ? 'ready' : '');
  }

  h('Community Projects');
  for (const pj of PROJECTS) {
    const step = state.projects[pj.id] ?? 0;
    const done = projectDone(state, pj.id);
    const lock = pj.locked(state);
    const dots = pj.steps.map((_, i) => (i < step ? '●' : '○')).join(' ');
    const st = pj.steps[step];
    let body = `<div><strong>${pj.name}</strong> <span class="dim">${dots}</span><div class="dim">${pj.blurb}</div><div class="dim">Reward: ${pj.reward}</div>`;
    if (done) body += '<div><b class="ok">Complete.</b></div>';
    else if (lock) body += `<div class="miss">${lock}</div>`;
    else if (st) body += `<div><b>Step ${step + 1}: ${st.label}</b></div><div>${itemTags(st.need)}${st.teeth ? ` <span class="ing${state.teeth >= st.teeth ? " ok" : " short"}">${fmtT(st.teeth)} Teeth</span>` : ''}</div>`;
    body += '</div>';
    const c = card(body, done ? 'ready' : lock ? 'locked' : '');
    if (!done && !lock && st) btn(c, 'Contribute', () => contributeProject(pj.id), true, st.need.some(([it, q]) => (state.inventory[it] ?? 0) < q) || state.teeth < (st.teeth ?? 0));
  }
  h('First-Tide');
  {
    const v = tutorialView(state);
    const t = state.tutorial;
    const status = v ? `Step ${v.step + 1}/${FIRST_TIDE_STEPS} · ${v.title}` : t.step >= FIRST_TIDE_STEPS ? 'Complete' : 'Skipped';
    const copy = v ? v.goal : t.step >= FIRST_TIDE_STEPS ? 'You met Obediah, settled in, sold your first haul and landed a first specimen.' : 'Guide hidden. Restart the first beats any time.';
    const fc = card(`<div><strong>First-Tide</strong> <span class="dim">— ${status}</span><div class="dim">${copy}</div></div>`);
    if (v) btn(fc, 'Skip First-Tide', () => { dismissTutorial(state.tutorial); saveState(state); renderLedger(); updateTutorialHud(); }, false);
    else btn(fc, 'Restart First-Tide', () => { restartTutorial(state.tutorial); saveState(state); renderLedger(); updateTutorialHud(); }, false);
  }
  h('Groundskeeper\'s Journal');
  {
    const jc = card(`<div><strong>Arrival at Drowned Hollow</strong><span class="dim"> — a lantern, a ledger, a lease.</span></div>`);
    btn(jc, 'Replay Intro', () => { closeModal(); showArrivalIntro(0, true); }, false);
  }
  renderLedgerRoster(modalContent, state);
  modalContent.scrollTop = keep;
}

/** Visitor dialogue: trader stock, the castaway's three keepsakes, the Lamplighter's ward. */
function visitorChoices(npcId: string, mkBtn: (label: string, fn: () => void, primary?: boolean) => void): void {
  const prog = progressOf(state, npcId);
  const store = (): void => { state.visitors[npcId] = prog; saveState(state); };
  rosterChoices(npcId, mkBtn, rosterUi);
  if (npcId === 'quillon') {
    for (const c of curioStock(state.day)) {
      mkBtn(`Buy ${ITEMS[c.id].name} (${fmtT(c.price)} Teeth)`, () => {
        if (state.teeth < c.price) { showToast(`Need ${fmtT(c.price)} Teeth.`); return; }
        state.teeth -= c.price; addItem(state, c.id, 1); soundEngine.playSfx('pickup'); store(); openDialogue(npcId, `A fine eye! ${ITEMS[c.id].name} is yours. No refunds, only regrets.`);
      }, true);
    }
    for (const id of CURIO_BUYS) {
      if ((state.inventory[id] ?? 0) <= 0) continue;
      const pay = ITEMS[id].valueTeeth * 2;
      mkBtn(`Sell ${ITEMS[id].name} (+${fmtT(pay)} Teeth)`, () => {
        if (!removeItem(state, id, 1)) return;
        state.teeth += pay; soundEngine.playSfx('pickup'); store(); openDialogue(npcId, 'Delicious provenance! I shall tell people it belonged to a duke.');
      });
    }
  } else if (npcId === 'marrow') {
    const st = MARROW_STEPS[prog.step];
    if (st) {
      const need = st.need.map(([id, q]) => `${q} ${ITEMS[id].name} (${Math.min(state.inventory[id] ?? 0, q)}/${q})`).join(', ');
      mkBtn(`Hand over: ${need}`, () => {
        if (st.need.some(([id, q]) => (state.inventory[id] ?? 0) < q)) { showToast(`Still needed: ${need}`); return; }
        for (const [id, q] of st.need) removeItem(state, id, q);
        state.teeth += st.teeth; state.pearls += st.pearls; state.devotion += st.devotion;
        for (const [id, q] of st.items ?? []) addItem(state, id, q);
        if (st.blueprint && !state.blueprints.includes(st.blueprint)) state.blueprints.push(st.blueprint);
        prog.step += 1; store();
        soundEngine.playSfx('fanfare');
        const last = prog.step >= MARROW_STEPS.length;
        showToast(`${st.title} returned: +${fmtT(st.teeth)} Teeth${st.pearls ? `, +${st.pearls} Pearls` : ''}${st.blueprint ? ', Vaulting Pole plans' : ''}.`);
        openDialogue(npcId, `${st.thanks}${last ? ' ...I think I can leave now. The water is quiet.' : ` Next: ${MARROW_STEPS[prog.step].title}.`}`);
      }, true);
    }
  } else if (npcId === 'lamplighter') {
    const night = state.minuteOfDay < 300 ? state.day - 1 : state.day;
    mkBtn(prog.lastService === night ? 'Wards already set tonight' : 'Sit by the lantern (ward)', () => {
      if (prog.lastService === night) { showToast('The ward holds until the next night.'); return; }
      prog.lastService = night; store();
      state.dread = Math.max(0, state.dread + LAMPLIGHTER_WARD.dread);
      state.sanity = Math.min(100, state.sanity + LAMPLIGHTER_WARD.sanity);
      state.devotion += LAMPLIGHTER_WARD.devotion;
      soundEngine.playSfx('choir'); flashIntensity = 0.35;
      openDialogue(npcId, 'There. Nothing looks at you from the dark that I have not already named. Breathe.');
    }, prog.lastService !== night);
    mkBtn('Trade 1 Pearl for a Brine Tonic', () => {
      if (state.pearls < 1) { showToast('Need 1 Pearl.'); return; }
      state.pearls -= 1; addItem(state, 'brine_tonic', 1); soundEngine.playSfx('craft'); store(); openDialogue(npcId, 'Salt for the nerves. Drink it slowly.');
    });
    mkBtn('Ask about the sealed grotto', () => {
      const unsealed = projectDone(state, 'abyssal_seal');
      openDialogue(npcId, unsealed ? 'The mouth is open now. It will not stay patient. Bring more light than you think you need.' : 'It is a door, not a wound. Three offerings: sight, an egg, a name. The Ledger knows the order. Ask it when your tools are sharp.');
    });
  }
}

/** Which twin is speaking at this character? Lines read "Wilbur: ... Whate: ..." / "Asenath: ... Waite: ...". */
function twinVoice(text: string, idx: number): number {
  const head = text.slice(0, idx);
  const m = [...head.matchAll(/(Wilbur|Whate|Asenath|Waite):/g)];
  const last = m[m.length - 1];
  return last ? (last[1] === 'Whate' || last[1] === 'Waite' ? 1 : 0) : 0;
}

function renderDialogueText(): void {
  dlgTextEl.textContent = dlgFullText.slice(0, dlgShownChars);
  const more = dlgPage < dlgPages.length - 1;
  dlgMoreBtn.style.display = more ? 'inline-grid' : 'none';
  if (!more) dlgTextEl.scrollTop = 0;
}
/** Load a fresh speech: paginate it and start the typewriter on page one. */
function setDialogueSpeech(text: string): void {
  dlgPages = paginateSpeech(text);
  dlgPage = 0;
  dlgFullText = dlgPages[0] ?? '';
  dlgShownChars = 0;
  dlgCharTimer = 0;
  dlgTextEl.scrollTop = 0;
  renderDialogueText();
}
/** E / Space / tap on the plaque: finish the typewriter, then turn to the next speech page. */
function advanceDialogue(): void {
  if (!activeDialogueNpcId) return;
  if (dlgShownChars < dlgFullText.length) {
    dlgShownChars = dlgFullText.length;
    renderDialogueText();
    return;
  }
  if (dlgPage < dlgPages.length - 1) {
    dlgPage += 1;
    dlgFullText = dlgPages[dlgPage] ?? '';
    dlgShownChars = 0;
    dlgCharTimer = 0;
    dlgTextEl.scrollTop = 0;
    renderDialogueText();
  }
}
dlgMoreBtn.addEventListener('click', (e) => { e.stopPropagation(); advanceDialogue(); });
dialogueBoxEl.addEventListener('click', (e) => {
  if (!activeDialogueNpcId) return;
  const target = e.target as HTMLElement | null;
  if (target?.closest('button')) return;
  advanceDialogue();
});

function renderDialogueChoices(npcId: string): void {
  const def = findNpc(npcId)!;
  const rt = state.npcs[npcId];
  const container = document.getElementById('dlg-choices')!;
  container.innerHTML = '';

  const mkBtn = (label: string, onClick: () => void, primary = false, disabled = false) => {
    const b = document.createElement('button');
    b.className = `eldritch-btn${primary ? ' primary' : ''}`;
    b.textContent = label;
    b.disabled = disabled;
    b.addEventListener('click', onClick);
    container.appendChild(b);
    return b;
  };

  if (!rt) { visitorChoices(npcId, mkBtn); mkBtn('Leave', closeDialogue); return; }

  // Pass 22: Obediah Marsh's tiered ACNH-style menu (root + submenus with ← Back).
  if (npcId === 'malakor') { renderMalakorChoices(mkBtn); return; }

  {
    const er = errandFor(state, npcId, (id) => ITEMS[id].name);
    if (er && state.errandDone[npcId] !== state.day) {
      const have = Math.min(state.inventory[er.itemId] ?? 0, er.qty);
      mkBtn(`Request: ${er.qty} ${ITEMS[er.itemId].name} (${have}/${er.qty})`, () => { if (deliverErrand(npcId)) openDialogue(npcId, 'Exactly right. You are good at this.'); }, have >= er.qty);
    }
    mkBtn(state.giftDay[npcId] === state.day ? 'Gift (given today)' : 'Give a Gift...', () => { giftTarget = npcId; closeDialogue(); openModal('gift'); });
  }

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
      checkMilestones(npcId);
      state.teeth += def.rewardTeeth;
      state.pearls += def.rewardPearls;
      state.devotion += def.rewardDevotion;
      soundEngine.playSfx('pickup');
      showToast(`+${fmtT(def.rewardTeeth)} Teeth, +${def.rewardPearls} Pearls, +${def.rewardDevotion} Devotion`);
      saveState(state);
      openDialogue(npcId);
    }, have > 0);
  }

  if (npcId === 'mordecai') {
    mkBtn('Donate Specimens', () => {
      closeDialogue();
      museumTab = 'donate';
      openModal('museum');
    }, true);
  }

  if (npcId !== 'mordecai') {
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

  if (npcId === 'mordecai' || npcId === 'vespera' || npcId === 'gideon') rosterChoices(npcId, mkBtn, rosterUi);
  for (const bp of BLUEPRINTS.filter((b) => b.npc === npcId && !state.blueprints.includes(b.id))) {
    const cost = [bp.teeth ? `${fmtT(bp.teeth)} Teeth` : '', ...(bp.items ?? []).map(([id, q]) => `${q} ${ITEMS[id].name}`)].filter(Boolean).join(' + ');
    mkBtn(`Buy ${bp.name} (${cost})`, () => {
      if ((bp.manorReq ?? 0) > state.manorTier) { showToast(`Needs the ${MANOR_NAMES[bp.manorReq!]} first.`); return; }
      if (bp.teeth && state.teeth < bp.teeth) { showToast(`Need ${fmtT(bp.teeth)} Teeth.`); return; }
      if ((bp.items ?? []).some(([id, q]) => (state.inventory[id] ?? 0) < q)) { showToast(`Need ${cost}.`); return; }
      if (bp.teeth) state.teeth -= bp.teeth;
      for (const [id, q] of bp.items ?? []) removeItem(state, id, q);
      state.blueprints.push(bp.id);
      soundEngine.playSfx('craft');
      showToast(`${bp.name} learned! Craft it at the Workbench (Tools & Gear).`);
      saveState(state);
      openDialogue(npcId);
    }, true);
  }

  mkBtn('Leave', closeDialogue);
}

/** Obediah's tiered choices: Talk / Ledger, Upgrades & Land, Blueprints, Give a Gift..., Leave (with ← Back). */
function renderMalakorChoices(mkBtn: (label: string, onClick: () => void, primary?: boolean, disabled?: boolean) => HTMLButtonElement): void {
  const go = (menu: 'root' | 'upgrades' | 'blueprints'): void => { malakorMenu = menu; renderDialogueChoices('malakor'); };
  const back = (): void => { mkBtn('← Back', () => go('root'), false); };
  if (malakorMenu === 'upgrades') {
    const t = TITHE_INSTALMENT;
    mkBtn(`Pay Tithe Instalment (${fmtT(t.teeth)} Teeth)`, () => {
      if (state.teeth < t.teeth) { openDialogue('malakor', `Come back with ${fmtT(t.teeth)} Teeth. I can wait. I have the rest of your life.`); return; }
      state.teeth -= t.teeth; state.devotion += t.devotion; state.sanity = Math.min(100, state.sanity + t.sanity); state.roster.instalments += 1;
      soundEngine.playSfx('sigil'); saveState(state);
      openDialogue('malakor', `Instalment ${state.roster.instalments} logged. Your debt is tidier. ${malakorNag(state)}`);
    }, true);
    if (state.manorTier < 2) {
      const manorCost = state.manorTier === 0 ? COSTS.cottage : COSTS.manor;
      mkBtn(`${state.manorTier === 0 ? 'Salt-Timber Cottage' : 'Gothic Manor'} (${fmtT(manorCost)} Teeth)`, () => {
        if (state.teeth < manorCost) { showToast(`Need ${fmtT(manorCost)} Teeth.`); return; }
        state.teeth -= manorCost;
        state.manorTier = (state.manorTier + 1) as 1 | 2;
        state.devotion += 18;
        flashIntensity = 0.7;
        soundEngine.playSfx('sigil');
        showToast(state.manorTier === 1 ? 'Sanctum upgraded: Salt-Timber Cottage!' : 'Sanctum expanded: Gothic Manor!');
        saveState(state);
        openDialogue('malakor', malakorReply(state));
      });
    }
    if (!state.bridgeUnlocked) {
      mkBtn('Repair Broken Bridge (2 Pearls)', () => {
        if (state.pearls < 2) { showToast('Need 2 Pearls.'); return; }
        state.pearls -= 2;
        state.bridgeUnlocked = true;
        soundEngine.playSfx('craft');
        showToast('Broken Bridge repaired. Area 2 is open.');
        saveState(state);
        openDialogue('malakor', malakorReply(state));
      });
    }
    back();
    return;
  }
  if (malakorMenu === 'blueprints') {
    const bps = BLUEPRINTS.filter((b) => b.npc === 'malakor' && !state.blueprints.includes(b.id));
    if (!bps.length) mkBtn('All my blueprints are learned.', () => {}, false, true);
    for (const bp of bps) {
      const cost = [bp.teeth ? `${fmtT(bp.teeth)} Teeth` : '', ...(bp.items ?? []).map(([id, q]) => `${q} ${ITEMS[id].name}`)].filter(Boolean).join(' + ');
      mkBtn(`Buy ${bp.name} (${cost})`, () => {
        if ((bp.manorReq ?? 0) > state.manorTier) { showToast(`Needs the ${MANOR_NAMES[bp.manorReq!]} first.`); return; }
        if (bp.teeth && state.teeth < bp.teeth) { showToast(`Need ${fmtT(bp.teeth)} Teeth.`); return; }
        if ((bp.items ?? []).some(([id, q]) => (state.inventory[id] ?? 0) < q)) { showToast(`Need ${cost}.`); return; }
        if (bp.teeth) state.teeth -= bp.teeth;
        for (const [id, q] of bp.items ?? []) removeItem(state, id, q);
        state.blueprints.push(bp.id);
        soundEngine.playSfx('craft');
        showToast(`${bp.name} learned. Craft it at the Workbench.`);
        saveState(state);
        openDialogue('malakor', `${bp.name} is yours. Try not to lose it. ${malakorNag(state)}`);
      }, true);
    }
    back();
    return;
  }
  mkBtn('Talk / Ledger', () => { closeDialogue(); openModal('ledger'); }, true);
  mkBtn('Upgrades & Land ▸', () => go('upgrades'));
  mkBtn('Blueprints ▸', () => go('blueprints'));
  mkBtn('Give a Gift...', () => { giftTarget = 'malakor'; closeDialogue(); openModal('gift'); }, false, state.giftDay.malakor === state.day);
  mkBtn('Leave', closeDialogue);
}


/** Pass 23: short exit transitions for modals and dialogue plaques (reduced motion = instant). A reopen during the exit cancels it. */
const EXIT_MS = 130;
const exitTimers = new WeakMap<HTMLElement, number>();
const reducedMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function showPanel(el: HTMLElement): void {
  const t = exitTimers.get(el);
  if (t !== undefined) { window.clearTimeout(t); exitTimers.delete(el); }
  el.classList.remove('closing');
  el.style.display = 'flex';
}
function hidePanel(el: HTMLElement): void {
  if (el.style.display === 'none' || exitTimers.has(el)) return;
  if (reducedMotion()) { el.style.display = 'none'; return; }
  el.classList.add('closing');
  exitTimers.set(el, window.setTimeout(() => { exitTimers.delete(el); el.classList.remove('closing'); el.style.display = 'none'; }, EXIT_MS));
}

function closeDialogue(): void {
  activeDialogueNpcId = null;
  hidePanel(dialogueBoxEl);
  dlgMoreBtn.style.display = 'none';
  malakorMenu = 'root';
}

function openModal(kind: 'inventory' | 'craft' | 'museum' | 'ledger' | 'gift' | 'shop'): void {
  if (introActive || passportActive) return;
  activeModal = kind;
  const panel = modalBackdrop.querySelector('.modal-panel') as HTMLElement | null;
  if (panel) { panel.dataset.modal = kind; panel.classList.remove('storage-panel'); }
  showPanel(modalBackdrop);
  modalContent.innerHTML = '';
  if (kind === 'ledger') { renderLedger(); return; }
  if (kind === 'shop') { if (currentShop() === 'storage') tutorialNote((t) => tutorialNoteGear(t)); renderShop(modalContent, modalTitle, rosterUi); return; }
  if (kind === 'gift') { renderGiftPicker(); return; }

  if (kind === 'inventory') {
    modalTitle.textContent = 'Open Fisherman\'s Satchel';
    const entries = Object.entries(state.inventory).filter(([id, qty]) => (qty ?? 0) > 0 && !!ITEMS[id]);
    const total = entries.reduce((s, [, qty]) => s + qty, 0);
    const wrap = document.createElement('div');
    wrap.className = 'satchel-wrap';
    const bar = document.createElement('div');
    bar.className = 'satchel-bar';
    bar.innerHTML = `<span class="satchel-count"><b>${entries.length}</b> pouch${entries.length === 1 ? '' : 'es'} · <b>${fmtT(total)}</b> thing${total === 1 ? '' : 's'} carried</span>`;
    const wbtn = document.createElement('button');
    wbtn.className = 'eldritch-btn satchel-wardrobe';
    wbtn.textContent = `Wardrobe (${entries.filter(([i]) => ITEMS[i]?.wear).length})`;
    wbtn.addEventListener('click', () => { setShop('wardrobe'); openModal('shop'); });
    bar.appendChild(wbtn);
    wrap.appendChild(bar);
    if (entries.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'satchel-empty';
      empty.textContent = 'The satchel hangs open and empty. Comb the beach, cast a line, or sweep a net.';
      wrap.appendChild(empty);
      modalContent.appendChild(wrap);
      return;
    }
    if (!satchelSelectedId || !entries.some(([id]) => id === satchelSelectedId)) satchelSelectedId = entries[0][0];
    const layout = document.createElement('div');
    layout.className = 'satchel-layout';
    const grid = document.createElement('div');
    grid.className = 'satchel-grid';
    grid.setAttribute('role', 'listbox');
    grid.setAttribute('aria-label', 'Satchel pouches');
    const tag = document.createElement('aside');
    tag.id = 'satchel-tag';
    tag.className = 'satchel-tag';
    tag.setAttribute('aria-live', 'polite');
    layout.appendChild(grid);
    layout.appendChild(tag);
    wrap.appendChild(layout);
    modalContent.appendChild(wrap);

    const select = (id: string, bounce = false): void => {
      satchelSelectedId = id;
      grid.querySelectorAll<HTMLElement>('.satchel-pouch').forEach((el) => {
        const on = el.dataset.id === id;
        el.classList.toggle('sel', on);
        el.setAttribute('aria-selected', on ? 'true' : 'false');
        if (on && bounce) { el.classList.remove('bounce'); void el.offsetWidth; el.classList.add('bounce'); }
      });
      paintTag(id);
    };

    const paintTag = (id: string): void => {
      const def = ITEMS[id];
      const qty = state.inventory[id] ?? 0;
      if (!def || qty <= 0) return;
      const stackTeeth = def.valueTeeth * qty;
      tag.innerHTML = `<span class="tag-eyelet" aria-hidden="true"></span>` +
        `<div class="tag-head"><span class="tag-icon">${itemIconSvg(id, def, 42)}</span><div class="tag-title"><strong>${def.name}</strong><span class="tag-sub">${def.rarity} · ×${fmtT(qty)} carried</span></div></div>` +
        `<p class="tag-desc">${def.description}</p>` +
        `<div class="tag-value"><span>Stack value</span><b>${fmtT(stackTeeth)}T${def.valuePearls ? ` · ${fmtT(def.valuePearls * qty)} Pearl${def.valuePearls * qty === 1 ? '' : 's'}` : ''}</b><em>${fmtT(def.valueTeeth)}T each</em></div>` +
        `<div class="tag-actions"></div>`;
      const actions = tag.querySelector('.tag-actions') as HTMLElement;
      const add = (label: string, fn: () => void, primary = false, disabled = false): HTMLButtonElement => {
        const b = document.createElement('button');
        b.className = `eldritch-btn${primary ? ' primary' : ''}`;
        b.textContent = label;
        b.disabled = disabled;
        b.addEventListener('click', fn);
        actions.appendChild(b);
        return b;
      };
      if (def.placeable) add('Place', () => startPlacement(id), true);
      if (def.rodTier !== undefined) {
        const tier = def.rodTier;
        add(state.rodTier === tier ? 'Equipped' : 'Equip', () => { equipRod(tier); openModal('inventory'); }, true, state.rodTier === tier);
      }
      if (def.use) {
        add('Use', () => {
          if (!removeItem(state, id, 1)) return;
          state.sanity = Math.max(0, Math.min(100, state.sanity + (def.use!.sanity ?? 0)));
          state.dread = Math.max(0, Math.min(100, state.dread + (def.use!.dread ?? 0)));
          state.devotion += def.use!.devotion ?? 0;
          soundEngine.playSfx('craft');
          showToast(`Used ${def.name}.`);
          saveState(state);
          openModal('inventory');
        }, true);
      }
      if (def.wear) {
        add(state.roster.worn[def.wear.slot] === id ? 'Take off' : 'Wear', () => { toggleWear(state, id); saveState(state); openModal('inventory'); }, true);
      }
      if (def.bait) {
        add('Load bait', () => { loadBait(state, id, rosterUi); openModal('inventory'); }, true);
      }
      if (/^piece_[a-z]+(_fake)?$/.test(id)) {
        add('Inspect', () => { closeModalKeep(); openInspectOwned(id, rosterUi); openModal('shop'); });
      }
      if (def.category !== 'tool') {
        add(`Tithe (+${fmtT(def.valueTeeth)}T)`, () => {
          if (removeItem(state, id, 1)) {
            state.teeth += def.valueTeeth;
            state.pearls += def.valuePearls;
            soundEngine.playSfx('pickup');
            tutorialNote((t) => tutorialNoteEarned(t));
            saveState(state);
            openModal('inventory');
          }
        });
      }
    };

    for (const [id, qty] of entries) {
      const def = ITEMS[id];
      const pouch = document.createElement('button');
      pouch.type = 'button';
      pouch.className = 'satchel-pouch';
      pouch.dataset.id = id;
      pouch.setAttribute('role', 'option');
      pouch.title = `${def.name} ×${qty}`;
      pouch.innerHTML = `<span class="pouch-icon">${itemIconSvg(id, def, 46)}</span><span class="pouch-qty">×${fmtT(qty)}</span><span class="pouch-name">${def.name}</span>`;
      pouch.addEventListener('click', () => select(id, true));
      grid.appendChild(pouch);
    }
    select(satchelSelectedId, false);
    return;
  }

  if (kind === 'craft') {
    renderCraft();
    return;
  }

  renderMuseum();
}


const MANOR_NAMES = ['Hollow Shack', 'Salt-Timber Cottage', 'Gothic Manor'];

/** Is this recipe on the Workbench for this player? Trophy recipes only appear for species already in the Field Guide. */
function recipeVisible(r: RecipeDef): boolean {
  if (r.category !== 'trophies') return true;
  const sid = ITEMS[r.resultId]?.trophyOf;
  return !!sid && (isKnown(state, sid) || state.craftedRecipes.includes(r.id));
}
function recipeStatus(r: RecipeDef): { ok: boolean; lock: string; have: Array<{ name: string; have: number; qty: number }> } {
  const dev = computeCompoundDevotion(state);
  const have = r.ingredients.map((i) => ({ name: ITEMS[i.itemId].name, have: state.inventory[i.itemId] ?? 0, qty: i.qty }));
  let lock = '';
  const evLock = festivalRecipeLock(r.event, currentFestival().active);
  if (r.blueprint && !state.blueprints.includes(r.blueprint)) lock = LESSONS_NAMES[r.blueprint] ? `Needs Keziah's ${LESSONS_NAMES[r.blueprint]} lesson (she teaches on celestial nights, every 7th night)` : `Needs the ${BLUEPRINTS.find((b) => b.id === r.blueprint)?.name ?? 'blueprint'} (${BLUEPRINTS.find((b) => b.id === r.blueprint)?.npc ?? 'a villager'} has it)`;
  else if (evLock) lock = evLock;
  else if ((r.manorReq ?? 0) > state.manorTier) lock = `Needs the ${MANOR_NAMES[r.manorReq!]} (Tithe Broker Obediah Marsh)`;
  else if (dev < r.devotionReq) lock = `Needs ${r.devotionReq} Devotion`;
  return { ok: !lock && have.every((h) => h.have >= h.qty), lock, have };
}

/** Workbench & Recipe Book: four tabs, ingredient counts, "Craftable Now" filter. */
function renderCraft(): void {
  const keepScroll = modalContent.scrollTop;
  modalContent.innerHTML = '';
  const visible = RECIPES.filter(recipeVisible);
  modalTitle.textContent = `Workbench · Recipe Book ${visible.filter((r) => state.craftedRecipes.includes(r.id)).length}/${visible.length}`;

  const tabs = document.createElement('div');
  tabs.className = 'btn-row guide-tabs craft-tabs';
  for (const t of RECIPE_TABS) {
    const list = visible.filter((r) => r.category === t.id);
    const nowN = list.filter((r) => recipeStatus(r).ok).length;
    const b = document.createElement('button');
    b.className = `eldritch-btn${craftTab === t.id ? ' primary' : ''}`;
    b.dataset.tab = t.id;
    b.textContent = `${t.label}${nowN ? ` · ${nowN}` : ''}`;
    b.addEventListener('click', () => { craftTab = t.id; craftShown = CRAFT_PAGE; renderCraft(); modalContent.scrollTop = 0; });
    tabs.appendChild(b);
  }
  modalContent.appendChild(tabs);

  const tab = RECIPE_TABS.find((t) => t.id === craftTab)!;
  const bar = document.createElement('div');
  bar.className = 'craft-bar';
  const blurb = document.createElement('p');
  blurb.className = 'guide-head';
  blurb.textContent = tab.blurb;
  const filter = document.createElement('button');
  filter.className = `eldritch-btn${craftOnlyNow ? ' primary' : ''}`;
  filter.id = 'craft-filter';
  filter.textContent = craftOnlyNow ? 'Craftable Now: ON' : 'Craftable Now: off';
  filter.addEventListener('click', () => { craftOnlyNow = !craftOnlyNow; craftShown = CRAFT_PAGE; renderCraft(); });
  bar.append(blurb, filter);
  modalContent.appendChild(bar);

  // ---- search / filter / grouping (the Trophies tab alone holds ~240 recipes)
  const troph = craftTab === 'trophies';
  const tools = document.createElement('div');
  tools.className = 'craft-tools';
  const search = document.createElement('input');
  search.type = 'search'; search.id = 'craft-search'; search.className = 'craft-search';
  search.placeholder = troph ? 'Search species or trophy...' : 'Search recipes...';
  search.value = craftSearch;
  tools.appendChild(search);
  const chips = (label: string, opts: Array<[string, string]>, cur: string, set: (v: string) => void): void => {
    const row = document.createElement('div'); row.className = 'chip-row';
    const l = document.createElement('span'); l.className = 'dim'; l.textContent = label; row.appendChild(l);
    for (const [v, text] of opts) {
      const c = document.createElement('button'); c.className = `chip-btn${cur === v ? ' on' : ''}`; c.textContent = text; c.dataset.v = v;
      c.addEventListener('click', () => { set(v); renderCraft(); });
      row.appendChild(c);
    }
    tools.appendChild(row);
  };
  if (troph) {
    chips('Type', [['all', 'All'], ['mount', 'Mounts'], ['jar', 'Jars'], ['model', 'Figurines']], craftKind, (v) => { craftKind = v; craftShown = CRAFT_PAGE; });
    chips('Kind', [['all', 'All'], ['fish', 'Fish'], ['bug', 'Critters'], ['sea', 'Sea']], craftGroup, (v) => { craftGroup = v; craftShown = CRAFT_PAGE; });
  }
  modalContent.appendChild(tools);

  const grid = document.createElement('div');
  grid.className = 'grid-cards craft-grid';
  const empty = document.createElement('p');
  empty.className = 'guide-head';
  const more = document.createElement('button');
  more.className = 'eldritch-btn craft-more';
  modalContent.append(empty, grid, more);

  const speciesGroup = (r: RecipeDef): string => { const sp = ITEMS[r.resultId]?.trophyOf; return !sp ? 'other' : SEA_ALL_IDS.includes(sp) ? 'sea' : ITEMS[sp]?.category === 'fish' ? 'fish' : 'bug'; };
  const fill = (): void => {
    const q = craftSearch.trim().toLowerCase();
    let list = visible.filter((r) => r.category === craftTab);
    if (craftOnlyNow) list = list.filter((r) => recipeStatus(r).ok);
    if (q) list = list.filter((r) => r.name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q));
    if (troph && craftKind !== 'all') list = list.filter((r) => ITEMS[r.resultId]?.trophyKind === craftKind);
    if (troph && craftGroup !== 'all') list = list.filter((r) => speciesGroup(r) === craftGroup);
    // craftable first, then unlocked-but-missing, then locked
    const rank = (r: RecipeDef): number => { const st = recipeStatus(r); return st.ok ? 0 : st.lock ? 2 : 1; };
    list = [...list].sort((a, b) => rank(a) - rank(b));
    grid.innerHTML = '';
    empty.textContent = list.length ? `${list.length} recipe${list.length === 1 ? '' : 's'}` : q ? `Nothing matches "${craftSearch}".` : craftOnlyNow
      ? 'Nothing here is craftable with what you carry. Comb the beach, cast a line, sweep a net.'
      : troph ? 'Catch something first: every species in your Field Guide unlocks a Mounted Trophy, a Specimen Jar and a Figurine.' : 'No recipes.';
    const shown = list.slice(0, craftShown);
    more.style.display = list.length > shown.length ? '' : 'none';
    more.textContent = `Show more (${list.length - shown.length} left)`;
    more.onclick = () => { craftShown += CRAFT_PAGE; fill(); };
    for (const r of shown) grid.appendChild(craftCard(r));
  };
  search.addEventListener('input', () => { craftSearch = search.value; craftShown = CRAFT_PAGE; fill(); });
  fill();
  modalContent.scrollTop = keepScroll;
}

function craftCard(r: RecipeDef): HTMLDivElement {
    const st = recipeStatus(r);
    const result = ITEMS[r.resultId];
    const card = document.createElement('div');
    card.className = `card-tile craft-card${st.ok ? ' ready' : ''}${st.lock ? ' locked' : ''}${result.rarity === 'eldritch' ? ' horror' : ''}`;
    const ing = st.have.map((h) => `<span class="ing${h.have >= h.qty ? ' ok' : ' short'}">${h.name} ${Math.min(h.have, 99)}/${h.qty}</span>`).join('');
    const bonus = result.devotionBonus ? ` · +${result.devotionBonus} Devotion` : '';
    const kind = result.prop?.seat ? ' · seat' : result.prop?.light ? ' · light' : result.prop?.whisper ? ' · whispers' : result.use ? ' · consumable' : '';
    card.innerHTML = `
      <div>
        <strong>${r.name}</strong>${state.craftedRecipes.includes(r.id) ? ' <span class="g-status caught">crafted ✓</span>' : ''}
        <div class="craft-ings">${ing}</div>
        <div style="opacity:0.85;">${r.description}</div>
        <div class="g-place">${result.placeable ? 'Placeable' : result.category}${bonus}${kind}${r.devotionReq > 0 && !st.lock ? ` · ${r.devotionReq} Dev` : ''}</div>
        ${st.lock ? `<div class="craft-lock">${st.lock}</div>` : ''}
      </div>`;
    const btn = document.createElement('button');
    btn.className = 'eldritch-btn primary';
    btn.textContent = st.ok ? 'Craft' : st.lock ? 'Locked' : 'Missing Parts';
    btn.disabled = !st.ok;
    btn.addEventListener('click', () => {
      if (!recipeStatus(r).ok) return;
      for (const i of r.ingredients) removeItem(state, i.itemId, i.qty);
      addItem(state, r.resultId, 1);
      if (!state.craftedRecipes.includes(r.id)) state.craftedRecipes.push(r.id);
      soundEngine.playSfx('craft');
      showToast(`Crafted ${r.name}!`);
      const crafted = ITEMS[r.resultId];
      if (crafted?.rodTier !== undefined && crafted.rodTier > state.rodTier) equipRod(crafted.rodTier);
      saveState(state);
      renderCraft();
    });
    card.appendChild(btn);
    return card;
}

/** The Reliquary: donate specimens (one by one or all new), and read the Field Guide tabs. */
function renderMuseum(): void {
  modalContent.innerHTML = '';
  modalTitle.textContent = `Reliquary · ${state.donations.length} preserved`;
  const counts = guideCounts(state);
  const tabs = document.createElement('div');
  tabs.className = 'btn-row guide-tabs';
  const mkTab = (id: 'donate' | 'exhibits' | GuideTab, label: string) => {
    const b = document.createElement('button');
    b.className = `eldritch-btn${museumTab === id ? ' primary' : ''}`;
    b.textContent = label;
    b.addEventListener('click', () => { museumTab = id; museumFocus = null; renderMuseum(); });
    tabs.appendChild(b);
  };
  mkTab('donate', 'Donate');
  mkTab('exhibits', 'Exhibits');
  mkTab('fish', `Fish ${counts.fishKnown}/${counts.fishTotal}`);
  mkTab('bugs', `Critters ${counts.bugKnown}/${counts.bugTotal}`);
  mkTab('sea', `Sea ${counts.seaKnown}/${counts.seaTotal}`);
  mkTab('relics', `Relics ${counts.relicKnown}/${counts.relicTotal}`);
  modalContent.appendChild(tabs);

  if (museumTab === 'exhibits') {
    modalContent.appendChild(renderExhibits(state, museumFocus));
    return;
  }

  if (museumTab !== 'donate') {
    modalContent.appendChild(renderFieldGuide(state, museumTab, { season: getSeason(state), phase: getTimePhase(state.minuteOfDay), tide: getTideLevel(state.day, state.minuteOfDay), dread: state.dread }));
    return;
  }

  const donatable = Object.keys(state.inventory).filter((id) => ITEMS[id]?.museumWing && !state.donations.includes(id));
  const section = document.createElement('div');
  section.innerHTML = `<p style="margin-top:0;font-size:0.82rem;">Donate newly discovered fish, sea creatures, critters and sunken relics to Curator Armitage. Each wing holds a fixed number on display; donations past its cap stay preserved as &ldquo;In storage&rdquo; (see the Exhibits tab for wing counts). The horrors in the tanks multiply faster than the ordinary fish.</p>`;
  const donate = (id: string, quiet = false): void => {
    if (!removeItem(state, id, 1)) return;
    state.donations.push(id);
    state.devotion += 10;
    state.pearls += 1;
    const ban = donationBanner(id);
    setCuratorLine(`${ban.rattled ? '😰' : '📚'} ${ban.line}`);
    if (!quiet) {
      soundEngine.playSfx('sigil');
      showToast(`Donated ${ITEMS[id].name} to the ${EXHIBIT_BY_ID[exhibitOf(id)].name}! (+10 Devotion, +1 Pearl)`);
    }
  };
  if (curatorLineNow()) {
    const cb = document.createElement('div');
    cb.className = `curator-line${curatorLineNow().startsWith('😰') ? ' rattled' : ''}`;
    cb.innerHTML = `<b>Armitage:</b> ${curatorLineNow().slice(2).trim()}`;
    section.appendChild(cb);
  }
  const forged = Object.keys(state.inventory).filter((id) => /^piece_[a-z]+_fake$/.test(id) && (state.inventory[id] ?? 0) > 0);
  if (forged.length) { const fb = document.createElement('div'); fb.className = 'curator-line rattled'; fb.innerHTML = `<b>Armitage:</b> I am afraid I cannot accept ${forged.map((id) => PIECE_BY_ID[id.replace(/^piece_|_fake$/g, '')]?.name ?? id).join(', ')}. Forgery. (Open "Appraise" in his dialogue and I will explain, at length.)`; section.appendChild(fb); }
  if (donatable.length > 0) {
    const all = document.createElement('button');
    all.className = 'eldritch-btn primary donate-all';
    all.textContent = `Donate All New (${donatable.length})`;
    all.addEventListener('click', () => {
      const n = donatable.length;
      const per = new Map<ExhibitId, number>();
      donatable.forEach((id) => { per.set(exhibitOf(id), (per.get(exhibitOf(id)) ?? 0) + 1); donate(id, true); });
      soundEngine.playSfx('sigil');
      showToast(`Armitage catalogues ${n} new specimen${n > 1 ? 's' : ''}: ${EXHIBITS.filter((e) => per.has(e.id)).map((e) => `${per.get(e.id)} to the ${e.name}`).join(', ')}. (+${n * 10} Devotion, +${n} Pearls)`);
      saveState(state);
      renderMuseum();
    });
    section.appendChild(all);
    const grid = document.createElement('div');
    grid.className = 'grid-cards';
    const rank = (id: string): number => EXHIBITS.findIndex((e) => e.id === exhibitOf(id));
    for (const id of [...donatable].sort((a, b) => rank(a) - rank(b) || ITEMS[a].name.localeCompare(ITEMS[b].name))) {
      const def = ITEMS[id];
      const ex = EXHIBIT_BY_ID[exhibitOf(id)];
      const rec = state.records[id];
      const card = document.createElement('div');
      card.className = `card-tile${def.rarity === 'eldritch' ? ' horror' : ''}`;
      const already = state.donations.filter((id2) => exhibitOf(id2) === ex.id).length;
      card.innerHTML = `<div><strong>${def.name}</strong><div class="g-desc">${def.rarity === 'eldritch' ? 'Eldritch' : def.rarity === 'uncommon' ? 'Uncommon' : 'Common'}${rec ? ` · best ${rec.best.toFixed(1)} cm` : ''}</div><div class="g-desc">${ex.name}: ${already >= ex.cap ? 'In storage (wing full)' : 'On display'}</div></div>`;
      const b = document.createElement('button');
      b.className = 'eldritch-btn primary';
      b.textContent = 'Donate to Reliquary';
      b.addEventListener('click', () => {
        donate(id);
        saveState(state);
        renderMuseum();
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

function closeModalKeep(): void { activeModal = null; }

function closeModal(): void {
  activeModal = null;
  hidePanel(modalBackdrop);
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
  const ti = currentTide();
  const wxi = currentWeather();
  const hh = Math.floor(state.minuteOfDay / 60) % 24;
  const mm = Math.floor(state.minuteOfDay % 60);
  const timeStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  const clockEl = document.getElementById('hud-clock')!;
  const clockTxt = `${dateLabel(gameNowMs())} · ${timeStr}`;
  if (clockEl.textContent !== clockTxt) { clockEl.textContent = clockTxt; clockEl.title = getPhaseLabel(phase); }
  const wxEl = document.getElementById('hud-wx')!;
  const wxTxt = `${tideName(ti.level)} ${ti.incoming ? '▲' : '▼'} · ${weatherName(wxi.kind, state.dread)}`;
  if (wxEl.textContent !== wxTxt) {
    wxEl.textContent = wxTxt;
    wxEl.title = `${tideName(ti.level)}: ${ti.hint} ${tideName(ti.next)} tide in ${fmtDuration(ti.minsToChange)}. ` +
      `${weatherName(wxi.kind, state.dread)} — ${fishingMood(wxi.kind, ti.level)}. Shifts in ${fmtDuration(wxi.minsToShift)} to ${weatherName(wxi.next, state.dread)}.`;
    wxEl.dataset.wx = wxi.kind;
    wxEl.dataset.tide = ti.level;
  }
  const seasonNow = getSeason(state);
  document.getElementById('val-season')!.textContent = SEASON_INFO[seasonNow].short;
  document.getElementById('val-season')!.title = SEASON_INFO[seasonNow].name;
  document.getElementById('val-day')!.textContent = String(state.day);
  document.getElementById('val-seasonday')!.textContent = `(${getSeasonDay(state)}/${DAYS_PER_SEASON})`;
  (document.getElementById('season-dot') as HTMLElement).style.background = SEASON_INFO[seasonNow].color;

  const dev = computeCompoundDevotion(state);
  document.getElementById('val-sanity')!.textContent = String(Math.round(state.sanity));
  document.getElementById('bar-sanity')!.style.width = `${Math.round(state.sanity)}%`;
  document.getElementById('val-dread')!.textContent = String(Math.round(state.dread));
  document.getElementById('bar-dread')!.style.width = `${Math.round(state.dread)}%`;
  document.getElementById('val-devotion')!.textContent = String(dev);
  document.getElementById('val-teeth')!.textContent = fmtT(state.teeth);
  document.getElementById('val-pearls')!.textContent = fmtT(state.pearls);
  const walletEl = document.querySelector('.hud-wallet') as HTMLElement | null;
  if (walletEl) walletEl.title = `Devotion ${dev} · Teeth ${fmtT(state.teeth)} · Pearls ${fmtT(state.pearls)}`;

  document.getElementById('grotto-vignette')!.style.opacity = state.location === 'grotto' ? String(0.55 + Math.min(0.4, state.dread / 180)) : '0';
  // Pass A: Dread colour vignette (hue-shifted edges instead of a grey wash), strongest outdoors
  { const dv = document.getElementById('dread-vignette'); if (dv) dv.style.opacity = String(Math.max(0, state.dread / 100 - 0.06) * 0.62 * (state.location === 'peninsula' ? 1 : 0.55)); }

  // Context prompt
  let prompt = '';
  if (state.location === 'peninsula') {
    if (Math.hypot(state.playerX - (SANCTUM_DOOR.tx + 0.5), state.playerY - (SANCTUM_DOOR.ty + 0.2)) < 1.6) {
      prompt = 'Press E / Click to enter Sanctum';
    } else if (Math.hypot(state.playerX - (RELIQUARY_DOOR.tx + 0.5), state.playerY - (RELIQUARY_DOOR.ty + 0.2)) < 1.6 && reliquaryStage(state) >= 2) {
      prompt = 'Press E / Click to enter The Reliquary';
    } else if (Math.hypot(state.playerX - (WORKBENCH_POS.tx + 0.5), state.playerY - (WORKBENCH_POS.ty + 0.5)) < 1.7) {
      prompt = 'Press E / Click to use Crafting Workbench';
    }
  } else if (state.location === 'sanctum' && spotNear()) {
    prompt = spotNear()!.prompt;
  } else if (nearSanctumMirror()) {
    prompt = 'E: Look in the Sanctum Mirror (Passport)';
  } else if (state.location === 'sanctum' && lockedDoorNear()) {
    prompt = `Locked: needs the ${MANOR_FOR_TIER[ROOM_BY_ID[lockedDoorNear()!.to].tier]} (E)`;
  } else if (Math.hypot(state.playerX - (INTERIOR_EXIT_POS.tx + 0.5), state.playerY - (INTERIOR_EXIT_POS.ty + 0.5)) < 1.6) {
    prompt = 'Press E / Click to exit to Peninsula';
  } else if (
    state.location === 'sanctum' &&
    Math.hypot(state.playerX - (SANCTUM_REST_POS.tx + 0.5), state.playerY - (SANCTUM_REST_POS.ty + 0.5)) < 1.8
  ) {
    prompt = 'Press E / Click to Rest a while (+Sanity)';
  }
  const stashBtn = document.getElementById('btn-stash') as HTMLElement;
  const near = !placementItemId && !fishing.active && !activeModal ? nearbyProp() : null;
  if (seatedOn) prompt = 'Sitting: Sanity returns, Dread eases. E / move to stand';
  else if (!prompt && near && state.activeTool === 'hand') {
    const tsp = treeSpeciesOf(near.itemId);
    prompt = tsp ? (treeReady(near, state.day) ? `E: Pick ${tsp.fruitName}s (Ripe!)` : `${tsp.name}: ${treeDaysLeft(near, state.day)} day(s) to go (X: Uproot)`) : near.itemId === 'gramophone' ? 'E: Play the Gramophone (X: Stash)' : isMirrorProp(near) ? `E: Look in the ${ITEMS[near.itemId]?.name ?? 'Mirror'} (Passport) (X: Stash)` : ITEMS[near.itemId]?.prop?.seat ? `E: Sit on ${ITEMS[near.itemId].name} (X: Stash)` : `E: Stash ${ITEMS[near.itemId]?.name ?? 'prop'} (X)`;
  }
  if (!prompt && !seatedOn && !placementItemId && !fishing.active && !activeModal && !activeDialogueNpcId) prompt = gatherPrompt();
  stashBtn.style.display = near && !seatedOn ? 'inline-block' : 'none';
  if (prompt.startsWith('Press E / Click to')) prompt = ''; // the proximity cue over the target already says this
  contextPromptEl.style.display = prompt ? 'block' : 'none';
  contextPromptEl.textContent = prompt;

  // Fishing HUD: cast -> float -> nibbles -> BITE window; the catch itself shows as a card
  const showFishing = fishing.active && fishing.phase !== 'result' && fishing.phase !== 'casting';
  fishingHudEl.style.display = showFishing ? 'block' : 'none';
  fishingHudEl.classList.toggle('bite', fishing.phase === 'bite');
  if (showFishing) {
    const lbl = document.getElementById('fishing-label')!;
    lbl.textContent =
      fishing.phase === 'floating'
        ? sim.engaged
          ? 'Something is circling the bobber... hold steady.'
          : 'Bobber floating... wait for a nibble. (E: reel in)'
        : fishing.phase === 'nibbling'
          ? 'A nibble... wait for the plunge!'
          : '!! BITE !! Press E / Space / Click NOW!';
    const bar = document.getElementById('fishing-progress')!;
    bar.style.width = fishing.phase === 'bite' ? `${Math.max(0, Math.round((fishing.biteLeft / fishing.biteWindow) * 100))}%` : '0%';
  }
  const card = document.getElementById('catch-card')!;
  const res = fishing.active && fishing.phase === 'result' ? fishing.result : null;
  card.style.display = res ? 'block' : 'none';
  if (res) {
    const def = ITEMS[res.fishId];
    document.getElementById('catch-name')!.textContent = def.name;
    document.getElementById('catch-size')!.textContent = `${res.cm.toFixed(1)} cm · ${res.kg.toFixed(2)} kg`;
    document.getElementById('catch-quip')!.textContent = res.quip;
    (document.getElementById('catch-new') as HTMLElement).style.display = res.isNew ? 'inline-block' : 'none';
    (document.getElementById('catch-record') as HTMLElement).style.display = res.isRecord ? 'inline-block' : 'none';
    card.classList.toggle('horror', def.rarity === 'eldritch');
  }
  updateTutorialHud();
}

let fishEvents: SimEvent[] = [];
let readyPublished = false;
let lastFrame = performance.now();
let autoSaveTimer = 0;

function tick(now: number): void {
  const dt = Math.max(0, Math.min(0.05, (now - lastFrame) / 1000)); // rAF can hand us a timestamp slightly older than lastFrame on the first frame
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
    // The clock IS the real local clock (ACNH style): a new day is a real midnight
    syncClock();
    unlockTick -= dt;
    if (unlockTick <= 0) { unlockTick = 1.5; for (const line of newMilestones(state)) showToast(line); }
    {
      const tideNow = currentTide().level;
      const wx = currentWeather();
      if (lastTideLevel !== null && tideNow !== lastTideLevel) {
        pickups = spawnPickups(state); // the strand gives back different things on every turn of the tide
        if (state.location === 'peninsula') showToast(`The tide turns: ${tideName(tideNow)}. ${tideRemark(tideNow)}`);
      }
      lastTideLevel = tideNow;
      if (lastWeatherKind !== null && wx.kind !== lastWeatherKind) {
        pickups = spawnPickups(state);
        if (state.location === 'peninsula') showToast(`The weather turns: ${weatherName(wx.kind, state.dread)}.`);
      }
      lastWeatherKind = wx.kind;
    }
    {
      // Pass B: Drowned Lantern Festival entry/exit toasts and the once-per-festival-night keepsake claim.
      const fest = currentFestival();
      if (fest.active !== lastFestival) {
        if (fest.active) {
          const claimed = claimFestivalKeepsake(state, fest);
          if (claimed) { addItem(state, FESTIVAL_KEEPSAKE, 1); saveState(state); soundEngine.playSfx('fanfare'); }
          showToast(festivalEntryToast(fest, claimed));
        } else if (lastFestival) {
          showToast(festivalExitToast());
        }
        lastFestival = fest.active;
      }
    }
    const phase = getTimePhase(state.minuteOfDay);

    // Passive Dread & Sanity drift
    const wxk = currentWeather().kind;
    if (state.location === 'peninsula') {
      // the real night lasts hours now, so Witching Hour only drifts Dread up to a ceiling instead of pinning it
      if (phase === 'witching' && state.dread < 55) { state.dread = Math.min(55, state.dread + dt * 0.12); state.sanity = Math.max(0, state.sanity - dt * 0.04); }
      const wd = weatherDrift(wxk, state.dread, phase === 'dawn' || phase === 'afternoon');
      state.dread = Math.max(8, Math.min(100, state.dread + dt * wd.dread));
      state.sanity = Math.max(0, Math.min(100, state.sanity - dt * wd.sanity));
    }
    if (state.location === 'sanctum') {
      tickRoom(dt);
    } else if (state.location === 'grotto' && !activeModal) {
      // the weight of the water: Dread creeps up the longer you stay, and eases at the foot of the stairs
      grottoSecs += dt;
      if (nearGrottoExit() || Math.hypot(state.playerX - GROTTO_SPAWN.x, state.playerY - GROTTO_SPAWN.y) < 2.6) state.dread = Math.max(0, state.dread - dt * 0.3);
      else if (state.dread < PRESSURE.cap) state.dread = Math.min(PRESSURE.cap, state.dread + dt * PRESSURE.dreadPerSec * (1 + Math.min(1, grottoSecs / PRESSURE.vigilSecs)));
      if (grottoSecs > PRESSURE.vigilSecs) state.sanity = Math.max(0, state.sanity - dt * 0.05);
    }

    // Periodic lightning flash in Witching Hour at high Dread
    if (phase === 'witching' && state.dread > 60 && Math.random() < dt * 0.03) {
      flashIntensity = 0.85;
      soundEngine.playSfx('thunder');
    } else if (wxk === 'storm' && state.location === 'peninsula' && Math.random() < dt * 0.045) {
      flashIntensity = 0.7;
      soundEngine.playSfx('thunder');
    }

    updateTraverse(dt);
    if (!trav) playerH = state.location === 'peninsula' ? groundHeight(state.playerX, state.playerY) : 0;
    checkDiscovery();
    {
      const here = visitorsPresent(state, state.minuteOfDay).map((v) => v.id).join(',');
      if (here !== lastVisitors) {
        const was = lastVisitors ? lastVisitors.split(',') : [];
        const now = here ? here.split(',') : [];
        if (lastVisitors !== '__init') {
          for (const id of now) if (!was.includes(id)) { showToast(`${VISITOR_BY_ID[id].name} (${VISITOR_BY_ID[id].role}) has arrived!`); soundEngine.playSfx('fanfare'); }
          for (const id of was) if (id && !now.includes(id)) showToast(`${VISITOR_BY_ID[id].name} has gone.`);
        }
        lastVisitors = here;
      }
    }
    {
      const gd = villagersActive(state).find((n) => n.id === 'gideon');
      if (gd && !activeModal) {
        const gs = npcSpot(gd);
        tickPerformance(dt, state, gs.x, gs.z, rosterUi);
        const perf = performanceOn(state.minuteOfDay);
        if (perf !== lastPerf) { lastPerf = perf; if (perf && lastVisitors !== '__init') showToast(`Lavinia takes the plaza stage: "${trackOn(state.day).name}". Go and listen!`); }
      }
    }
    if (toolSig !== `${Object.keys(state.inventory).filter((k) => TOOL_ITEMS[k] && state.inventory[k] > 0).join()}`) { toolSig = Object.keys(state.inventory).filter((k) => TOOL_ITEMS[k] && state.inventory[k] > 0).join(); refreshToolButtons(); }

    // Movement (Pass 21): velocity-driven ACNH feel — walk baseline with smooth acceleration and turn-in,
    // hold-B (Shift / touch B) sprint ramp, release and reversal skids, same tile collision sliding as before.
    let ix = joyX;
    let iy = joyY;
    if (keys.has('w') || keys.has('arrowup')) iy -= 1;
    if (keys.has('s') || keys.has('arrowdown')) iy += 1;
    if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
    if (keys.has('d') || keys.has('arrowright')) ix += 1;
    const inLen = Math.hypot(ix, iy);
    const inMag = Math.min(1, inLen);
    const wantsMove = !trav && !activeModal && !activeDialogueNpcId && !fishing.active && !introActive && !passportActive && inMag > 0.05;
    if (seatedOn && wantsMove) standUp();
    const moving = wantsMove && !seatedOn;
    if (!activeModal && !activeDialogueNpcId) updatePropEffects(dt);

    const dirX = moving ? ix / Math.max(0.001, inLen) : 0;
    const dirY = moving ? iy / Math.max(0.001, inLen) : 0;
    const inAng = Math.atan2(dirY, dirX);
    const surf = stepSurface();

    // Sprint ramp: eases up while B is held and back down when released.
    const sprintHeld = moving && (keys.has('b') || keys.has('shift') || touchSprint);
    sprintRamp = sprintHeld ? Math.min(1, sprintRamp + dt / SPRINT_RAMP) : Math.max(0, sprintRamp - dt / 0.24);
    const ramp = sprintRamp * sprintRamp * (3 - 2 * sprintRamp);
    const targetSpeed = moving ? (WALK_SPEED + (SPRINT_SPEED - WALK_SPEED) * ramp) * Math.max(0.35, inMag) : 0;
    let curSpeed = Math.hypot(velX, velY);

    // ACNH skid: releasing B at sprint speed (only on the frame B is let go, never while still held), or a sharp reversal
    // while carrying speed, starts a short braking slide.
    // A keyboard reversal lifts one key before the other lands, and the stop brake bleeds speed in that gap, so a heading and
    // speed carried within the last 0.15 s also count.
    const carried = curSpeed > 3.2 || (revAge < 0.15 && revSpeed > 3.2);
    if (moving && skidT <= 0 && carried) {
      let dAng = inAng - (curSpeed > 3.2 ? Math.atan2(velY, velX) : revAng);
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      if (Math.abs(dAng) > 2.0) { skidT = skidDur = SKID_TURN; skidKind = 2; skidDustDone = false; skidStarts[2]++; }
      else if (sprintHeldPrev && !sprintHeld && curSpeed > 5.0) { skidT = skidDur = SKID_RELEASE; skidKind = 1; skidDustDone = false; skidStarts[1]++; }
    }
    sprintHeldPrev = sprintHeld;
    if (moving && curSpeed > 0.5) { revAng = Math.atan2(velY, velX); revSpeed = curSpeed; revAge = 0; }
    else revAge += dt;
    if (skidT > 0) {
      skidT = Math.max(0, skidT - dt);
      if (!skidDustDone) {
        skidDustDone = true;
        soundEngine.playSkid(surf, Math.min(1.2, curSpeed / 5.5));
        skidFxAccum = 0.075;
      }
    }

    // Steer the velocity toward the wanted velocity; softer while sliding so the skid carries a little.
    const wantVX = dirX * targetSpeed, wantVY = dirY * targetSpeed;
    const steerRate = skidT > 0 ? 5.8 : moving ? 11.5 : 15;
    const steerK = 1 - Math.exp(-dt * steerRate);
    velX += (wantVX - velX) * steerK;
    velY += (wantVY - velY) * steerK;
    if (!moving && Math.hypot(velX, velY) < 0.04) { velX = 0; velY = 0; }
    if (moving && joyPointerId === null) {
      // keyboard: the avatar, lantern and interaction cone lead the way
      aimAngle = inAng;
      playerFacing = aimAngle;
    }

    // Move each axis separately with the same tile collision and body-radius probes (slides cleanly along walls and doorways).
    const prevPX = state.playerX, prevPY = state.playerY;
    const candX = state.playerX + velX * dt, candY = state.playerY + velY * dt;
    const R = state.location === 'peninsula' ? 0.32 : 0;
    const ctr = (x: number, y: number): number => Math.hypot(x - Math.floor(state.playerX) - 0.5, y - Math.floor(state.playerY) - 0.5);
    const okAt = (x: number, y: number): boolean => state.location !== 'peninsula' || !inCutCorner(x, y, 0.22) ||
      (inCutCorner(state.playerX, state.playerY, 0.22) && ctr(x, y) < ctr(state.playerX, state.playerY)); // always let a stuck avatar step back out
    if (Math.abs(velX) > 1e-5) {
      const probeX = candX + Math.sign(velX) * R;
      if (canStep(state, state.location, Math.floor(state.playerX), Math.floor(state.playerY), Math.floor(probeX), Math.floor(state.playerY)) &&
          canStep(state, state.location, Math.floor(state.playerX), Math.floor(state.playerY), Math.floor(candX), Math.floor(state.playerY)) && okAt(candX, state.playerY)) {
        state.playerX = candX;
      } else velX = 0;
    }
    if (Math.abs(velY) > 1e-5) {
      const probeY = candY + Math.sign(velY) * R;
      if (canStep(state, state.location, Math.floor(state.playerX), Math.floor(state.playerY), Math.floor(state.playerX), Math.floor(probeY)) &&
          canStep(state, state.location, Math.floor(state.playerX), Math.floor(state.playerY), Math.floor(state.playerX), Math.floor(candY)) && okAt(state.playerX, candY)) {
        state.playerY = candY;
      } else velY = 0;
    }
    // Actual ground velocity this frame (what the rig stride, footsteps, dust and camera lead sync to — no skating).
    const realVX = (state.playerX - prevPX) / Math.max(dt, 1e-4), realVY = (state.playerY - prevPY) / Math.max(dt, 1e-4);
    playerSpeed = Math.hypot(realVX, realVY);
    playerMoving = moving && playerSpeed > 0.2;
    curSpeed = playerSpeed;
    playerSprinting = sprintRamp > 0.45 && playerSpeed > WALK_SPEED + 0.35;

    // Stride-synced footsteps: distance-based, so walk and sprint cadences match real ground speed.
    if (moving && playerSpeed > 0.4) {
      stepAccum += playerSpeed * dt;
      const strideLen = 1.05 + Math.max(0, Math.min(1, (playerSpeed - WALK_SPEED) / (SPRINT_SPEED - WALK_SPEED))) * 0.55;
      if (stepAccum > strideLen) {
        stepAccum -= strideLen;
        soundEngine.playStep(surf, Math.min(1.25, 0.7 + playerSpeed * 0.07));
      }
    } else if (!moving) stepAccum = Math.min(stepAccum, 0.5);

    // Skid feedback: a short dust (or foam/splash on wet ground) trail behind the feet while the slide lasts.
    if (skidT > 0 && playerSpeed > 0.9) {
      skidFxAccum += dt;
      if (skidFxAccum > 0.075) {
        skidFxAccum = 0;
        const wet = surf === 'wet';
        const bx = state.playerX - (realVX / Math.max(0.01, playerSpeed)) * 0.22;
        const by = state.playerY - (realVY / Math.max(0.01, playerSpeed)) * 0.22;
        world?.burst(wet ? 'splash' : 'dust', bx, playerH + (wet ? 0.03 : 0.06), by, 2, wet ? 0.5 : 0.42);
      }
    }
    if (moveDemo) {
      // Staged skid for the visual gate: hold the brace pose and puff dust/splash behind the feet.
      skidT = Math.max(skidT, SKID_RELEASE * 0.85); skidDur = SKID_RELEASE; skidKind = moveDemo; skidDustDone = true;
      skidFxAccum += dt;
      if (skidFxAccum > 0.11) {
        skidFxAccum = 0;
        const wet = surf === 'wet';
        world?.burst(wet ? 'splash' : 'dust', state.playerX - Math.cos(playerFacing) * 0.24, playerH + (wet ? 0.03 : 0.06), state.playerY - Math.sin(playerFacing) * 0.24, 2, wet ? 0.5 : 0.45);
      }
    }

    // Record player position history for 0.5s delayed False Reflections
    history.push({ x: state.playerX, y: state.playerY, t: timeSec, facing: playerFacing });
    if (history.length > 90) history.shift();

    // Fishing: swimming shadows + the cast/nibble/bite state machine
    sim.update(dt, simEnv());
    fishEvents = sim.drain();
    handleSimEvents(fishEvents);

    // Respawn pickups occasionally
    if (timeSec - lastSpawnCheck > 20) {
      lastSpawnCheck = timeSec;
      if (pickups.length < 6) pickups = spawnPickups(state);
    }

    // Typewriter NPC dialogue & live portrait overlay
    if (activeDialogueNpcId) {
      const def = findNpc(activeDialogueNpcId)!;
      if (dlgShownChars < dlgFullText.length) {
        dlgCharTimer += dt;
        while (dlgCharTimer >= 0.026 && dlgShownChars < dlgFullText.length) {
          dlgCharTimer -= 0.026;
          const ch = dlgFullText[dlgShownChars];
          dlgShownChars += 1;
          if (dlgShownChars % 2 === 1) {
            const tw = VISITOR_BY_ID[def.id]?.twin ? twinVoice(dlgFullText, dlgShownChars) : -1;
            if (tw >= 0) soundEngine.playTwinSyllable(def, ch, state.dread, tw as 0 | 1);
            else soundEngine.playSyllable(def, ch, state.dread);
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
    updateBarks(dt);
    soundEngine.updateAmbience(state.dread, timeSec);
    soundEngine.setSpace(state.location === 'sanctum' ? 'sanctum' : state.location === 'reliquary' ? 'reliquary' : state.location === 'grotto' ? 'grotto' : 'outdoor', state.dread);
    soundEngine.updateWeather(state.location === 'peninsula' ? currentWeather().kind : 'clear', state.location === 'peninsula' ? currentTide().height : 0.4);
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
        valid: canPlaceProp(state, state.location === 'sanctum' ? 'sanctum' : 'peninsula', ptx, pty),
        rotation: placementRotation,
      }
    : null;

  if (world) {
    const rc: RenderContext = {
      state,
      pickups,
      lurkers,
      fishing,
      fishSim: sim,
      fishEvents,
      aimAngle,
      seated: !!seatedOn,
      timeSec,
      history,
      placementPreview,
      playerFacing,
      playerMoving: !activeModal && !activeDialogueNpcId && !fishing.active && playerMoving,
      playerSpeed,
      playerSkid: skidT > 0 ? Math.min(1, skidT / (skidDur * 0.7)) : 0,
      playerSkidKind: skidT > 0 ? skidKind : 0,
      netSwingTimer,
      flash: flashIntensity,
      playerH,
      traverse: trav ? { kind: trav.plan.kind, p: Math.min(1, trav.t / trav.plan.dur), spot: trav.plan.spot } : null,
      toolTiers: ownedToolTiers(),
      barks,
      cue: firstTideCuePoint(),
      festival: currentFestival().active,
    };
    world.render(rc, vw, vh);
    if (started && (hazeTick += 1) % 6 === 0) { shellEl.style.setProperty('--sky', world.skyHex); shellEl.style.setProperty('--haze', String(world.skyHaze)); shellEl.style.setProperty('--dread', String(state.dread / 100)); }
    if (started && !readyPublished) {
      readyPublished = true;
      // Contract with scripts/verify_3d.mjs: set once the first real 3D frame of the game has been drawn.
      (window as unknown as Record<string, unknown>).__GC_READY__ = { scene: 'game', dread: Math.round(state.dread), models: world.modelReport };
    }
  }

  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);

// Dev / visual-gate hooks:
//   /?autostart=1&dread=50&minute=1140&loc=sanctum|reliquary&x=16.5&y=14.5&donate=a,b&tier=0..2
//   &season=spring|summer|autumn|winter  &rod=0..2  &caught=id,id  &debug=1  &guide=fish|bugs
//   &fishdemo=shadows|float|nibble|bite|catch[&fish=id]   (fishing visuals without waiting for a bite)
{
  const q = new URLSearchParams(location.search);
  if (q.get('debug')) document.getElementById('btn-season')!.style.display = 'inline-block';
  if (q.has('autostart')) {
    beginGame(true, { skipIntro: true });
    state.tutorial = legacyTutorial(); // autostart is a free-roam debug launch; &tutorial=N and &intro=N stage the onboarding UI
    state.passport = legacyPassport(); // ...and the legacy player look; &plook / &packs / &passport stage the Passport creator
    const num = (k: string): number | null => (q.has(k) && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : null);
    const dread = num('dread'), minute = num('minute'), px = num('x'), py = num('y');
    if (dread !== null) state.dread = Math.max(0, Math.min(100, dread));
    {
      // Real-time clock hooks: &day=N&minute=M offset the (runtime-only) clock, &freeze=1 pins it, &weather= / &tide= force the sea
      const dayQ = num('day');
      if (dayQ !== null || minute !== null) setClockTo(state.clock, { day: dayQ ?? undefined, minute: minute ?? undefined });
      if (q.has('freeze')) freezeClock(true);
      { const was = started; started = false; syncClock(); started = was; } // no new-day toast for a hook jump
      const wq = q.get('weather');
      if (wq === 'clear' || wq === 'fog' || wq === 'rain' || wq === 'storm') wxDebug.weather = wq;
      const tq = q.get('tide');
      if (tq === 'low' || tq === 'rising' || tq === 'high' || tq === 'falling') forceTide(tq, state.day, state.minuteOfDay);
      (world as World3D | null)?.snapWeather();
    }
    if (px !== null) state.playerX = px;
    if (py !== null) state.playerY = py;
    if (px !== null || py !== null) rescuePlayer(state); // never start a debug shot standing in water
    const loc = q.get('loc');
    if (loc === 'grotto') {
      state.projects.abyssal_seal = PROJECT_BY_ID.abyssal_seal.steps.length;
      state.location = 'grotto';
      state.grottoVisits = Math.max(1, state.grottoVisits);
      state.playerX = px ?? GROTTO_SPAWN.x;
      state.playerY = py ?? GROTTO_SPAWN.y;
    }
    if (loc === 'sanctum' || loc === 'reliquary') {
      state.location = loc;
      state.playerX = px ?? INTERIOR_EXIT_POS.tx + 0.5;
      state.playerY = py ?? INTERIOR_EXIT_POS.ty - 1.5;
    }
    if (q.has('donate')) state.donations = String(q.get('donate')).split(',').filter((id) => ITEMS[id]);
    (window as unknown as { __GC_STATE__?: SaveState }).__GC_STATE__ = state; // debug hooks only (autostart): lets the screenshot gate read positions
    // Pass 21: movement-feel snapshot for the screenshot gate (real ground speed, sprint ramp, active skid, touch B).
    (window as unknown as { __GC_MOVE__?: () => unknown }).__GC_MOVE__ = () => ({
      x: state.playerX, y: state.playerY, speed: playerSpeed, sprint: sprintRamp, sprinting: playerSprinting,
      skid: skidT, skidKind, skidLeft: skidDur > 0 ? skidT / skidDur : 0, touchSprint, facing: playerFacing,
      releaseSkids: skidStarts[1], turnSkids: skidStarts[2],
    });
    (window as unknown as { __GC_TUTORIAL_REFRESH__?: () => void }).__GC_TUTORIAL_REFRESH__ = () => updateTutorialHud();
    (window as unknown as { __GC_PICKUPS__?: () => WorldPickup[] }).__GC_PICKUPS__ = () => pickups; // debug: find wash-ups for close-ups
    (window as unknown as { __GC_LIFE__?: () => unknown }).__GC_LIFE__ = () => world?.lifeStats; // debug: ambient critter counts
    // Pass B: runtime-only festival override (&festival=1|0) and read-only festival snapshot for the visual gate.
    if (q.has('festival')) { const f = String(q.get('festival')); festivalDebug.force = f === '1' || f === 'on' ? true : f === '0' || f === 'off' ? false : null; }
    (window as unknown as { __GC_FESTIVAL__?: () => unknown }).__GC_FESTIVAL__ = () => ({
      ...currentFestival(), presence: world?.festivalPresence ?? 0, ...(world?.festivalStats ?? { hanging: 0, drifting: 0 }),
      next: nextFestival(state.day, state.minuteOfDay, gameNowMs()), claimed: state.festival.claimed.length, debug: festivalDebug.force,
      toast: toastEl.textContent ?? '', toastVisible: toastEl.classList.contains('visible'),
    });
    // Pass 21: movement-feel staging — &moveshot=skid|turn holds a braking / pivot skid pose with ground puffs for screenshots.
    if (q.get('moveshot') === 'skid' || q.get('moveshot') === 'turn') {
      moveDemo = q.get('moveshot') === 'skid' ? 1 : 2;
      aimAngle = playerFacing = 0;
    }
    if (q.has('charcam')) { // character close-up: &charcam=player|npcId[:yaw[:dist]] [&pose=sit|sweep|...] [&walk=1]
      const [target, yaw, dist] = (q.get('charcam') || 'player').split(':');
      (window as unknown as { __GC_CHARCAM?: unknown }).__GC_CHARCAM = { target, yaw: Number(yaw) || 0, dist: Number(dist) || undefined, pose: q.get('pose') || undefined, walk: q.get('walk') === '1' };
      document.body.classList.add('no-hud');
    }
    if (q.has('zoom')) (window as unknown as { __GC_ZOOM?: number }).__GC_ZOOM = Math.max(3, Number(q.get('zoom')) || 5);
    if (q.has('overview')) { (window as unknown as { __GC_OVERVIEW?: number }).__GC_OVERVIEW = Number(q.get('overview')) || 70; document.body.classList.add('no-hud'); }
    if (q.has('bag')) window.setTimeout(() => openModal('inventory'), 400);
    if (q.has('wheel')) window.setTimeout(() => toolWheel?.toggle(), 400);
    if (q.has('unlock')) {
      const u = String(q.get('unlock'));
      state.unlocks.legacy = u === 'all';
      if (u === 'reliquary1') state.donations = ['a','b','c','d','e'];
      if (u === 'reliquary2') state.donations = Array.from({ length: 15 }, (_, i) => `d${i}`);
      if (u === 'pip') state.unlocks.sold = 2500;
      if (u === 'atelier') { state.unlocks.clothesBought = 5; state.manorTier = Math.max(1, state.manorTier) as 0 | 1 | 2; }
    }
    if (q.has('clear')) clearNearest(state, Number(q.get('clear')) || 0); // debug: clear the N overgrowth patches nearest the Town Hall
    if (q.has('tier')) state.manorTier = Math.max(0, Math.min(2, Number(q.get('tier')))) as 0 | 1 | 2;
    if (q.has('room')) {
      const rid = String(q.get('room')) as RoomId;
      const def = ROOMS.find((r) => r.id === rid);
      if (def) {
        state.manorTier = Math.max(state.manorTier, def.tier) as 0 | 1 | 2;
        state.location = 'sanctum';
        state.playerX = px ?? (def.x0 + def.x1 + 1) / 2;
        state.playerY = py ?? (def.y0 + def.y1) / 2 + 1;
        enterRoom(rid, true);
      }
    }
    if (q.has('roomfinish')) {
      // roomfinish=study:floorId:wallId;cellar::wallId  (empty id = default)
      for (const part of String(q.get('roomfinish')).split(';')) {
        const [rid, fl, wl] = part.split(':');
        if (ROOMS.some((r) => r.id === rid)) { setFinish(state, rid as RoomId, 'floor', fl ?? ''); setFinish(state, rid as RoomId, 'wall', wl ?? ''); }
      }
    }
    const season = q.get('season');
    if (season && (SEASON_ORDER as string[]).includes(season)) setSeason(state, season as Season);
    if (q.has('rod')) state.rodTier = Math.max(0, Math.min(2, Number(q.get('rod')))) as 0 | 1 | 2;
    if (q.has('caught')) {
      String(q.get('caught')).split(',').filter((id) => ITEMS[id]).forEach((id, i) => { state.records[id] = { count: 1 + (i % 3), best: ITEMS[id].category === 'fish' ? (FISH_BY_ID[id]?.cm[0] ?? 20) * 1.2 : 0 }; });
    }
    if (q.has('give')) for (const part of String(q.get('give')).split(',')) { const [id, n] = part.split(':'); if (ITEMS[id]) addItem(state, id, Number(n) || 1); }
    if (q.has('props')) {
      // props=carved_totem@14.17.0;iron_brazier@16.17.1   (id@tx.ty.rot, placed in the current location)
      for (const part of String(q.get('props')).split(';')) {
        const [id, pos] = part.split('@'); const [tx, ty, rot] = (pos ?? '').split('.').map(Number);
        if (ITEMS[id] && Number.isFinite(tx) && Number.isFinite(ty)) {
          state.placedProps.push({ uid: `dbg_${state.placedProps.length}`, itemId: id, location: state.location === 'sanctum' ? 'sanctum' : 'peninsula', tx, ty, rotation: ((rot || 0) % 4) as 0 | 1 | 2 | 3, ...(state.location === 'sanctum' ? { room: roomNear(tx, ty) } : {}) });
        }
      }
    }
    if (q.has('tools')) {
      // tools=vault,ladder,net1,net2,shovel0..2,axe0..2  (grants the owned items so tiers/buttons/meshes show)
      const T: Record<string, string> = { vault: 'vaulting_pole', ladder: 'ladder', net1: 'salt_brass_net', net2: 'whisper_net', shovel0: 'driftwood_shovel', shovel1: 'brass_tooth_shovel', shovel2: 'grave_iron_shovel', axe0: 'driftwood_axe', axe1: 'whalebone_axe', axe2: 'void_edge_axe' };
      for (const k of String(q.get('tools')).split(',')) if (T[k]) addItem(state, T[k], 1);
    }
    if (q.has('bp')) state.blueprints = BLUEPRINTS.map((b) => b.id);
    if (q.has('ladders')) { // ladders=all | 0,2,... (LADDER_SPOTS indexes): installed Fixed Ladders
      const v = String(q.get('ladders'));
      state.installedLadders = LADDER_SPOTS.filter((_, i) => v === 'all' || v.split(',').map(Number).includes(i)).map(ladderKey);
    }
    if (q.has('tool')) { const tl = q.get('tool') as ToolId; if (['net', 'shovel', 'axe', 'rod', 'lantern'].includes(tl)) { refreshToolButtons(); selectTool(tl); } }
    lastSeason = getSeason(state);
    pickups = spawnPickups(state);
    refreshToolButtons();
    if (q.has('proj')) for (const id of String(q.get('proj')).split(',')) if (PROJECT_BY_ID[id]) state.projects[id] = PROJECT_BY_ID[id].steps.length;
    if (q.has('affinity')) for (const id of Object.keys(state.npcs)) state.npcs[id].affinity = Number(q.get('affinity')) || 1;
    if (q.has('lessons')) { const n = Math.min(3, Number(q.get('lessons')) || 0); state.roster.lessons = n; for (let i = 0; i < n; i++) if (!state.blueprints.includes(LESSON_IDS[i])) state.blueprints.push(LESSON_IDS[i]); }
    if (q.has('tracks')) state.roster.tracks = q.get('tracks') === 'all' ? TRACKS.map((t) => t.id) : String(q.get('tracks')).split(',').filter((id) => TRACKS.some((t) => t.id === id));
    if (q.has('rapport')) state.roster.selene = Number(q.get('rapport')) || 0;
    if (q.has('motes')) { const n = Number(q.get('motes')) || 0; syncWisp(state); state.roster.wisp.got = Array.from({ length: Math.min(5, n) }, (_, i) => i); }
    if (q.has('teeth')) state.teeth = Math.max(0, Number(q.get('teeth')) || 0);
    if (q.has('wear')) for (const id of String(q.get('wear')).split(',')) if (ITEMS[id]?.wear) { addItem(state, id, 1); toggleWear(state, id); }
    if (q.has('finish')) { const [f, w] = String(q.get('finish')).split(','); for (const id of [f, w]) { const fd = id ? FINISH_BY_ID[id] : undefined; if (fd) { state.roster.finishesOwned.push(id); state.roster.finish[fd.slot] = id; } } }
    if (q.has('store')) for (const part of String(q.get('store')).split(',')) { const [id, n] = part.split(':'); if (ITEMS[id]) state.storage[id] = (state.storage[id] ?? 0) + (Number(n) || 1); }
    if (q.has('sell')) setPipTab('sell');
    if (q.has('shop')) { const id = String(q.get('shop')); setShop(id, null); openModal('shop'); }
    if (q.has('inspect')) { const [pid, fk] = String(q.get('inspect')).split(':'); const iid = pieceItemId(pid, fk === 'fake'); if (ITEMS[iid]) { addItem(state, iid, 1); openInspectOwned(iid, rosterUi); openModal('shop'); } }
    if (q.has('ledger')) openModal('ledger');
    {
      // &trav=vault|ladder[&travp=0..1][&travat=N|crossingId][&travrev=1]: stage a traversal pose. Vault defaults to Area 4 -> Area 3
      // over the Main River; ladder N indexes LADDER_SPOTS (0 Mid-Ledge, 1 Area 5, 2 Summit, 3 Area 5 east, 4 the 2 ht Pond); travrev=1 goes the other way (down / back)
      const tr = q.get('trav');
      if (tr === 'vault' || tr === 'ladder') {
        const at = q.get('travat'), rev = q.has('travrev');
        let from = { tx: 0, ty: 0 }, to = { tx: 0, ty: 0 };
        if (tr === 'vault') { const c = VAULT_CROSSINGS.find((v) => v.id === at) ?? VAULT_CROSSINGS[0]; [from, to] = rev ? [c.b, c.a] : [c.a, c.b]; }
        else { const l = LADDER_SPOTS[Number(at) || 0] ?? LADDER_SPOTS[0]; [from, to] = rev ? [l.upper, l.lower] : [l.lower, l.upper]; }
        state.playerX = from.tx + 0.5; state.playerY = from.ty + 0.5;
        if (tr === 'vault') addItem(state, 'vaulting_pole', 1); else addItem(state, 'ladder', 1);
        aimAngle = playerFacing = Math.atan2(Math.sign(to.ty - from.ty), Math.sign(to.tx - from.tx));
        const plan = planTraverse(state, aimAngle);
        if (plan) { trav = { plan, t: (Number(q.get('travp')) || 0.5) * plan.dur, fx: 3, sfx: 0, freeze: q.has('travp') }; }
      }
    }
    refreshRodButton();
    const place = q.get('place');
    if (place && ITEMS[place]) { addItem(state, place, 1); startPlacement(place); if (q.has('rot')) placementRotation = (Number(q.get('rot')) % 4) as 0 | 1 | 2 | 3; }
    const craftQ = q.get('craft');
    if (craftQ && RECIPE_TABS.some((t) => t.id === craftQ)) { craftTab = craftQ as RecipeCategory; craftOnlyNow = q.has('craftnow'); openModal('craft'); }
    if (q.has('sit')) { const pr = state.placedProps.find((p) => ITEMS[p.itemId]?.prop?.seat); if (pr) sitOn(pr); }
    const demo = q.get('fishdemo');
    if (demo) runFishDemo(demo, q.get('fish'));
    const guide = q.get('guide');
    if (guide === 'fish' || guide === 'bugs' || guide === 'sea') { museumTab = guide; openModal('museum'); }
    if (guide === 'relics') { museumTab = 'relics'; openModal('museum'); }
    if (q.has('exhibit')) { museumTab = 'exhibits'; museumFocus = (['coastal', 'abyss', 'pelagic', 'atrium', 'gallery'].includes(String(q.get('exhibit'))) ? q.get('exhibit') : null) as ExhibitId | null; openModal('museum'); }
    if (q.has('intro')) {
      // &intro=1..4 opens the overlay at that plaque (1 = Washed Ashore).
      const n = Math.max(0, Math.min(ARRIVAL_PLAQUES.length - 1, (Number(q.get('intro')) || 1) - 1));
      showArrivalIntro(n, true);
    }
    if (q.has('tutorial')) {
      const tv = String(q.get('tutorial'));
      if (tv === 'done' || tv === 'off' || tv === 'skip') state.tutorial = legacyTutorial();
      else {
        const n = Math.max(0, Math.min(3, Number(tv) || 0));
        state.tutorial = {
          ...defaultTutorial(), introSeen: true, step: n,
          met: n >= 1, gear: n >= 2, foraged: n >= 3 ? FORAGE_GOAL : 0, earned: n >= 3,
        };
      }
      if (q.has('ftwheel')) {
        // First-Tide First Specimen beat staged with the wheel opened and the catch still pending.
        state.tutorial = { ...defaultTutorial(), introSeen: true, step: 3, met: true, gear: true, foraged: FORAGE_GOAL, earned: true, wheel: true, caught: false };
      }
      if (q.has('ftcatch')) {
        // First-Tide catch/handoff beat: result card up, final beat cleared, completion toast on screen.
        state.tutorial = { ...defaultTutorial(), introSeen: true, step: FIRST_TIDE_STEPS, met: true, gear: true, foraged: FORAGE_GOAL, earned: true, wheel: true, caught: true };
        showToast(FIRST_TIDE_DONE_TOAST);
      }
      updateTutorialHud();
    }
    if (q.has('talk')) { const id = String(q.get('talk')); const d = findNpc(id); if (d) { if (VISITOR_BY_ID[id]) { state.playerX = visitorSpotFor(VISITOR_BY_ID[id], state).x; state.playerY = visitorSpotFor(VISITOR_BY_ID[id], state).z + 1.2; } openDialogue(id); } }
    // Pass 21 debug hooks: &plook=wave|hood|crest stages a full custom look; &packs=all unlocks every pack;
    // &passport=1 opens the creator (arrival mode); &passport=mirror stands the player at the Sanctum mirror so E reopens it.
    if (q.has('plook')) { state.passport = stagedPassport(String(q.get('plook'))); applyPassportLook(); }
    if (q.get('packs') === 'all') state.passport.packs = [...ALL_PACK_IDS];
    if (q.get('passport') === 'mirror') {
      state.location = 'sanctum';
      state.playerX = SANCTUM_MIRROR_POS.tx + 0.5;
      state.playerY = SANCTUM_MIRROR_POS.ty + 1.2;
      enterRoom('hall', true);
    } else if (q.has('passport') && q.get('passport') !== '0') {
      window.setTimeout(() => openPassport('arrival'), 450);
    }
  }
}

/** Stage the fishing visuals deterministically (shadow line-up, floating bobber, nibble, bite, catch). */
function runFishDemo(mode: string, fishId: string | null): void {
  const set = (x: number, y: number, a = 0): void => { state.playerX = x; state.playerY = y; aimAngle = a; playerFacing = a; };
  state.activeTool = 'rod';
  selectTool('rod');
  if (mode === 'shadows') {
    set(17.5, 61.9, Math.PI / 2);
    const lineup: Array<[string, number, number, number]> = [
      ['sand_lance', 12.2, 63.4, 0.4], ['atlantic_mackerel', 14.4, 63.1, -0.3], ['bluefish', 19.8, 63.7, 0.2],
      ['striped_bass', 22.6, 63.2, 3.0], ['coelacanth', 13.8, 65.9, 0.1], ['six_jawed_trench_eel', 21.4, 66.1, 3.3],
      ['winter_flounder', 24.0, 63.5, 0.5], ['whispering_pale_skate', 18.6, 66.3, 1.0],
    ];
    for (const [id, x, y, h] of lineup) sim.spawnAt(id, x, y, h);
    return;
  }
  set(LAYOUT.pier.x + 0.5, LAYOUT.pier.y1 - 0.5, 0);   // at the end of the south pier, aiming east over the water
  sim.prime(simEnv());
  if (mode === 'catch') {
    Object.assign(fishing, { active: true, phase: 'result', result: { fishId: fishId && FISH_BY_ID[fishId] ? fishId : 'ocular_lamprey', cm: 61.4, kg: 1.12, isNew: true, isRecord: false, quip: '', t: 0.5 } });
    fishing.result!.quip = FISH_BY_ID[fishing.result!.fishId].quip;
    return;
  }
  if (!sim.cast(simEnv(), 0)) return;
  fishing.castT = 1;
  fishing.phase = 'floating';
  const near = [...sim.shadows].sort((a, b) => Math.hypot(a.x - fishing.bobX, a.y - fishing.bobY) - Math.hypot(b.x - fishing.bobX, b.y - fishing.bobY))[0];
  const pick = near ?? sim.spawnAt(fishId && FISH_BY_ID[fishId] ? fishId : 'atlantic_mackerel', fishing.bobX - 0.6, fishing.bobY, 0);
  if (!pick) return;
  if (mode === 'float') {
    pick.x = fishing.bobX - 2.4; pick.y = fishing.bobY + 0.4; pick.heading = 0.1;
    return;
  }
  pick.x = fishing.bobX - 0.25; pick.y = fishing.bobY;
  fishing.shadowId = pick.id;
  if (mode === 'nibble') { pick.mode = 'nibble'; fishing.phase = 'nibbling'; fishing.nibblesLeft = 3; fishing.nibbleTimer = 0.3; return; }
  pick.mode = 'bite';
  fishing.phase = 'bite';
  fishing.biteWindow = fishing.biteLeft = 30;
  fishing.shake = 0.6;
}
