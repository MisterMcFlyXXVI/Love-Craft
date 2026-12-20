export type TimePhase = 'dawn' | 'afternoon' | 'dusk' | 'witching';
export type TideLevel = 'low' | 'rising' | 'high' | 'falling';
export type WeatherKind = 'clear' | 'fog' | 'rain' | 'storm';
export type ToolId = 'hand' | 'net' | 'rod' | 'lantern' | 'shovel' | 'axe';
export type SceneLocation = 'peninsula' | 'sanctum' | 'reliquary' | 'grotto';
export type ItemCategory = 'forage' | 'fish' | 'bug' | 'relic' | 'crafted' | 'tool' | 'material';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type ShadowSize = 'tiny' | 'small' | 'medium' | 'large' | 'huge' | 'anomaly';
export type FishZone = 'surf' | 'dock' | 'tidepool' | 'abyss';
export type FishShape = 'fish' | 'long' | 'flat' | 'anomaly';

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  description: string;
  rarity: 'common' | 'uncommon' | 'eldritch';
  museumWing?: 'ichthyology' | 'entomology' | 'lithic';
  placeable?: boolean;
  /** Placed-prop behaviour: warm light pool, sit/rest, Dread whispers. See data/craftCatalog.ts. */
  prop?: PropBehavior;
  /** Consumable effect, applied from the Bag with 'Use'. */
  use?: { sanity?: number; dread?: number; devotion?: number };
  /** Species this trophy / specimen jar displays (a fish or critter id). */
  trophyOf?: string;
  trophyKind?: 'mount' | 'jar' | 'model';
  /** Tool family and tier (Pass 3). Owning the item is what grants the tier; vault / ladder are traversal tools. */
  toolKind?: 'net' | 'shovel' | 'axe' | 'vault' | 'ladder';
  toolTier?: 0 | 1 | 2;
  /** Fishing rod tier granted when this tool is equipped (0 driftwood, 1 barnacle-iron, 2 abyssal sinew). */
  rodTier?: 0 | 1 | 2;
  /** Pass 6: wearable (Stitch-Sisters). One cloak and one hat can be worn at a time. */
  wear?: { slot: 'cloak' | 'hat' | 'top' | 'accessory'; color: string; accent: string; style: string };
  /** Pass 6: fishing bait. Use from the Bag: the next `casts` casts draw fish in `boost` times faster. */
  bait?: { boost: number; casts: number };
  /** Pass 7: generated furniture (set + shape), drawn by render3d/furnitureModels.ts. */
  furn?: { set: string; shape: string; place: 'in' | 'out' };
  spriteKey?: string;
  animatedFrames?: number;
  devotionBonus?: number;
  valueTeeth: number;
  valuePearls: number;
  color: string;
}

/** A fish species: where, when and how it shows up as a shadow, and what it looks like once caught. */
export interface FishDef {
  id: string;
  shadow: ShadowSize;
  shape: FishShape;
  seasons: Season[];
  phases: TimePhase[];
  tides?: TideLevel[];
  zones: FishZone[];
  /** Relative spawn weight among eligible species. */
  weight: number;
  cm: [number, number];
  kg: [number, number];
  /** Smallest rod tier that can lure it (it still appears as a shadow). */
  rodMin: 0 | 1 | 2;
  minDread?: number;
  horror?: boolean;
  quip: string;
}

/** A net-catchable critter and when it spawns. */
export interface BugDef {
  id: string;
  seasons: Season[];
  phases: TimePhase[];
  tides?: TideLevel[];
  weight: number;
  horror?: boolean;
}

export interface PropBehavior {
  /** Warm flickering light pool. radius in tiles, i = point-light strength, flicker 0..0.3. */
  light?: { i: number; radius: number; color: string; flicker: number };
  /** Can be sat on (E): restores Sanity and eases Dread until you move. */
  seat?: boolean;
  /** Mutters while you stand within `range` tiles, nudging Dread up. */
  whisper?: { lines: string[]; range: number; dread: number };
  /** Uniform model scale override. */
  scale?: number;
  /** Pass 11: a fruit / spore tree species id (data/orchard.ts). */
  tree?: string;
  /** Flat floor covering: walkable, drawn flat on the ground. */
  rug?: { color: string; trim: string; kind: 'woven' | 'braid' | 'eye' | 'weeping' | 'stripe' | 'diamond' | 'round' };
}

