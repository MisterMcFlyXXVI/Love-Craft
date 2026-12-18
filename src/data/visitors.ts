import { SAPLING_PRICE } from './orchard';
import type { NpcDef, SaveState, TideLevel, WeatherKind } from '../types';
import { ATELIER_SPOT, atelierBuilt, visitorUnlocked, type GateState } from './unlocks';
import type { Archetype } from './villagers';
import { wispNight } from './roster';
import { nice, shopPrice } from './economy';
import { ITEMS } from './catalog';

/**
 * Rotating visitors. Presence is a pure function of (day, minute): they arrive, stay for a window, and leave.
 *  - Pickman   Curio / Oddities Trader      every 4th day (day%4==1), 08:00-18:00
 *  - Johansen         Castaway, Lost-Relic quest   every 6th day (day%6==3), 07:00-19:00, until his quest is finished
 *  - The Lamplighter Night / Tide visitor        every 3rd night (day%3==2), 18:00-05:00
 * Pass 6 specialists:
 *  - Wilbur & Whate      Bailiff Twins / Tide-Clerks    every 5th day (day%5==2), 09:00-17:00
 *  - Asenath & Waite Stitch-Sisters (garments)       every 7th day (day%7==4), 10:00-18:00
 *  - The Delapore rugs / wallpaper / floorboards every 9th day (day%9==5), 09:00-19:00
 *  - Tillinghast the Chitin-Artist (critters 1.5x)           day%6==5, 08:00-20:00
 *  - Brine-Caller Wilcox (fish 1.5x)                   day%6==0, 08:00-20:00
 *  - The Hollow Wisp  nocturnal event                every 7th night (night%7==6), 21:00-04:00, until you choose
 */
export type VisitorId = 'quillon' | 'marrow' | 'lamplighter' | 'pip_pym' | 'maren_selene' | 'salt_draper' | 'vex' | 'orin' | 'wisp';

export interface VisitorDef extends NpcDef {
  role: string;
  archetype: Archetype;
  arrivalHint: string;
  /** Where they stand (tile centre, peninsula). */
  spot: { x: number; z: number };
  look: { coat: string; hat?: string; hatColor?: string; extra?: string };
  /** Pass 6: a second body standing beside the first (twins / sisters). */
  twin?: { coat: string; hat?: string; hatColor?: string; extra?: string };
  /** Pass 6: market stall drawn behind the visitor. */
  stall?: 'wares' | 'cloth' | 'rugs' | 'bugs' | 'fish';
  /** Pass 6: what the Ledger and nameplates call them. */
  group?: string;
}

const base = { portraitUrl: '', homeLocation: 'peninsula' as const, wantItemId: 'driftwood', rewardTeeth: 0, rewardPearls: 0, rewardDevotion: 0 };

