import { shopPrice } from './economy';
import type { SaveState } from '../types';

/**
 * Pass 4: ACNH-style villager depth. Everything here is pure data + pure functions of (save, day, minute) so the
 * renderer (idle hobbies), dialogue (moods, gifts, errands) and ledger UI all agree without extra save fields.
 */

export type Archetype = 'laidback' | 'gruff' | 'earnest' | 'stoic' | 'refined' | 'theatrical' | 'protective';
export type Mood = 'content' | 'dreamy' | 'restless' | 'fervent' | 'uneasy';
export type HobbyKind = 'gaze' | 'tend' | 'hum' | 'patrol' | 'rest' | 'study';

export const ARCHETYPE_LABEL: Record<Archetype, string> = {
  laidback: 'Laid-back / fog-dazed', gruff: 'Gruff / warden', earnest: 'Earnest / zealous', stoic: 'Stoic / tide-worn',
  refined: 'Refined / curious', theatrical: 'Theatrical / cantor', protective: 'Protective / caretaker',
};
export const MOOD_LABEL: Record<Mood, string> = { content: 'Content', dreamy: 'Dreamy', restless: 'Restless', fervent: 'Fervent', uneasy: 'Uneasy' };
export const HOBBY_LABEL: Record<HobbyKind, string> = {
  gaze: 'gazing at the water', tend: 'tending something small', hum: 'humming to the tide', patrol: 'making rounds', rest: 'resting', study: 'studying the brine',
};

/** One scheduled idle activity: minutes-of-day window, offset from home tile (in tiles) and facing. */
export interface HobbyWindow { kind: HobbyKind; from: number; to: number; dx: number; dz: number; face: number }
export interface ErrandTemplate { text: string; pool: string[]; qty: [number, number]; teeth: number; pearls?: number; extra?: Array<[string, number]> }
export interface Profile {
  id: string; archetype: Archetype;
  hobbies: HobbyWindow[];
  loves: string[]; likes: string[]; dislikes: string[];
  /** Fallback categories that read as "liked" (fish / bug / forage / relic / crafted / material). */
  likeCats: string[];
  errands: ErrandTemplate[];
  /** Tone lines. {n} = errand item. Dread bands: low < 35, mid < 70, high. */
  lines: Record<'low' | 'mid' | 'high', string>;
  moodLines: Partial<Record<Mood, string>>;
  react: Record<'loved' | 'liked' | 'neutral' | 'disliked', string>;
}

const H = (kind: HobbyKind, from: number, to: number, dx: number, dz: number, face = 1.57): HobbyWindow => ({ kind, from, to, dx, dz, face });