export type RecipeCategory = 'tools' | 'outdoor' | 'sanctum' | 'trophies';

export interface RecipeDef {
  category?: RecipeCategory;
  /** Blueprint (bought from an NPC, see data/toolCatalog.ts) needed before this recipe unlocks. */
  blueprint?: string;
  /** Sanctum tier (bought with Teeth from Broker Obediah Marsh) needed before this recipe unlocks. */
  manorReq?: 0 | 1 | 2;
  /** Pass B: recipe only craftable while this event runs (`drowned-lantern-festival`). */
  event?: string;

  id: string;
  resultId: string;
  name: string;
  ingredients: Array<{ itemId: string; qty: number }>;
  devotionReq: number;
  description: string;
}

/** Sanctum rooms (Pass 10). The Main Hall is the original single room; the rest unlock with the manor tier. */
export type RoomId = 'hall' | 'study' | 'kitchen' | 'bedchamber' | 'cellar';

export interface PlacedProp {
  uid: string;
  itemId: string;
  location: 'peninsula' | 'sanctum';
  tx: number;
  ty: number;
  rotation: 0 | 1 | 2 | 3;
  /** v9: the Sanctum room a prop belongs to (older saves are stamped 'hall' on load). */
  room?: RoomId;
  /** v10: orchard trees (see data/orchard.ts). Day planted (-99 = wild, always mature) and day of the last harvest. */
  plantedDay?: number;
  harvestDay?: number;
}

/** v9: per-room Sanctum state. The Main Hall's floor/wall finishes stay in `roster.finish` (migrated as-is). */
export interface SanctumSave {
  /** Finishes for the other rooms (floorId / wallId, '' = the room's default). */
  finish: Partial<Record<RoomId, { floor: string; wall: string }>>;
  /** Room the Draper / Wilbur finishes are applied to. */
  target: RoomId;
  /** Rooms the player has stepped into (first-visit lines). */
  visited: RoomId[];
  /** Day of the last use of each room's daily interaction (larder broth, archive reading, cellar circle). */
  daily: Partial<Record<RoomId, number>>;
}

export interface WorldPickup {
  uid: string;
  itemId: string;
  kind: 'forage' | 'bug';
  tx: number;
  ty: number;
  phaseOnly?: TimePhase[];
  tideOnly?: TideLevel[];
  vx: number;
  vy: number;
  bobSeed: number;
}

export type ChoreType = 'none' | 'forage' | 'tend_shrines' | 'fish';

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  portraitUrl: string;
  homeLocation: SceneLocation;
  tx: number;
  ty: number;
  voicePitch: number;
  voiceTimbre: 'raspy' | 'crisp' | 'choral' | 'dry' | 'sub';
  wantItemId: string;
  wantText: string;
  rewardTeeth: number;
  rewardPearls: number;
  rewardDevotion: number;
}

export interface NpcRuntime {
  id: string;
  affinity: number;
  fulfilledToday: boolean;
  chore: ChoreType;
  tx: number;
  ty: number;
  facing: number;
  blinkSeed: number;
}

export interface LurkerEntity {
  id: string;
  x: number;
  y: number;
  scale: number;
  eyeCount: number;
  alpha: number;
  fadeOut: boolean;
}

export interface CatchResult {
  fishId: string;
  cm: number;
  kg: number;
  isNew: boolean;
  isRecord: boolean;
  quip: string;
  /** Seconds the fanfare has been showing. */
  t: number;
}