export const VISITORS: VisitorDef[] = [
  {
    ...base, id: 'quillon', name: 'Pickman', title: 'Curio & Oddities Trader', role: 'Curio Trader', archetype: 'theatrical',
    tx: 19, ty: 50, voicePitch: 240, voiceTimbre: 'crisp',
    wantText: 'Step right up, step right down! Oddities, anomalies, heirlooms of no one in particular!',
    arrivalHint: 'Arrives every 4th day at 08:00 and packs up at 18:00.', spot: { x: 19.5, z: 50.5 },
    look: { coat: '#7a3d52', hat: 'top', hatColor: '#2a1f2d', extra: 'trim' },
  },
  {
    ...base, id: 'marrow', name: 'Johansen', title: 'Castaway of the Long Water', role: 'Castaway', archetype: 'stoic',
    tx: 15, ty: 57, voicePitch: 120, voiceTimbre: 'dry',
    wantText: 'The sea gave me back. It kept three things. I would like them returned.',
    arrivalHint: 'Washes ashore every 6th day (until the three keepsakes are found).', spot: { x: 15.5, z: 57.5 },
    look: { coat: '#5c6a70', hat: 'beanie', hatColor: '#3a4650', extra: 'beard' },
  },
  {
    ...base, id: 'lamplighter', name: 'Kuranes', title: 'The Dreamlands Lamplighter', role: 'Night Visitor', archetype: 'protective',
    tx: 11, ty: 49, voicePitch: 160, voiceTimbre: 'choral',
    wantText: 'Every light on this shore is spoken for. Sit, Groundskeeper. I will mind the dark.',
    arrivalHint: 'Walks the shore every 3rd night, 18:00 to 05:00.', spot: { x: 11.5, z: 49.5 },
    look: { coat: '#2f3f58', hat: 'cap', hatColor: '#c9a24a' },
  },
  {
    ...base, id: 'pip_pym', name: 'Wilbur & Whate', title: 'Bailiff Twins, Tide-Clerks', role: 'Twin Shopkeepers', archetype: 'earnest',
    tx: 13, ty: 53, voicePitch: 330, voiceTimbre: 'crisp',
    wantText: 'Wilbur: Welcome to the Tide-Clerks! Whate: ...to the Tide-Clerks! Wilbur: We have a rotating daily inventory. Whate: Of unrelated things!',
    arrivalHint: 'Set up their stall every 5th day, 09:00 to 17:00.', spot: { x: 13.5, z: 53.5 },
    look: { coat: '#c9722a', hat: 'cap', hatColor: '#3f4f6a', extra: 'trim' }, twin: { coat: '#2a8a8a', hat: 'cap', hatColor: '#c9722a', extra: 'trim' }, stall: 'wares', group: 'twins',
  },
  {
    ...base, id: 'maren_selene', name: 'Asenath & Waite', title: 'The Stitch-Sisters', role: 'Tailors (Garments)', archetype: 'refined',
    tx: 16, ty: 54, voicePitch: 260, voiceTimbre: 'choral',
    wantText: 'Asenath: Cloaks! Slickers! Hoods! Everything for the discerning haunted. Waite: ...',
    arrivalHint: 'Open their stall every 7th day, 10:00 to 18:00. Waite warms up the more you visit.', spot: { x: 16.5, z: 54.5 },
    look: { coat: '#a8447a', hat: 'beanie', hatColor: '#f0d0e0', extra: 'trim' }, twin: { coat: '#3d3a5c', hat: 'pointed', hatColor: '#1e2038' }, stall: 'cloth', group: 'sisters',
  },
  {
    ...base, id: 'salt_draper', name: 'The Delapore', title: 'Weaver of Rugs & Walls', role: 'Rug & Wallpaper Peddler', archetype: 'stoic',
    tx: 27, ty: 47, voicePitch: 150, voiceTimbre: 'sub',
    wantText: 'Rugs. Papers. Boards. All woven from the wet side of the loom. Which room do you want to feel looked at in?',
    arrivalHint: 'Unrolls a rug stall every 9th day, 09:00 to 19:00.', spot: { x: 27.5, z: 47.5 },
    look: { coat: '#6e7f8a', hat: 'pointed', hatColor: '#8a8f86', extra: 'beard' }, stall: 'rugs',
  },
  {
    ...base, id: 'vex', name: 'Tillinghast the Chitin-Artist', title: 'Net-Sworn Naturalist', role: 'Critter Buyer (x1.5)', archetype: 'theatrical',
    tx: 24, ty: 49, voicePitch: 380, voiceTimbre: 'raspy',
    wantText: 'Legs! Wings! Carapace! Bring me what you netted, and I shall pay one and a half times what the sea thinks it worth!',
    arrivalHint: 'Pitches a bug tent every 6th day (days 5, 11, 17...), 08:00 to 20:00.', spot: { x: 24.5, z: 49.5 },
    look: { coat: '#6a8a2e', hat: 'beanie', hatColor: '#d9b64a', extra: 'glasses' }, stall: 'bugs',
  },
  {
    ...base, id: 'orin', name: 'Brine-Caller Wilcox', title: 'Fisher of the Long Reef', role: 'Fish Buyer (x1.5)', archetype: 'laidback',
    tx: 19, ty: 57, voicePitch: 130, voiceTimbre: 'dry',
    wantText: 'Hook, line and sinker, friend. Show me your catch and I pay one and a half times the dock rate. The sea owes me.',
    arrivalHint: 'Rows in every 6th day (days 6, 12, 18...), 08:00 to 20:00.', spot: { x: 19.5, z: 57.5 },
    look: { coat: '#2a5a7a', hat: 'cap', hatColor: '#d6a82e', extra: 'beard' }, stall: 'fish',
  },
  {
    ...base, id: 'wisp', name: 'The Hollow Wisp', title: 'Keeper of Lost Motes', role: 'Night Spirit', archetype: 'protective',
    tx: 25, ty: 44, voicePitch: 520, voiceTimbre: 'choral',
    wantText: 'Five of us were scattered. Gather the motes, and I will give you something.',
    arrivalHint: 'Drifts in every 7th night (night 6, 13...), 21:00 to 04:00. Gather its 5 scattered Soul-Motes.', spot: { x: 25.5, z: 44.5 },
    look: { coat: '#cfe8ff', extra: 'wisp' },
  },
];