export const PROFILES: Record<string, Profile> = {
  barnaby: {
    id: 'barnaby', archetype: 'laidback',
    hobbies: [H('rest', 1320, 1440, 0, 0), H('rest', 0, 300, 0, 0), H('gaze', 300, 660, 1, 1, 1.57), H('hum', 660, 960, 0, 1, 1.57), H('patrol', 960, 1320, -1, 1, 0)],
    loves: ['codling', 'brine_tonic'], likes: ['sea_glass', 'driftwood', 'clam'], dislikes: ['ocular_lens', 'blight_sap'], likeCats: ['fish'],
    errands: [
      { text: 'The lamp oil is mostly fog by now. Could you fetch {n}? No rush. Rush is for tides.', pool: ['driftwood', 'sea_glass', 'timber'], qty: [2, 3], teeth: 14 },
      { text: 'My nets are frayed and my head is full of wool. Bring me {n}, friend.', pool: ['codling', 'sand_lance', 'atlantic_mackerel'], qty: [1, 2], teeth: 16, pearls: 0 },
    ],
    lines: { low: 'Ahh, Groundskeeper. The fog is soft today. I think I slept. Maybe.', mid: 'The light keeps turning on its own. I just... let it.', high: 'I counted the stairs again. There was one more. There is always one more.' },
    moodLines: { dreamy: 'Hm? Oh. I was listening to the lamp hum.', restless: 'Haven\'t slept. Haven\'t blinked, maybe. Hard to say.', content: 'Good day for doing very little.', uneasy: 'Something is breathing under the lamp room, I think.', fervent: 'Even I feel it today: the tide wants us awake!' },
    react: { loved: 'Oh... oh, that is exactly what I wanted. Bless the brine.', liked: 'Mm. Warm of you. I will put it by the lamp.', neutral: 'Thanks. I will find a shelf for it. Eventually.', disliked: 'Ah. It is looking at me. Could you... take it back later?' },
  },
  vespera: {
    id: 'vespera', archetype: 'refined',
    hobbies: [H('tend', 480, 780, 0, 0, 0), H('study', 780, 1080, 0, 0.8, 3.14), H('patrol', 1080, 1320, 1, 0, 0), H('rest', 1320, 1440, 0, 0), H('rest', 0, 480, 0, 0)],
    loves: ['grave_moth', 'whisper_beetle', 'ocular_lens'], likes: ['shell_chitin', 'sea_glass', 'hagfish_slime', 'phosphor_centipede'], dislikes: ['driftwood', 'clam'], likeCats: ['bug'],
    errands: [
      { text: 'A specimen is half-pinned and I am out of {n}. Do be a dear.', pool: ['shell_chitin', 'hagfish_slime', 'sea_glass'], qty: [1, 2], teeth: 18 },
      { text: 'Something with too many legs would do beautifully: {n}, if you please.', pool: ['shore_crab', 'salt_scarab', 'phosphor_centipede'], qty: [1, 2], teeth: 20, extra: [['shell_chitin', 1]] },
    ],
    lines: { low: 'How delightful, a visitor. Mind the pins: they are all very rude when disturbed.', mid: 'I have noticed the moths arrange themselves into your initials. Charming, no?', high: 'The specimens have begun correcting my labels. I find I agree with them.' },
    moodLines: { dreamy: 'I was cataloguing a dream. It had thirty-one wings.', content: 'A tidy table, a quiet hour. Perfection.', restless: 'My hands will not stay still. Something wants stuffing.', fervent: 'The collection is ready to be seen! Everyone must see!', uneasy: 'There is one more jar on the shelf than I bought.' },
    react: { loved: 'Oh, exquisite. Do you know how rare? Oh, I could weep ink.', liked: 'Lovely. It will do very nicely in the display.', neutral: 'How thoughtful. I shall find a use. A label, at least.', disliked: 'Hm. Not to my taste. Gently: no.' },
  },
  gideon: {
    id: 'gideon', archetype: 'theatrical',
    hobbies: [H('hum', 420, 660, 0, 0.6, 1.57), H('gaze', 660, 840, 1, 1, 0), H('hum', 840, 1140, -1, 0, 3.14), H('hum', 1140, 1260, 0.4, 1.2, 1.57), H('rest', 1260, 1440, 0, 0), H('rest', 0, 420, 0, 0)],
    loves: ['sea_glass', 'lantern_eel', 'pearl_oyster'], likes: ['atlantic_mackerel', 'bluefish', 'whalebone', 'brine_tonic'], dislikes: ['rusted_relic', 'blight_sap'], likeCats: ['fish'],
    errands: [
      { text: 'Behold! My aria lacks only {n}! Bring it, and the tide shall weep with joy!', pool: ['sea_glass', 'whalebone', 'pearl_oyster'], qty: [1, 2], teeth: 16, pearls: 0 },
      { text: 'A fish for the finale, dear chorister of the shore: {n}!', pool: ['atlantic_mackerel', 'bluefish', 'winter_flounder'], qty: [1, 1], teeth: 18, pearls: 1 },
    ],
    lines: { low: 'Maestro of the surf! Come, come, the acoustics today are glorious!', mid: 'The tide changed key mid-verse. I changed with it. One must.', high: 'Do you hear the second voice? It sings beneath mine. It knows all the words.' },
    moodLines: { fervent: 'TODAY the whole shoreline shall be my choir!', dreamy: 'I hummed a note so low it left the sea.', content: 'La la la... ah, a perfect pitch at last.', restless: 'My gills tickle. Something is flat. EVERYTHING is flat!', uneasy: 'The waves are rehearsing without me.' },
    react: { loved: 'Bravo! BRAVO! A gift fit for the opera of drowned things!', liked: 'Marvellous! I will sing of it for weeks.', neutral: 'How kind! I shall give it a small, tasteful encore.', disliked: 'Ugh! Discordant! Take it from the stage!' },
  },
  mordecai: {
    id: 'mordecai', archetype: 'earnest',
    hobbies: [H('study', 420, 780, 1.4, 0.6, 3.14), H('tend', 780, 1080, -1.4, 0.6, 0), H('patrol', 1080, 1440, 0, 0.8, 1.57), H('study', 0, 420, 1.4, 0.6, 3.14)],
    loves: ['ancient_coin', 'rusted_relic', 'ocular_lens'], likes: ['pearl_oyster', 'whalebone', 'coelacanth'], dislikes: ['clam', 'driftwood'], likeCats: ['relic'],
    errands: [
      { text: 'The Reliquary is hungry for completeness. Today it asks for {n}.', pool: ['rusted_relic', 'whalebone', 'pearl_oyster'], qty: [1, 2], teeth: 20, pearls: 0 },
      { text: 'A specimen is incomplete without {n}. I will log your devotion!', pool: ['ancient_coin', 'ocular_lens', 'shell_chitin'], qty: [1, 1], teeth: 24, pearls: 1 },
    ],
    lines: { low: 'Groundskeeper! The brine preserves, the archive remembers. Welcome!', mid: 'Each specimen sings at night. I have started writing down the harmonies.', high: 'I am not the curator. I am the catalogue. The Reliquary is merely turning the pages.' },
    moodLines: { fervent: 'Today feels like a donation day. I can smell it in the brine!', content: 'All specimens present and (mostly) accounted for.', dreamy: 'I dreamt the museum had a basement. It does not. It does.', restless: 'A jar tipped over by itself. It was empty. It is not now.', uneasy: 'Someone is reading my notes at night.' },
    react: { loved: 'Magnificent! This will be catalogued with a gold nib!', liked: 'Splendid. Noted in the ledger, with praise.', neutral: 'Ah. A curiosity. I shall find it a number.', disliked: 'The archive declines. Politely. Firmly.' },
  },
  malakor: {
    id: 'malakor', archetype: 'gruff',
    hobbies: [H('patrol', 420, 840, -1.5, 0, 3.14), H('gaze', 840, 1140, 1.5, 0.5, 0), H('study', 1140, 1440, 0, 0, 1.57), H('study', 0, 420, 0, 0, 1.57)],
    loves: ['pearl_oyster', 'ancient_coin', 'brass_scrap'], likes: ['whalebone', 'rusted_relic', 'timber'], dislikes: ['clam', 'sea_glass'], likeCats: ['material'],
    errands: [
      { text: 'Interest accrues. Settle it in {n}. Do not haggle with me.', pool: ['whalebone', 'timber', 'brass_scrap'], qty: [2, 3], teeth: 22 },
      { text: 'A creditor of mine wants {n}. You owe me. Therefore, you fetch.', pool: ['rusted_relic', 'pearl_oyster', 'ancient_coin'], qty: [1, 1], teeth: 26, pearls: 1 },
    ],
    lines: { low: 'Hrm. You are on time. That is rare enough to be suspicious.', mid: 'The lease has more pages than I wrote. I do not remember the extra ones.', high: 'Everything on this land is already mine. Including your name. Sign anyway.' },
    moodLines: { content: 'Books balanced. Nobody dead. A good quarter.', restless: 'Footsteps in the vault. They are mine. They are not mine.', fervent: 'The tithe is due and I feel generous. Do not waste it.', dreamy: 'I was elsewhere. It was cold. Never mind where.', uneasy: 'The tide owes me an apology. It will not give one.' },
    react: { loved: '...Acceptable. More than acceptable. Do not tell anyone I said so.', liked: 'Hm. Useful. It goes in the vault.', neutral: 'It will be added to your account. Do not expect change.', disliked: 'You insult me with this. Take it. Out.' },
  },
};

