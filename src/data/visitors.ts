import type { NpcDef, SaveState } from '../types';
import type { Archetype } from './villagers';

/**
 * Rotating visitors. Presence is a pure function of (day, minute): they arrive, stay for a window, and leave.
 *  - Quillon Vane   Curio / Oddities Trader      every 4th day (day%4==1), 08:00-18:00
 *  - Marrow         Castaway, Lost-Relic quest   every 6th day (day%6==3), 07:00-19:00, until his quest is finished
 *  - The Lamplighter Night / Tide visitor        every 3rd night (day%3==2), 18:00-05:00
 */
export type VisitorId = 'quillon' | 'marrow' | 'lamplighter';

export interface VisitorDef extends NpcDef {
  role: string;
  archetype: Archetype;
  arrivalHint: string;
  /** Where they stand (tile centre, peninsula). */
  spot: { x: number; z: number };
  look: { coat: string; hat?: string; hatColor?: string; extra?: string };
}

const base = { portraitUrl: '', homeLocation: 'peninsula' as const, wantItemId: 'driftwood', rewardTeeth: 0, rewardPearls: 0, rewardDevotion: 0 };

export const VISITORS: VisitorDef[] = [
  {
    ...base, id: 'quillon', name: 'Quillon Vane', title: 'Curio & Oddities Trader', role: 'Curio Trader', archetype: 'theatrical',
    tx: 19, ty: 15, voicePitch: 240, voiceTimbre: 'crisp',
    wantText: 'Step right up, step right down! Oddities, anomalies, heirlooms of no one in particular!',
    arrivalHint: 'Arrives every 4th day at 08:00 and packs up at 18:00.', spot: { x: 19.5, z: 15.5 },
    look: { coat: '#7a3d52', hat: 'top', hatColor: '#2a1f2d', extra: 'trim' },
  },
  {
    ...base, id: 'marrow', name: 'Marrow', title: 'Castaway of the Long Water', role: 'Castaway', archetype: 'stoic',
    tx: 20, ty: 21, voicePitch: 120, voiceTimbre: 'dry',
    wantText: 'The sea gave me back. It kept three things. I would like them returned.',
    arrivalHint: 'Washes ashore every 6th day (until the three keepsakes are found).', spot: { x: 20.5, z: 21.5 },
    look: { coat: '#5c6a70', hat: 'beanie', hatColor: '#3a4650', extra: 'beard' },
  },
  {
    ...base, id: 'lamplighter', name: 'The Lamplighter', title: 'Tide-Watch Caretaker', role: 'Night Visitor', archetype: 'protective',
    tx: 12, ty: 14, voicePitch: 160, voiceTimbre: 'choral',
    wantText: 'Every light on this shore is spoken for. Sit, Groundskeeper. I will mind the dark.',
    arrivalHint: 'Walks the shore every 3rd night, 18:00 to 05:00.', spot: { x: 12.5, z: 14.5 },
    look: { coat: '#2f3f58', hat: 'cap', hatColor: '#c9a24a' },
  },
];

export const VISITOR_BY_ID: Record<string, VisitorDef> = Object.fromEntries(VISITORS.map((v) => [v.id, v]));

export interface VisitorProgress { step: number; lastTrade: number; lastService: number }
export const emptyProgress = (): VisitorProgress => ({ step: 0, lastTrade: -1, lastService: -1 });
export const progressOf = (s: Pick<SaveState, 'visitors'>, id: string): VisitorProgress => s.visitors[id] ?? emptyProgress();

export function isVisitorHere(state: Pick<SaveState, 'day' | 'visitors'>, id: string, minute: number): boolean {
  const d = state.day;
  switch (id) {
    case 'quillon': return d % 4 === 1 && minute >= 480 && minute < 1080;
    case 'marrow': return d % 6 === 3 && minute >= 420 && minute < 1140 && progressOf(state, "marrow").step < MARROW_STEPS_LEN;
    case 'lamplighter': {
      const nightDay = minute < 300 ? d - 1 : d;
      return nightDay % 3 === 2 && (minute >= 1080 || minute < 300);
    }
    default: return false;
  }
}
export const visitorsPresent = (s: Pick<SaveState, 'day' | 'visitors'>, minute: number): VisitorDef[] => VISITORS.filter((v) => isVisitorHere(s, v.id, minute));

/** Days until a visitor next arrives (0 = here today / tonight). */
export function daysUntil(s: Pick<SaveState, 'day' | 'visitors'>, id: string): number {
  for (let i = 0; i < 13; i++) {
    const day = s.day + i;
    const probe = { day, visitors: s.visitors };
    const m = id === 'lamplighter' ? 1200 : 700;
    if (isVisitorHere(probe, id, m)) return i;
  }
  return 99;
}

// ---------------------------------------------------------------- Quillon's stock (4 rotating oddities per visit)
export const CURIO_POOL: Array<{ id: string; price: number }> = [
  { id: 'ocular_lens', price: 44 }, { id: 'blight_sap', price: 28 }, { id: 'ancient_coin', price: 46 }, { id: 'brass_scrap', price: 26 },
  { id: 'hagfish_slime', price: 24 }, { id: 'pearl_oyster', price: 34 }, { id: 'void_egg', price: 38 }, { id: 'whalebone', price: 22 },
];
export function curioStock(day: number): Array<{ id: string; price: number }> {
  const out: Array<{ id: string; price: number }> = [];
  for (let i = 0; i < CURIO_POOL.length && out.length < 4; i++) {
    const c = CURIO_POOL[(i * 3 + day) % CURIO_POOL.length];
    if (!out.some((o) => o.id === c.id)) out.push(c);
  }
  return out;
}
/** Quillon pays double Teeth for relics and ancient coins. */
export const CURIO_BUYS = ['rusted_relic', 'ancient_coin', 'pearl_oyster'];

// ---------------------------------------------------------------- Marrow: three keepsakes, then he leaves for good
export interface QuestStep { title: string; ask: string; need: Array<[string, number]>; thanks: string; teeth: number; pearls: number; devotion: number; items?: Array<[string, number]>; blueprint?: string }
export const MARROW_STEPS: QuestStep[] = [
  { title: 'The Sextant', ask: 'My sextant sank off the east shoal. Salvage me a relic and some glass to rebuild its lens.', need: [['rusted_relic', 1], ['sea_glass', 2]], thanks: 'It points at nothing, which is where I was going. Thank you.', teeth: 30, pearls: 1, devotion: 6 },
  { title: 'The Ship\'s Bell', ask: 'The bell rang the night we went down. Bring whalebone and brass and I will cast it again.', need: [['whalebone', 2], ['brass_scrap', 2]], thanks: 'Listen. It rings in the right key now. The sea can no longer call me by it.', teeth: 40, pearls: 1, devotion: 8, items: [['brass_scrap', 2]] },
  { title: 'The Logbook', ask: 'The logbook is under the Grotto Shoal. Dig for a pearl and a coin: I wrote my name on both.', need: [['pearl_oyster', 2], ['ancient_coin', 1]], thanks: 'My name is back where it belongs. Take these plans. A crossing helped me once.', teeth: 60, pearls: 3, devotion: 14, blueprint: 'vaulting_pole' },
];
const MARROW_STEPS_LEN = MARROW_STEPS.length;
export { MARROW_STEPS_LEN };

// ---------------------------------------------------------------- Lamplighter: a once-per-visit service
export const LAMPLIGHTER_WARD = { dread: -22, sanity: 10, devotion: 2 };