export const VISITOR_BY_ID: Record<string, VisitorDef> = Object.fromEntries(VISITORS.map((v) => [v.id, v]));

// ---------------------------------------------------------------- weather & tide reactions (pure, never saved)
export type VisitorStance = 'open' | 'brisk' | 'hunkered';
export interface VisitorReaction { stance: VisitorStance; line: string }
const VISITOR_WEATHER: Record<string, Record<WeatherKind, string>> = {
  quillon: { clear: 'Clear skies! Ideal for selling things that do not exist.', fog: 'Fog! It makes the forgeries mysterious.', rain: 'Rain! I have moved the velvet. Buy faster.', storm: 'A Storm Tide! The stall is closed in spirit, not in fact.' },
  marrow: { clear: 'The sea is calm. I do not trust calm.', fog: 'Fog. I know this fog from the wrong side of the water.', rain: 'Rain on the wreck. It sounds like the old deck.', storm: 'The Storm Tide. Stay back from the strand, friend.' },
  lamplighter: { clear: 'A clear night. I will keep the lamps trim.', fog: 'Fog by the shore. Keep a lantern close.', rain: 'Rain on the wicks. I have them under my coat.', storm: 'The squall is here. Walk inside my ring of light.' },
  pip_pym: { clear: 'Wilbur: Fine weather for a full till! Whate: ...fine weather.', fog: 'Wilbur: Fog is good for business! Whate: ...whose?', rain: 'Wilbur: The awning leaks only on my side! Whate: ...side.', storm: 'Wilbur: The stall holds! Whate: ...barely.' },
  maren_selene: { clear: 'Asenath: Sun for the silk! Waite: ...', fog: 'Asenath: Fog makes the cloth look haunted. Waite: ...it is.', rain: 'Asenath: Rain! Buy a slicker; we have accepted fate.', storm: 'Asenath: The wind is stealing the patterns! Waite: ...good.' },
  salt_draper: { clear: 'The colours show true in clear light.', fog: 'Fog softens the weave. I do not bind it.', rain: 'Damp wool. It will remember the rain.', storm: 'The storm pulls at every rug. Let it tug.' },
  vex: { clear: 'A clear day! The beetles are out in force!', fog: 'Fog brings the moths down. Excellent!', rain: 'Rain! The crawlers come up to drink!', storm: 'Storm! The tent flaps like a trapped wing!' },
  orin: { clear: 'Clear water, friend. The fish can see my hook.', fog: 'Fog on the reef. The fish hear better than they see.', rain: 'Rain on the dock. The fish do not mind. I mind.', storm: 'Storm surf! Stay off the pier; the sea is asking for names.' },
  wisp: { clear: 'The dark is still thin. Not yet.', fog: 'Fog is only the world forgetting its own edges.', rain: 'Rain writes on the water in a language I almost know.', storm: 'The squall scatters the rest of us. I wait.' },
};
const VISITOR_TIDE: Record<string, Record<TideLevel, string>> = {
  quillon: { low: 'Low tide! All the best wreckage comes in.', rising: 'The tide is rising; prices are not.', high: 'High water. The good stuff is still out at sea.', falling: 'The ebb is here! I can smell the salvage.' },
  marrow: { low: 'Low tide. The bones of the old landing show.', rising: 'Rising water. It sounds like the night we sank.', high: 'High tide. The sea is standing over me.', falling: 'Falling. Things come back when the sea lets them.' },
  lamplighter: { low: 'Low tide. My lamp ring holds the dark off the sand.', rising: 'Rising water. I will walk the lamps again.', high: 'High tide. Worse things reach the shore at high water.', falling: 'Ebb tide. The shoreline is giving back again.' },
  pip_pym: { low: 'Wilbur: Low tide stock! Whate: ...same stock.', rising: 'Wilbur: Tide rising! Whate: ...prices rising? Wilbur: No.', high: 'Wilbur: High tide, the crates are up the steps! Whate: ...as are we.', falling: 'Wilbur: Ebb tide! New crates! Whate: ...the same crates.' },
  maren_selene: { low: 'Asenath: Low tide, the weeds are easy to gather! Waite: ...', rising: 'Asenath: The water is climbing the posts. Waite: ...hang the cloth higher.', high: 'Asenath: High tide! Close the awning side. Waite: ...yes.', falling: 'Asenath: Ebb tide, and the dye is coming off the rocks. Waite: ...lovely.' },
  salt_draper: { low: 'The low sun, the low tide. Colours like that.', rising: 'Rising tide. The water pulls the dyes.', high: 'High tide. The loom knocks to the rhythm of it.', falling: 'The ebb leaves the good kelp on the line.' },
  vex: { low: 'Low tide! The rock pools are a hunting party!', rising: 'Rising tide! The shore is emptying out!', high: 'High tide! The critters have gone to bed!', falling: 'Falling tide! The little things come back!' },
  orin: { low: 'Low tide! The pools are full of little fish.', rising: 'Rising water, friend. The surf is waking.', high: 'High water. The big ones are in close.', falling: 'The ebb takes them out. I will follow.' },
  wisp: { low: 'Low water. The shore is empty and honest.', rising: 'The water rises. Some of us wash upward.', high: 'High water. The deep is nearer than it seems.', falling: 'The ebb carries the lost things back.' },
};
/** How a visitor reads the sky and the tide right now: a stance for posing and a line for dialogue. */
export function visitorReaction(id: string, weather: WeatherKind, tide: TideLevel): VisitorReaction {
  const weatherLine = VISITOR_WEATHER[id]?.[weather] ?? 'The weather has turned.';
  const tideLine = VISITOR_TIDE[id]?.[tide] ?? '';
  const stance: VisitorStance = weather === 'storm' ? 'hunkered' : weather === 'clear' ? 'open' : 'brisk';
  return { stance, line: `${weatherLine} ${tideLine}`.trim() };
}