// ---------------------------------------------------------------- deterministic helpers
const hash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };

/** Where a villager is idling (tile-space offsets from home) and what they are doing, for this minute of the day. */
export function hobbyAt(id: string, minute: number): HobbyWindow | null {
  const p = PROFILES[id];
  if (!p) return null;
  return p.hobbies.find((w) => minute >= w.from && minute < w.to) ?? null;
}

export function moodOf(state: Pick<SaveState, 'day' | 'dread' | 'npcs'>, id: string): Mood {
  const r = hash(`${id}:${state.day}`);
  const aff = state.npcs[id]?.affinity ?? 1;
  const dread = state.dread;
  if (dread >= 70 && r < 0.55) return 'uneasy';
  if (dread >= 45 && r < 0.3) return 'uneasy';
  if (aff >= 8 && r < 0.4) return 'fervent';
  const rest: Mood[] = ['content', 'dreamy', 'restless', 'content', 'fervent'];
  return rest[Math.floor(r * rest.length) % rest.length];
}

export const dreadBand = (dread: number): 'low' | 'mid' | 'high' => (dread < 35 ? 'low' : dread < 70 ? 'mid' : 'high');

/** Greeting for the dialogue box: archetype tone by Dread, mood colour, and a Devotion aside. */
export function greetingFor(state: Pick<SaveState, 'day' | 'dread' | 'devotion' | 'npcs'>, id: string): string {
  const p = PROFILES[id];
  if (!p) return '';
  const mood = moodOf(state, id);
  const base = p.lines[dreadBand(state.dread)];
  const mline = p.moodLines[mood] ?? '';
  const aff = state.npcs[id]?.affinity ?? 1;
  const warm = aff >= 10 ? ' (They smile like they mean it.)' : '';
  return `${base} ${mline}${warm}`.trim();
}

