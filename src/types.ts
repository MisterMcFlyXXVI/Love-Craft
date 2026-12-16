export type TimePhase = 'dawn' | 'afternoon' | 'dusk' | 'witching';
export type TideLevel = 'low' | 'rising' | 'high';
export type ToolId = 'hand' | 'net' | 'rod' | 'lantern';
export type SceneLocation = 'peninsula' | 'sanctum' | 'reliquary';
export type ItemCategory = 'forage' | 'fish' | 'bug' | 'relic' | 'crafted';

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  description: string;
  rarity: 'common' | 'uncommon' | 'eldritch';
  museumWing?: 'ichthyology' | 'entomology' | 'lithic';
  placeable?: boolean;
  spriteKey?: string;
  animatedFrames?: number;
  devotionBonus?: number;
  valueTeeth: number;
  valuePearls: number;
  color: string;
}

export interface RecipeDef {
  id: string;
  resultId: string;
  name: string;
  ingredients: Array<{ itemId: string; qty: number }>;
  devotionReq: number;
  description: string;
}

export interface PlacedProp {
  uid: string;
  itemId: string;
  location: 'peninsula' | 'sanctum';
  tx: number;
  ty: number;
  rotation: 0 | 1 | 2 | 3;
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

export interface FishingState {
  active: boolean;
  phase: 'casting' | 'waiting' | 'biting' | 'reeling';
  bobX: number;
  bobY: number;
  waitTimer: number;
  biteTimer: number;
  tension: number;
  progress: number;
  targetFishId: string;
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
  inclineUnlocked: boolean;
  location: SceneLocation;
  playerX: number;
  playerY: number;
  activeTool: ToolId;
  inventory: Record<string, number>;
  donations: string[]; // itemIds donated to Reliquary
  placedProps: PlacedProp[];
  npcs: Record<string, NpcRuntime>;
  muted: boolean;
}