export interface VisitorProgress { step: number; lastTrade: number; lastService: number }
export const emptyProgress = (): VisitorProgress => ({ step: 0, lastTrade: -1, lastService: -1 });
export const progressOf = (s: Pick<SaveState, 'visitors'>, id: string): VisitorProgress => s.visitors[id] ?? emptyProgress();

export function isVisitorHere(state: Pick<SaveState, 'day' | 'visitors'> & { roster?: SaveState['roster'] } & GateState, id: string, minute: number): boolean {
  if (!visitorUnlocked(state, id)) return false;
  const d = state.day;
  // Pass 12: once the Atelier stands, the Stitch-Sisters keep shop there every day
  if (id === 'maren_selene' && atelierBuilt(state)) return minute >= 540 && minute < 1140;
  switch (id) {
    case 'pip_pym': return d % 5 === 2 && minute >= 540 && minute < 1020;
    case 'maren_selene': return d % 7 === 4 && minute >= 600 && minute < 1080;
    case 'salt_draper': return d % 9 === 5 && minute >= 540 && minute < 1140;
    case 'vex': return d % 6 === 5 && minute >= 480 && minute < 1200;
    case 'orin': return d % 6 === 0 && minute >= 480 && minute < 1200;
    case 'wisp': {
      const n = wispNight(d, minute);
      if (n < 0) return false;
      const w = state.roster?.wisp;
      return !(w && w.night === n && w.choice !== '');
    }
    case 'quillon': return d % 4 === 1 && minute >= 480 && minute < 1080;
    case 'marrow': return d % 6 === 3 && minute >= 420 && minute < 1140 && progressOf(state, "marrow").step < MARROW_STEPS_LEN;
    case 'lamplighter': {
      const nightDay = minute < 300 ? d - 1 : d;
      return nightDay % 3 === 2 && (minute >= 1080 || minute < 300);
    }
    default: return false;
  }
}
export const visitorsPresent = (s: Pick<SaveState, 'day' | 'visitors'> & { roster?: SaveState['roster'] }, minute: number): VisitorDef[] => VISITORS.filter((v) => isVisitorHere(s, v.id, minute));