/** ACNH-style cast -> float -> nibble(s) -> bite -> hook. Owned by FishSim (state/fishSim.ts). */
export interface FishingState {
  active: boolean;
  phase: 'casting' | 'floating' | 'nibbling' | 'bite' | 'result';
  startX: number;
  startY: number;
  bobX: number;
  bobY: number;
  /** 0..1 progress of the casting arc. */
  castT: number;
  /** Seconds the bobber has been floating. */
  floatT: number;
  /** Shadow id currently engaged with the bobber (-1: none). */
  shadowId: number;
  nibblesLeft: number;
  nibbleTimer: number;
  /** Seconds left in the hook window (phase 'bite'). */
  biteLeft: number;
  biteWindow: number;
  /** 0..1 screen shake, decays. */
  shake: number;
  result: CatchResult | null;
}

export interface TutorialSave {
  /** Which onboarding arc this block describes; older v13 blocks (no arc) normalize to the hidden legacy state. */
  arc: 'first-tide';
  /** The Arrival Intro has been finished or skipped (legacy saves default to true). */
  introSeen: boolean;
  /** The player skipped the First-Tide guide; it stays hidden until restarted from the Ledger. */
  skipped: boolean;
  /** 0 Meet Obediah, 1 Storage & Starter Gear, 2 Gather & Sell, 3 First Specimen, 4 complete. */
  step: number;
  /** Spoke to Obediah Marsh at his post. */
  met: boolean;
  /** Placed or stowed starter gear, or opened the Sanctum Storage chest. */
  gear: boolean;
  /** Forage or fruit picked/harvested, 0..2. */
  foraged: number;
  /** Earned the first Teeth from a sale or tithe. */
  earned: boolean;
  /** Opened the radial tool wheel. */
  wheel: boolean;
  /** Landed a first rod or net catch. */
  caught: boolean;
}

/** Pass 21: ACNH-style Arrival Passport. Save stays v13; a missing block normalizes to the hidden legacy look. */
export interface PassportSave {
  /** Player name (trimmed, 1..16 chars). */
  name: string;
  /** Birth month 1..12 and day 1..31 (clamped to the month); the tide-sign is derived from these. */
  month: number;
  day: number;
  /** Skin / brine tone hex (one of the palette tones). */
  skin: string;
  /** Hair, hood or crest style id and colour hex. */
  hairStyle: string;
  hairColor: string;
  eyeShape: string;
  eyeColor: string;
  mouth: string;
  nose: string;
  blush: string;
  /** Cheek/sigil face paint id (none, wave, eye, star, rune) and paint colour hex. */
  sigil: string;
  sigilColor: string;
  /** The Arrival Passport creator was finished or skipped (legacy saves default to true). */
  creatorSeen: boolean;
  /** Unlocked unlockable packs (`shore` is always present). */
  packs: string[];
}