export type GiftLevel = 'loved' | 'liked' | 'neutral' | 'disliked';
export function giftLevel(id: string, itemId: string, category: string): GiftLevel {
  const p = PROFILES[id];
  if (!p) return 'neutral';
  if (p.loves.includes(itemId)) return 'loved';
  if (p.dislikes.includes(itemId)) return 'disliked';
  if (p.likes.includes(itemId) || p.likeCats.includes(category)) return 'liked';
  return 'neutral';
}
export const GIFT_AFFINITY: Record<GiftLevel, number> = { loved: 3, liked: 2, neutral: 1, disliked: -1 };

// ---------------------------------------------------------------- daily errands
export interface Errand { npcId: string; itemId: string; qty: number; text: string; teeth: number; pearls: number; extra: Array<[string, number]>; devotion: number }
/** Today's request for a villager: same answer all day, different every day. */
export function errandFor(state: Pick<SaveState, 'day'>, id: string, itemName: (id: string) => string): Errand | null {
  const p = PROFILES[id];
  if (!p) return null;
  const r1 = hash(`e1:${id}:${state.day}`), r2 = hash(`e2:${id}:${state.day}`), r3 = hash(`e3:${id}:${state.day}`);
  const t = p.errands[Math.floor(r1 * p.errands.length)];
  const itemId = t.pool[Math.floor(r2 * t.pool.length)];
  const qty = t.qty[0] + Math.floor(r3 * (t.qty[1] - t.qty[0] + 1));
  return { npcId: id, itemId, qty, text: t.text.replace('{n}', `${qty} ${itemName(itemId)}`), teeth: shopPrice(t.teeth), pearls: t.pearls ?? 0, extra: t.extra ?? [], devotion: 4 };
}

// ---------------------------------------------------------------- friendship milestones (blueprints, materials, keepsakes)
export interface Milestone { id: string; npcId: string; affinity: number; text: string; items?: Array<[string, number]>; blueprint?: string }
export const MILESTONES: Milestone[] = [
  { id: 'barnaby:5', npcId: 'barnaby', affinity: 5, text: 'Zadok presses a coil of rope into your hands.', items: [['timber', 2]] },
  { id: 'barnaby:10', npcId: 'barnaby', affinity: 10, text: 'Zadok unrolls a stained sheet: ladder plans. "You will need to see the bluffs."', blueprint: 'ladder' },
  { id: 'vespera:6', npcId: 'vespera', affinity: 6, text: 'Keziah slides a jar toward you: "A little something with a lot of eyes."', items: [['ocular_lens', 1]] },
  { id: 'vespera:11', npcId: 'vespera', affinity: 11, text: 'Keziah copies out a silk pattern in brown ink: the Whisper Net.', blueprint: 'whisper_net' },
  { id: 'gideon:6', npcId: 'gideon', affinity: 6, text: 'Lavinia hums a verse and presses a pearl oyster into your palm.', items: [['pearl_oyster', 1]] },
  { id: 'gideon:12', npcId: 'gideon', affinity: 12, text: 'Lavinia gives you a hand-lettered score: the tide-charts for the Vaulting Pole.', blueprint: 'vaulting_pole' },
  { id: 'mordecai:6', npcId: 'mordecai', affinity: 6, text: 'Armitage logs your devotion and hands over a spare coin.', items: [['ancient_coin', 1]] },
  { id: 'mordecai:11', npcId: 'mordecai', affinity: 11, text: 'Armitage produces a casting mould: the Grave-Iron blueprint.', blueprint: 'grave_shovel' },
  { id: 'malakor:6', npcId: 'malakor', affinity: 6, text: 'Obediah Marsh "forgives" part of your debt, in brass.', items: [['brass_scrap', 3]] },
  { id: 'malakor:12', npcId: 'malakor', affinity: 12, text: 'Obediah Marsh slides the Void-Edge forging across the desk. "Do not make me regret this."', blueprint: 'void_axe' },
];

/** Live idle position of a villager (tile space, centre of tile + hobby offset). `kind` drives the idle animation. */
export function spotOf(id: string, tx: number, ty: number, minute: number): { x: number; z: number; kind: HobbyKind | 'idle'; face: number } {
  const w = hobbyAt(id, minute);
  if (!w) return { x: tx + 0.5, z: ty + 0.5, kind: 'idle', face: 1.57 };
  let k = 1;
  if (w.kind === 'patrol') k = 0.5 + 0.5 * Math.sin(minute * 0.12);   // walks between home and the offset
  return { x: tx + 0.5 + w.dx * k, z: ty + 0.5 + w.dz * k, kind: w.kind, face: w.face };
}