/** Days until a visitor next arrives (0 = here today / tonight). */
export function daysUntil(s: Pick<SaveState, 'day' | 'visitors'> & GateState, id: string): number {
  for (let i = 0; i < 13; i++) {
    const day = s.day + i;
    const probe = { ...s, day, visitors: s.visitors };
    const m = id === 'lamplighter' ? 1200 : id === 'wisp' ? 1320 : 700;
    if (isVisitorHere(probe, id, m)) return i;
  }
  return 99;
}

/** Where a visitor stands: the Stitch-Sisters move to their Atelier plot once it is built. */
export function visitorSpotFor(v: { id: string; spot: { x: number; z: number } }, s: GateState): { x: number; z: number } {
  return v.id === 'maren_selene' && atelierBuilt(s) ? ATELIER_SPOT : v.spot;
}

// ---------------------------------------------------------------- Pickman's stock (4 rotating oddities per visit)
export const CURIO_POOL: Array<{ id: string; price: number }> = [
  { id: 'ocular_lens', price: 44 }, { id: 'blight_sap', price: 28 }, { id: 'ancient_coin', price: 46 }, { id: 'brass_scrap', price: 26 },
  { id: 'hagfish_slime', price: 24 }, { id: 'pearl_oyster', price: 34 }, { id: 'void_egg', price: 38 }, { id: 'whalebone', price: 22 },
];
export function curioStock(day: number): Array<{ id: string; price: number }> {
  const out: Array<{ id: string; price: number }> = [];
  for (let i = 0; i < CURIO_POOL.length && out.length < 4; i++) {
    const c = CURIO_POOL[(i * 3 + day) % CURIO_POOL.length];
    // Bell-scale price; never below 3x what Pickman (2x) or the Tithe would pay back for it, so buy-and-sell is never a loop
    if (!out.some((o) => o.id === c.id)) out.push({ id: c.id, price: Math.max(shopPrice(c.price), nice((ITEMS[c.id]?.valueTeeth ?? 0) * 3)) });
  }
  if (day % 2 === 0) out.push({ id: 'sapling_veil_pomegranate', price: SAPLING_PRICE.exotic });
  return out;
}
/** Pickman pays double Teeth for relics and ancient coins. */
export const CURIO_BUYS = ['rusted_relic', 'ancient_coin', 'pearl_oyster'];

// ---------------------------------------------------------------- Johansen: three keepsakes, then he leaves for good
export interface QuestStep { title: string; ask: string; need: Array<[string, number]>; thanks: string; teeth: number; pearls: number; devotion: number; items?: Array<[string, number]>; blueprint?: string }
export const MARROW_STEPS: QuestStep[] = [
  { title: 'The Sextant', ask: 'My sextant sank off the east shoal. Salvage me a relic and some glass to rebuild its lens.', need: [['rusted_relic', 1], ['sea_glass', 2]], thanks: 'It points at nothing, which is where I was going. Thank you.', teeth: 30, pearls: 1, devotion: 6 },
  { title: 'The Ship\'s Bell', ask: 'The bell rang the night we went down. Bring whalebone and brass and I will cast it again.', need: [['whalebone', 2], ['brass_scrap', 2]], thanks: 'Listen. It rings in the right key now. The sea can no longer call me by it.', teeth: 40, pearls: 1, devotion: 8, items: [['brass_scrap', 2]] },
  { title: 'The Logbook', ask: 'The logbook is under the grotto cliff in Area 2. Dig for a pearl and a coin: I wrote my name on both.', need: [['pearl_oyster', 2], ['ancient_coin', 1]], thanks: 'My name is back where it belongs. Take these plans. A crossing helped me once.', teeth: 60, pearls: 3, devotion: 14, blueprint: 'vaulting_pole' },
];
for (const st of MARROW_STEPS) st.teeth = shopPrice(st.teeth); // Pass 11: Bell scale
const MARROW_STEPS_LEN = MARROW_STEPS.length;
export { MARROW_STEPS_LEN };

// ---------------------------------------------------------------- Lamplighter: a once-per-visit service
export const LAMPLIGHTER_WARD = { dread: -22, sanity: 10, devotion: 2 };