export interface SaveState {
  version: number;
  day: number;
  minuteOfDay: number; // 0..1440
  sanity: number;      // 0..100
  dread: number;       // 0..100
  devotion: number;    // 0..999
  teeth: number;
  pearls: number;
  manorTier: 0 | 1 | 2; // 0: Shack, 1: Salt-Timber Cottage, 2: Gothic Manor
  bridgeUnlocked: boolean;
  location: SceneLocation;
  playerX: number;
  playerY: number;
  activeTool: ToolId;
  inventory: Record<string, number>;
  donations: string[]; // itemIds donated to Reliquary
  placedProps: PlacedProp[];
  npcs: Record<string, NpcRuntime>;
  muted: boolean;
  /** Seasons the calendar is shifted by (dev fast-forward). Missing in v1 saves -> 0. */
  seasonShift: number;
  /** Equipped fishing rod tier. Missing in v1 saves -> 0 (Driftwood Rod). */
  rodTier: 0 | 1 | 2;
  /** Field Guide records: how many caught and the biggest (cm; 0 for critters). */
  records: Record<string, { count: number; best: number }>;
  /** Recipe Book: ids of recipes the player has crafted at least once (v3). */
  craftedRecipes: string[];
  /** v4: world nodes (dig spots / trees / brush) -> the day they were harvested; they regrow by themselves. */
  nodeDay: Record<string, number>;
  /** v4: blueprints bought or earned (Vaulting Pole, Ladder, Whisper Net ...). */
  blueprints: string[];
  /** Pass 15: ladder spots (`ladderKey`) where a permanent Fixed Ladder has been installed: climbable without the Portable Ladder. */
  installedLadders: string[];
  /** v4: sector ids the player has set foot in. */
  discovered: string[];
  /** v5: Pass 4 - villager gifts / errands / friendship milestones, rotating visitors, community projects. */
  giftDay: Record<string, number>;
  errandDone: Record<string, number>;
  milestones: string[];
  visitors: Record<string, { step: number; lastTrade: number; lastService: number }>;
  projects: Record<string, number>;
  /** v6: Pass 5 - times you have descended into the Abyssal Grotto, and abyss catches/relics logged for the Reliquary plaques. */
  grottoVisits: number;
  /** v7: Pass 6 - special NPC roster (curios, shops, wardrobe, songbook, lessons, Soul-Motes). */
  roster: RosterSave;
  /** v9: Pass 10 - multi-room Sanctum (per-room finishes, visits, daily interactions). */
  sanctum: SanctumSave;
  /** v10: Sanctum Storage chest (itemId -> count). */
  storage: Record<string, number>;
  /** v11: Pass 12 staggered unlocks (see data/unlocks.ts). */
  unlocks: import('./data/unlocks').UnlockSave;
  /** v8: real-time clock anchor (see state/clock.ts). */
  clock: ClockSave;
  /** Pass 22 First-Tide onboarding arc after the Arrival Passport (save stays v13; older v13 saves default to hidden). */
  tutorial: TutorialSave;
  /** Pass 21: Arrival Passport identity, look and unlockable packs (save stays v13; older v13 saves default to the legacy look). */
  passport: PassportSave;
  /** Pass B: Drowned Lantern Festival nights that already granted the keepsake (save stays v13; older saves default to empty). */
  festival: import('./data/festival').FestivalSave;
}

/** v8: the in-game calendar follows the real wall clock. These anchors keep `day` continuous across breaks. */
export interface ClockSave {
  /** Game day number that was current on real calendar date `anchorDate`. */
  anchorDay: number;
  /** Local calendar date index (days since 1970-01-01, local time) matching `anchorDay`. */
  anchorDate: number;
  /** Real wall-clock ms when the game was last saved / left. */
  lastSeenAt: number;
  /** Game day at that moment. */
  lastSeenDay: number;
  /** Last game day the player rested in the Sanctum (cultist chores pay out once per day). */
  restDay: number;
}

export interface RosterSave {
  /** Pickman pieces authenticated by Armitage / ids of forgeries Armitage has refused. */
  appraised: string[];
  refused: string[];
  /** Lavinia's collected songs and the last day you caught his evening set. */
  tracks: string[];
  setDay: number;
  /** Keziah's celestial lessons learned (0..3) and the last special night one was taught. */
  lessons: number;
  lessonNight: number;
  /** Stitch-Sisters: visits where Waite spoke to you, outfit worn, and Sanctum finishes owned / applied. */
  selene: number;
  seleneDay: number;
  worn: { cloak: string; hat: string; top: string; accessory: string };
  finishesOwned: string[];
  finish: { floor: string; wall: string };
  /** Wilbur & Whate / Tillinghast / Wilcox: purchases made today (day -> shop stock keys bought). */
  boughtDay: number;
  bought: string[];
  /** Species the player has commissioned mounts of. */
  commissioned: string[];
  /** Bait loaded: boost and casts left. */
  bait: { boost: number; casts: number };
  /** The Hollow Wisp: night number of the event, motes gathered (0..4), and the choice made. */
  wisp: { night: number; got: number[]; choice: '' | 'new' | 'unsettling' };
  /** Armitage tangents heard (for the Ledger tally) and Obediah Marsh tithe instalments paid. */
  tangents: number;
  instalments: number;
}
