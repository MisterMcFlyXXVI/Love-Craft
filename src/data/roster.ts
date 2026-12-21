import { SAPLING_PRICE, TREE_SPECIES } from './orchard';
import { SPECIES_NOTES } from './curatorSpecies';
import { COSTS, fmtT, nice, shopPrice } from './economy';
import type { RosterSave, SaveState } from '../types';
import { ITEMS } from './catalog';
import { BUG_BY_ID, FISH_BY_ID } from './fishCatalog';
import { BUG_FORM, SEA_FORM } from './contentFauna';
import { EXHIBIT_BY_ID, exhibitOf } from './museum';
import { projectDone } from './projects';
import { FURN_IDS } from './furniture';
import { FINISHES } from './finishes';
import { genericPieceSvg } from './artGen';
import { GARMENTS, PIECES, pieceItemId, PIECE_BY_ID } from './rosterItems';
import { toolTier } from './toolCatalog';

/**
 * Pass 6 roster logic: pure functions of (save, day, minute). Shops, forgeries, Lavinia's evening sets,
 * Keziah's celestial nights, Armitage's tangents, Obediah Marsh's milestone plan, Sanctum finishes and the Wisp event.
 */

export function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}
const pick = <T>(arr: T[], key: string): T => arr[Math.floor(hash01(key) * arr.length) % arr.length];

export function defaultRoster(): RosterSave {
  return {
    appraised: [], refused: [], tracks: [], setDay: 0, lessons: 0, lessonNight: -1, selene: 0, seleneDay: -1,
    worn: { cloak: '', hat: '', top: '', accessory: '' }, finishesOwned: [], finish: { floor: '', wall: '' }, boughtDay: -1, bought: [], commissioned: [],
    bait: { boost: 1, casts: 0 }, wisp: { night: -1, got: [], choice: '' }, tangents: 0, instalments: 0,
  };
}
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
/** v6 -> v7 migration: every field has a default, anything malformed falls back. */
export function normalizeRoster(raw: unknown): RosterSave {
  const d = defaultRoster();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<RosterSave> & Record<string, any>;
  return {
    appraised: strs(r.appraised), refused: strs(r.refused), tracks: strs(r.tracks), setDay: num(r.setDay, 0), lessons: Math.max(0, Math.min(3, num(r.lessons, 0))), lessonNight: num(r.lessonNight, -1),
    selene: num(r.selene, 0), seleneDay: num(r.seleneDay, -1),
    worn: { cloak: typeof r.worn?.cloak === 'string' ? r.worn.cloak : '', hat: typeof r.worn?.hat === 'string' ? r.worn.hat : '', top: typeof r.worn?.top === 'string' ? r.worn.top : '', accessory: typeof r.worn?.accessory === 'string' ? r.worn.accessory : '' },
    finishesOwned: strs(r.finishesOwned), finish: { floor: typeof r.finish?.floor === 'string' ? r.finish.floor : '', wall: typeof r.finish?.wall === 'string' ? r.finish.wall : '' },
    boughtDay: num(r.boughtDay, -1), bought: strs(r.bought), commissioned: strs(r.commissioned),
    bait: { boost: num(r.bait?.boost, 1), casts: num(r.bait?.casts, 0) },
    wisp: { night: num(r.wisp?.night, -1), got: Array.isArray(r.wisp?.got) ? r.wisp.got.filter((x: unknown) => typeof x === 'number') : [], choice: r.wisp?.choice === 'new' || r.wisp?.choice === 'unsettling' ? r.wisp.choice : '' },
    tangents: num(r.tangents, 0), instalments: num(r.instalments, 0),
  };
}

// ================================================================ Pickman: genuine pieces and forgeries
export interface RareOffer { pieceId: string; fake: boolean; price: number; differs: boolean[] }
/** Three rare pieces per visit; about 45% are forgeries, and a forgery gets at least one mark wrong. Same day -> same stock. */
export function rareStock(day: number): RareOffer[] {
  const first = Math.floor(hash01(`rare:${day}`) * PIECES.length);
  const ids: string[] = [];
  for (let step = 0; ids.length < 3 && step < PIECES.length; step++) {
    const id = PIECES[(first + step * (3 + (day % 4))) % PIECES.length].id;
    if (!ids.includes(id)) ids.push(id);
  }
  return ids.map((pieceId) => {
    const fake = PIECE_BY_ID[pieceId].fakeable !== false && hash01(`fake:${day}:${pieceId}`) < 0.45;
    const differs = PIECE_BY_ID[pieceId].marks.map((_, i) => fake && hash01(`mark:${day}:${pieceId}:${i}`) < 0.55);
    if (fake && !differs.some(Boolean)) differs[Math.floor(hash01(`mk:${day}:${pieceId}`) * differs.length)] = true;
    return { pieceId, fake, price: shopPrice(PIECE_BY_ID[pieceId].price), differs };
  });
}
/** What an owned piece shows under the loupe: forgeries from the shelf always differ on the same marks per item. */
export function ownedMarks(itemId: string): { pieceId: string; fake: boolean; differs: boolean[] } | null {
  const m = /^piece_([a-z]+?)(_fake)?$/.exec(itemId);
  const piece = m ? PIECE_BY_ID[m[1]] : undefined;
  if (!m || !piece) return null;
  const fake = !!m[2];
  const differs = piece.marks.map((_, i) => fake && hash01(`own:${piece.id}:${i}`) < 0.6);
  if (fake && !differs.some(Boolean)) differs[0] = true;
  return { pieceId: piece.id, fake, differs };
}
export function pieceSvg(pieceId: string, differs: boolean[], size = 150): string {
  const p = PIECE_BY_ID[pieceId];
  if (!p) return '';
  if (p.motif) return genericPieceSvg(p, differs, size);
  const val = (i: number): string => (differs[i] ? p.marks[i].fake : p.marks[i].real);
  const col = p.color;
  if (p.kind === 'painting') {
    const crests = /(\d+|Thirteen|Twelve) wave-crests/.exec(val(1));
    const n = crests ? (crests[1] === 'Thirteen' ? 13 : crests[1] === 'Twelve' ? 12 : Number(crests[1])) : pieceId === 'tides' ? 13 : 4;
    const waves = pieceId === 'tides' ? Array.from({ length: n }, (_, i) => `<path d="M${14 + i * (100 / n)} 76 q${50 / n} -14 ${100 / n} 0" stroke="#d8cfb8" fill="none" stroke-width="2"/>`).join('') : '';
    const pearls = pieceId === 'duchess' ? Array.from({ length: val(2) === 'Four' ? 4 : 3 }, (_, i) => `<circle cx="${(val(2) === 'Four' ? 52 : 57) + i * (val(2) === 'Four' ? 12 : 14)}" cy="92" r="4" fill="#efe4c4"/>`).join('') : '';
    const lit = pieceId === 'lamps' ? Array.from({ length: val(1) === 'Eight' ? 8 : 7 }, (_, i) => `<rect x="${20 + i * 12}" y="${50 + (i % 2) * 14}" width="7" height="10" fill="#ffd877"/>`).join('') : '';
    const crack = val(1).includes('grid') || val(1).includes('square') ? '<path d="M14 40H114M14 60H114M14 80H114M34 22V98M54 22V98M74 22V98M94 22V98" stroke="#2a2018" stroke-width=".6" opacity=".7"/>' : '<path d="M30 22l3 20 -2 14 4 26M66 22l-2 22 3 18-2 18M96 22l2 18-3 20" stroke="#2a2018" stroke-width=".8" fill="none" opacity=".7"/>';
    return `<svg viewBox="0 0 128 120" width="${size}" height="${Math.round(size * 0.94)}" role="img" aria-label="${p.name}"><rect x="2" y="2" width="124" height="116" fill="${val(2) === 'Glued pine, stained with tea' || val(2).includes('Glued') ? '#a07a4a' : '#6b4528'}"/><rect x="12" y="12" width="104" height="96" fill="${col}"/><ellipse cx="64" cy="58" rx="28" ry="32" fill="#2a2430" opacity=".55"/>${waves}${pearls}${lit}${crack}<text x="116" y="106" font-size="9" text-anchor="end" fill="#ffd877" font-family="monospace" class="sig">${val(0)}</text>${differs[2] && pieceId === 'lamps' ? '<rect x="12" y="12" width="104" height="96" fill="#ffe08a" opacity=".16"/>' : ''}</svg>`;
  }
  const eyeN = pieceId === 'mother' ? (val(0).startsWith('Four') ? 4 : 3) : pieceId === 'cormorant' ? (val(0) === 'Two' ? 2 : 1) : 2;
  const eyes = pieceId === 'nine'
    ? Array.from({ length: 9 }, (_, i) => `<g><rect x="${12 + i * 12}" y="30" width="8" height="${50 - (i % 3) * 6}" fill="${col}"/><circle cx="${14 + i * 12}" cy="38" r="1.6" fill="#ffd877"/><circle cx="${18 + i * 12}" cy="38" r="1.6" fill="#ffd877"/>${i === 8 && differs[0] ? `<circle cx="${16 + i * 12}" cy="34" r="1.6" fill="#ffd877"/>` : ''}</g>`).join('')
    : `<ellipse cx="64" cy="70" rx="26" ry="38" fill="${col}"/>${(pieceId === 'mother' ? (eyeN === 4 ? [[52, 50], [76, 50], [52, 66], [76, 66]] : [[52, 52], [76, 52], [64, 68]]) : eyeN === 2 ? [[52, 52], [76, 52]] : [[52, 52]]).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#ffd877"/><circle cx="${x}" cy="${y}" r="2" fill="#2a2018"/>`).join('')}`;
  const seam = /seam|Hollow|Plaster|Painted|rings|mould/.test(val(1) + val(2)) || differs[1] ? '<path d="M38 74H90" stroke="#1a1a1a" stroke-width="1.4"/>' : '';
  return `<svg viewBox="0 0 128 120" width="${size}" height="${Math.round(size * 0.94)}" role="img" aria-label="${p.name}"><rect x="2" y="104" width="124" height="10" fill="#5a4a3a"/>${eyes}${seam}${differs[2] ? '<ellipse cx="50" cy="48" rx="5" ry="9" fill="#fff" opacity=".18"/>' : ''}</svg>`;
}
export const isForged = (itemId: string): boolean => /^piece_[a-z]+_fake$/.test(itemId);
export const genuineOf = (itemId: string): string => itemId.replace(/_fake$/, '');

// ================================================================ Armitage: tangents, reactions, curator's notes
const horror = (id: string): boolean => {
  const it = ITEMS[id];
  const def = FISH_BY_ID[id];
  return !!(def?.horror || it?.rarity === 'eldritch');
};
export interface Tangent { title: string; pages: string[] }
export const TANGENTS: Tangent[] = [
  { title: 'On the coelacanth', pages: ['The coelacanth, you know, was declared extinct for sixty-six million years. Sixty-six! And then a fisherman hauled one up and the entire field had to apologise.', 'Its fins move in alternating pairs, like a trotting horse. A horse that has never seen daylight. I have drawn it galloping. The sketch is in the drawer. Do not open the drawer.'] },
  { title: 'The mercy of formalin', pages: ['Preservation is the highest form of respect. One keeps a thing exactly as it was at the moment one stopped it from changing.', 'Which raises the question of what, precisely, was stopped when I jarred the third eel. It has not changed since. It has also not been the same eel. I note this without comment.'] },
  { title: 'Taxonomy, briefly', pages: ['Kingdom, phylum, class, order, family, genus, species! The Linnaean ladder! Seven rungs, and every single organism clings to it in the correct order.', 'Except the ones in the Abyssal Tank. They climb it sideways. I have added an eighth rung, labelled "Other". It is already crowded.'] },
  { title: 'Scutes and the proper handling of crabs', pages: ['A shore crab carries its skeleton outside and its opinions inside. Beautiful arrangement. I envy it daily.', 'You have not asked, but you hold them by the carapace, thumb and forefinger, behind the claws. Yes. Never in front. Nobody has ever done it in front twice.'] },
  { title: 'The cabinet of eyes', pages: ['Eyes are the first thing to go in a dead fish, and the last thing I trust in a live one. A good eye is flat, bright, and does not follow you.', 'I have catalogued one hundred and four eyes in this Reliquary. The number is wrong. It rises overnight. I have stopped recounting and begun greeting them.'] },
  { title: 'On pressure', pages: ['Below four hundred metres the sea presses on a body like a hand on a flower in a book. The creatures there are built for it: soft, slow, patient.', 'The Grotto is nowhere near four hundred metres, you understand. And yet the barometer in the north gallery drops every time the pool is disturbed. A coincidence! I have written "coincidence" in the margin eleven times.'] },
  { title: 'A short history of the Reliquary', pages: ['Founded by a collector who preferred things that could not leave. The first specimen was a gull. It is still on the roof. It is not on the roof.', 'There are forty-one bylaws and I enforce thirty-nine. The remaining two are enforced by the building.'] },
];
export function tangentFor(state: Pick<SaveState, 'day' | 'roster'>): Tangent {
  return TANGENTS[(state.roster.tangents + Math.floor(hash01(`tg:${state.day}`) * TANGENTS.length)) % TANGENTS.length];
}

const ENTHUSIASTIC = [
  'Oh, WONDERFUL! A {n}! Do you know how few reach the Reliquary intact? Hold still, I must take a plate. Of the specimen, not you.',
  'A {n}! Genus, species, and a pleasingly smug expression. This goes at eye level. Everything should be at eye level.',
  'Marvellous. Mar-vel-lous. The scales on a {n} overlap like roof slates. I once spent a whole winter counting them. I am nearly done.',
  'A {n}, and in such condition! The tank shall be so pleased. I say "pleased"; the tank hums when new things arrive. I choose to believe it is pleasure.',
];
const RATTLED = [
  'That is... a {n}. It has, ah, rather a lot of eyes. I count seven. Eight if I... no. Seven. Splendid! Lovely! Please place it far from my desk.',
  'A {n}. Oh dear. Oh my. It is looking at the door. I find that I would like to be where the door is not. Catalogued. Jarred. DONATED. Thank you.',
  'It is, technically, a magnificent {n}. It is also humming something. If it begins to hum in harmony I shall have to resign.',
  'I shall note it in the log as "unusual" and then "very unusual" and then I shall stop writing, for the pen is trying to draw an eye.',
];
const BUGGY = [
  'A {n}! Chitin! Jointed limbs! Exquisite! I do not care for the legs, personally. But as scholarship? Rapturous!',
  'Entomology, at last! A {n} will anchor the whole north case. Mind the wings, they are made of promises.',
];
const RELICY = [
  'A {n}! Provenance, material, and a faint smell of tomorrow. The pedestals have been waiting. Gently, gently, set it down.',
  'Oh, a {n}. The lithic wing grows. I shall have to buy more glass. I shall have to buy more *light*.',
];
export function curatorReaction(itemId: string): { line: string; mood: 'glee' | 'rattled' } {
  const it = ITEMS[itemId];
  if (!it) return { line: 'Hm. Noted.', mood: 'glee' };
  const n = it.name;
  const fill = (s: string): string => s.replace('{n}', n);
  if (horror(itemId) || FISH_BY_ID[itemId]?.zones.includes('abyss')) {
    if (horror(itemId)) return { line: fill(pick(RATTLED, itemId)), mood: 'rattled' };
    return { line: `${fill(pick(ENTHUSIASTIC, itemId))} (It came from the Grotto. It is staring slightly.)`, mood: 'glee' };
  }
  if (it.museumWing === 'entomology') return { line: fill(pick(BUGGY, itemId)), mood: 'glee' };
  if (it.museumWing === 'lithic') return { line: fill(pick(RELICY, itemId)), mood: 'glee' };
  return { line: fill(pick(ENTHUSIASTIC, itemId)), mood: 'glee' };
}
// ---------------------------------------------------------------- curator's notes (Pass 23): every plaque reads differently
const NOTE = (line: string, wavering = false): string => `Curator's note (Armitage${wavering ? ', handwriting wavering' : ''}): "${line}"`;
const HORROR_NOTES = [
  'Please do not feed the {ex}. It has not asked for food. It has asked for... other things.',
  'The {n} has moved since Tuesday. The {ex} has not. I have stopped drawing conclusions.',
  'I catalogued the {n} twice. The second entry disagrees with the first. I have kept both.',
  'It watches the door, not the glass. I have asked the night porter to stop whistling near it.',
  'Do NOT hum near the {n}. It hums back. In a key I do not own.',
  'The {n} was labelled in my own hand. I do not remember writing the label. The ink is still wet.',
  'Count the eyes on the {n} before you leave. Count them again as you leave. Tell me if they differ.',
  'It is cold within a yard of the {n}. The {ex} fogs the glass from the inside.',
  'I found the {n} facing the wall this morning. The case was locked. I have the only key.',
  'Salt appears under the {n} each dawn. I sweep it. I do not ask where it comes from.',
  'The {n} is quieter when Zadok visits. I have not told Zadok.',
  'Visitors report the {n} blinks first. I report nothing. I have a pension to consider.',
];
const ABYSS_NOTES = [
  'Pressure-adapted. Sat in my dreams for a week. Not recommended.',
  'Collected below the colossus. The {n} tolerates lamplight, and nothing else I have offered.',
  'Eyes the size of saucers, and no use for them down there. I find that unkind of the world.',
  'It arrived in the pool already named. I did not ask by whom.',
];
// ordinary fish: opener keyed to the shadow, a habit keyed to where it bites, a closer keyed to the id
const FISH_SIZE_OPEN: Record<string, string[]> = {
  tiny: ['A tiddler, and a proud one.', 'Barely a mouthful; I measured it twice to be kind.', 'Small enough to lose in a teacup. I nearly did.'],
  small: ['A tidy little thing, no more than a hand-span.', 'Modest in size, immodest in habits.', 'Fits the palm. Fights like it does not know that.'],
  medium: ['A respectable middleweight.', 'Good honest proportions: you could put it on a plate or a plaque.', 'Mid-sized, mid-tempered, and entirely mine now.'],
  large: ['A substantial specimen. The glass creaks politely.', 'Heavy as a toddler and about as cooperative.', 'It took two of us and a very quiet word.'],
  huge: ['Colossal. I have had the tank re-measured.', 'The tank is, strictly, too small. The fish has not complained. Yet.', 'I had to stand on the stool to read its gills.'],
  anomaly: ['Its outline will not sit still on the page.', 'Shadows disagree about its size. So do I.'],
};
const FISH_ZONE_FACT: Record<string, string[]> = {
  surf: ['Taken in the open surf, where the water is honest about its intentions.', 'A surf-runner: it prefers the breakers to the quiet.'],
  dock: ['A pier-lurker; it knows the sound of boots on planks.', 'Haunts the pilings and has opinions about bait.'],
  tidepool: ['Lives where the rocks hold the tide: patient, pooled, mildly smug.', 'A tidepool native, and rather shy of the clear light.'],
  abyss: ['Pulled up from the Grotto pool, against its better judgement.'],
};
const FISH_PHASE_FACT: Record<string, string> = {
  dawn: 'It bites at first light.', afternoon: 'It prefers the long afternoon.', dusk: 'It rises at dusk, like a bad idea.', witching: 'It only takes the hook in the small hours.',
};
const FISH_ROD_FACT = ['', ' Any rod will do.', ' It wanted a better rod than most.'];
const FISH_CLOSER = [
  'Labelled in my best hand.', 'I have promised it a decent view.', 'It is, I think, flattered.', 'Entered in the ledger, in ink, with a flourish.', 'Visitors will pretend to understand it.',
];
// sea creatures by body form
const SEA_NOTES: Record<string, string[]> = {
  star: ['Five arms, no opinions, and a tidy way of leaving a rock. Charming.', 'It regrows what you lose of it. I am a little jealous.'],
  urchin: ['Mind the spines: they have already had a word with my glove.', 'A pincushion with a grudge. Beautiful, in its way.'],
  jelly: ['Drifts as if the room had a tide. I keep the lamp dim for it.', 'Ninety-five percent water and all of it smug.'],
  crab: ['Sideways by nature, and by temperament. It sulked in the bucket.', 'Armoured, shifty, and surprisingly good company.'],
  octo: ['It opened the latch twice. I have changed the latch.', 'Eight arms and the manners of none of them.'],
  shell: ['A small house with a smaller tenant. I knocked, and was ignored.', 'Spiralled and self-contained. I admire it.'],
  slug: ['Gorgeous, soft and entirely indefensible. Do not touch the frills.', 'A jewel with no spine at all.'],
  worm: ['Segments, bristles, no shame. Marvellous work from the tide.', 'It tied itself in a knot to avoid being measured.'],
  horse: ['It held on to my pencil with its tail for a full minute.', 'Upright, absurd and dignified. The best kind of animal.'],
  ray: ['It glides rather than swims, and rather resents the glass.', 'A flat, patient shape that makes the whole tank feel older.'],
};
// critters by body form, with a note keyed to the hour and the season they favour
const BUG_FORM_NOTES: Record<string, string[]> = {
  beetle: ['A beetle: armour first, questions later. Pinned at dawn. It did not accept my apology.', 'Lacquered wing-cases, a very serious walk. I gave it a lens to be vain in.'],
  moth: ['Powdered wings, a love of lamps. I leave the case lit for it and it is very rude about it.', 'It circled the wick until I gave up the lamp. Fair trade.'],
  spider: ['Eight legs, one patient plan. I do not turn my back on the jar.', 'It built in the corner of the case overnight. I let it.'],
  hopper: ['Springs like a sprung latch. Catching it was mostly luck and a hat.', 'Legs out of proportion to its ambitions. I approve.'],
  dragon: ['Four wings, no patience for us. It hovers over the glass like it owns the lease.', 'Glass-winged and impossible. I drew it from memory because it would not stay.'],
  snail: ['A slow, shining road behind it, and no deadline. Restful to look at.', 'Carries its whole house and still takes the long way round.'],
  crawler: ['A crawler of many legs and no remorse. Kept cool and dark; it prefers that.', 'It tested every corner of the jar for exits. Admirable thoroughness.'],
  cricket: ['It sings when the lamps go down. The Reliquary has never been so well scored.', 'Small, loud and rhythmical. I am, on balance, delighted.'],
  worm: ['Soft, patient, tireless. The garden thinks very well of it, and so do I.', 'An unlovely thing doing quiet, essential work. Respect.'],
};
const BUG_PHASE_TAIL: Record<string, string> = { dawn: ' Taken at dawn.', afternoon: ' Netted in the afternoon.', dusk: ' Caught at dusk.', witching: ' Found only after midnight.' };
const BUG_SEASON_TAIL: Record<string, string> = { spring: ' A spring species.', summer: ' It is a summer thing.', autumn: ' Autumn, mostly.', winter: ' It endures the frost, which I find rude.' };
const RELIC_NOTES = [
  'A fine find, catalogued with a gold nib.',
  'The {n} has a weight that its size does not explain. Gently, now.',
  'No maker\'s mark, which is a maker\'s mark of its own kind.',
  'It was colder than the room when I unwrapped it. It has warmed since. I am not sure I like that.',
  'Provenance: the strand, the tide, and someone else\'s bad luck.',
];
const MISC_NOTES = [
  'An unexpected donation. Filed under "Curious, pending".',
  'Catalogued out of enthusiasm rather than any rule I can name.',
  'The {n}: it does not fit a drawer, so it has been given a shelf.',
];
const tpl = (line: string, n: string, ex: string): string => line.replace(/\{n\}/g, n).replace(/\{ex\}/g, ex);

/** A line under each plaque: the live tie between exhibit and curator. It varies with the item: horrors, deep-pool fish, sea creatures (by body form), critters (by form, hour and season), ordinary fish (by size, haunt, bite time and rod) and relics. */
export function curatorNote(itemId: string): string {
  const ex = EXHIBIT_BY_ID[exhibitOf(itemId)];
  const it = ITEMS[itemId];
  const n = it?.name ?? 'specimen';
  const fish = FISH_BY_ID[itemId];
  const own = SPECIES_NOTES[itemId];
  if (own) return NOTE(own, !itemId.startsWith('piece_') && (horror(itemId) || it?.rarity === 'eldritch'));
  if (horror(itemId)) return NOTE(tpl(pick(HORROR_NOTES, itemId), n, ex.name), true);
  if (fish?.zones.includes('abyss')) return NOTE(tpl(pick(ABYSS_NOTES, itemId), n, ex.name));
  if (SEA_FORM[itemId]) return NOTE(pick(SEA_NOTES[SEA_FORM[itemId]] ?? MISC_NOTES, itemId));
  if (it?.museumWing === 'entomology') {
    const bug = BUG_BY_ID[itemId];
    const body = pick(BUG_FORM_NOTES[BUG_FORM[itemId]] ?? ['Pinned at dawn. I apologised. It did not accept.'], itemId);
    const phase = bug && bug.phases.length === 1 ? BUG_PHASE_TAIL[bug.phases[0]] : '';
    const season = !phase && bug && bug.seasons.length === 1 ? BUG_SEASON_TAIL[bug.seasons[0]] : '';
    return NOTE(`${body}${phase}${season}`);
  }
  if (it?.museumWing === 'lithic') {
    return NOTE(PIECE_BY_ID[itemId.replace(/^piece_/, '')] ? pick(['Authenticated against the catalogue. Genuine. One of the good ones.', 'Matches the catalogue mark for mark. I checked the tells twice.', 'No inverted sigils, no sixth finger. Genuine, and a relief.'], itemId) : tpl(pick(RELIC_NOTES, itemId), n, ex.name));
  }
  if (fish) {
    const size = pick(FISH_SIZE_OPEN[fish.shadow] ?? FISH_SIZE_OPEN.medium, itemId);
    const zone = pick(FISH_ZONE_FACT[fish.zones[0]] ?? FISH_ZONE_FACT.surf, `${itemId}:z`);
    const phase = fish.phases.length === 1 ? ` ${FISH_PHASE_FACT[fish.phases[0]]}` : '';
    const rod = FISH_ROD_FACT[fish.rodMin === 0 ? 1 : fish.rodMin === 2 ? 2 : 0];
    return NOTE(`${size} ${zone}${phase}${rod} ${pick(FISH_CLOSER, `${itemId}:c`)}`);
  }
  return NOTE(tpl(pick(MISC_NOTES, itemId), n, ex.name));
}

// ================================================================ Obediah Marsh: tone, milestone plan, reactive lines
export interface Milestone { id: string; label: string; done: boolean; hint: string }
export function malakorPlan(s: SaveState): Milestone[] {
  const toolsAll = toolTier(s, 'net') >= 2 && toolTier(s, 'shovel') >= 2 && toolTier(s, 'axe') >= 2;
  return [
    { id: 'm1', label: 'Sanctum: Salt-Timber Cottage', done: s.manorTier >= 1, hint: `${fmtT(COSTS.cottage)} Teeth. Opens Study & Kitchen.` },
    { id: 'm2', label: 'Sanctum: Gothic Manor', done: s.manorTier >= 2, hint: `${fmtT(COSTS.manor)} Teeth. Opens the Cellar & Bedchamber.` },
    { id: 'm3', label: 'Broken Bridge to Area 2 repaired', done: s.bridgeUnlocked, hint: '2 Pearls.' },
    { id: 'm4', label: 'Portable Ladder built', done: (s.inventory.ladder ?? 0) > 0, hint: 'Hardwood + Whalebone at the Workbench.' },
    { id: 'm5', label: 'Causeway Lamps lit', done: projectDone(s, 'causeway_lamps'), hint: 'Ledger project.' },
    { id: 'm6', label: "Tidewatcher's Obelisk raised", done: projectDone(s, 'tidewatch_obelisk'), hint: 'Ledger project.' },
    { id: 'm7', label: 'Tier-III Net, Shovel and Axe', done: toolsAll, hint: 'Whisper Net, Grave-Iron, Void-Edge.' },
    { id: 'm8', label: 'Abyssal Grotto unsealed', done: projectDone(s, 'abyssal_seal'), hint: 'Ledger project.' },
    { id: 'm9', label: 'Reliquary: 25 specimens', done: s.donations.length >= 25, hint: 'Donate at the Reliquary (M).' },
  ];
}
export function malakorNag(s: SaveState): string {
  const next = malakorPlan(s).find((m) => !m.done);
  return next ? `Next: ${next.label} (${next.hint})` : 'Every milestone is done. I am almost sad. I will draft a new plan by morning.';
}
export function malakorGreeting(s: SaveState): string {
  const done = malakorPlan(s).filter((m) => m.done).length;
  const base = s.dread < 35 ? 'Good day, Groundskeeper. The ledger is tidy, and so is the shore.' : s.dread < 70 ? 'Ah, Groundskeeper. Fog is good weather for improvements.' : 'Groundskeeper. Do not mind the shadows on the ledger. They are in the estimate.';
  const grotto = projectDone(s, 'abyssal_seal') ? (s.grottoVisits > 0 ? ' Back from the Grotto? Bill me for the nightmares.' : ' The Grotto is open.') : '';
  return `${base}${grotto} Plan: ${done}/${malakorPlan(s).length}. ${malakorNag(s)}`;
}
export const TITHE_INSTALMENT = { teeth: COSTS.tithe, devotion: 5, sanity: 4 };
export const MALAKOR_BUY_REPLIES = [
  'Wonderful! Another sound decision! I would call it a pleasure, but the ledger calls it revenue.',
  'Splendid. Paid in full, and with such enthusiasm. I shall mention you to the next creditor. Positively.',
  'Marvellous! And look: only a little remaining on the plan. A tiny, tiny little remaining.',
];

// ================================================================ Lavinia: evening plaza set and songbook
export interface Track { id: string; name: string; kind: 'shanty' | 'hymn'; notes: number[]; blurb: string; tempo: number; bass: number }
const SC = [220, 261.63, 293.66, 329.63, 392, 440, 523.25];
const LOW = [110, 130.81, 146.83, 164.81, 196, 220];
/** Scale-degree shorthand: 0..6 into the main scale, -1.. into the low octave. */
const deg = (...d: number[]): number[] => d.map((x) => (x < 0 ? LOW[-x - 1] : SC[x]));
export const TRACKS: Track[] = [
  { id: 'salt_eaten', name: 'The Salt-Eaten Shanty', kind: 'shanty', notes: deg(0, 2, 3, 2, 4, 3, 2, 0), tempo: 0.26, bass: 110, blurb: 'A haul-away tune with one verse nobody will tell you.' },
  { id: 'third_tide', name: 'Hymn of the Third Tide', kind: 'hymn', notes: deg(3, 4, 5, 4, 3, 2, 3), tempo: 0.42, bass: 164.81, blurb: 'Sung at low tide to keep the water polite.' },
  { id: 'lamp_lament', name: 'The Lighthouse Lament', kind: 'hymn', notes: deg(5, 4, 3, 2, 3, 0), tempo: 0.42, bass: 110, blurb: 'For every keeper who forgot to come down.' },
  { id: 'haul_under', name: 'Haul-Away, Haul-Away, Haul-Under', kind: 'shanty', notes: deg(0, 0, 3, 3, 4, 3, 2, 0), tempo: 0.24, bass: 110, blurb: 'Gets faster every chorus. So do the ropes.' },
  { id: 'drowned_waltz', name: 'The Drowned Waltz', kind: 'shanty', notes: deg(2, 4, 5, 2, 4, 5, 6, 5), tempo: 0.3, bass: 146.83, blurb: 'In three-four time. The sea keeps the one.' },
  { id: 'sleeper', name: 'Lullaby for the Sleeper Below', kind: 'hymn', notes: deg(0, 1, 0, 2, 1, 0), tempo: 0.5, bass: 110, blurb: 'Quiet. Do not hum along. It hums back.' },
  { id: 'drift_reel', name: 'The Driftwood Reel', kind: 'shanty', notes: deg(0, 2, 4, 2, 5, 4, 2, 0, 2, 4, 5, 6, 5, 4, 2, 0), tempo: 0.17, bass: 110, blurb: 'A quick fiddler\'s reel. Nobody has ever finished it without a stitch in the side.' },
  { id: 'widow_walk', name: 'Widow\'s Walk Hymn', kind: 'hymn', notes: deg(5, 4, 5, 3, 2, 3, 2, 0, -6, 0, 2, 3, 2, 0), tempo: 0.4, bass: 130.81, blurb: 'Sung from the rooftop gallery by whoever is left.' },
  { id: 'gull_chorus', name: 'The Gull Chorus', kind: 'shanty', notes: deg(4, 4, 6, 4, 3, 4, 6, 6, 5, 4, 3, 2, 3, 4), tempo: 0.2, bass: 196, blurb: 'Call and response, led by whichever gull is the loudest.' },
  { id: 'lamp_oil', name: 'Lamp-Oil and Salt', kind: 'hymn', notes: deg(0, 3, 4, 3, 5, 4, 3, 2, 3, 0, -5, 0), tempo: 0.34, bass: 110, blurb: 'A lamplighter\'s evensong. Each verse is a little dimmer than the last.' },
  { id: 'anchor_dirge', name: 'Dirge for a Dropped Anchor', kind: 'hymn', notes: deg(-6, 0, -6, 2, 0, -6, -5, -6, 0, 2, 3, 2, 0), tempo: 0.52, bass: 110, blurb: 'Slow as a chain going down. The last note keeps going after the song ends.' },
  { id: 'returning', name: 'The Returning Tide', kind: 'shanty', notes: deg(0, 4, 3, 2, 0, 3, 2, 1, 0, 4, 5, 6, 4, 3, 2, 0), tempo: 0.28, bass: 130.81, blurb: 'A homecoming shanty. The crew in the chorus is not the crew that left.' },
];
export const trackOn = (day: number): Track => TRACKS[(day - 1) % TRACKS.length];
export const PERFORM_FROM = 1140, PERFORM_TO = 1260; // 19:00 - 21:00
export const performanceOn = (minute: number): boolean => minute >= PERFORM_FROM && minute < PERFORM_TO;
/** Lavinia stands here (tile-space offset from his home) during the set. */
export const STAGE = { dx: 0.4, dz: 1.2 };

// ================================================================ Keziah: celestial nights
export const CELESTIAL_FROM = 1170, CELESTIAL_TO = 1740; // 19:30 -> 05:00 (next day)
/** Night number of a special celestial night, or -1. Special nights fall every 7th night. */
export function celestialNight(day: number, minute: number): number {
  const nightDay = minute < 300 ? day - 1 : day;
  const inWindow = minute >= 1170 || minute < 300;
  return inWindow && nightDay % 7 === 0 && nightDay > 0 ? nightDay : -1;
}
export const LESSONS = [
  { id: 'astral_lantern', name: 'Astral Lantern', line: '"Observe: you do not light the lantern. You subtract the dark from around it." She presses a pattern into your palm, cold as a coin.' },
  { id: 'void_orrery', name: 'Void Orrery', line: '"Rings of black brass, turning around nothing. Do not let it orbit you." She draws the diagram in a jar of ink, then drinks the ink.' },
  { id: 'tidal_censer', name: 'Tidal Censer', line: '"The smoke leans toward the moon, and so does the sea, and so, soon, do you." She is smiling in a way the face was not built for.' },
];

export const LESSONS_NAMES: Record<string, string> = Object.fromEntries(LESSONS.map((l) => [l.id, l.name]));

// ================================================================ Shops: Wilbur & Whate, Delapore, Stitch-Sisters
export { FINISHES, FINISH_BY_ID } from './finishes';
export type { Finish } from './finishes';

export interface ShopEntry { key: string; itemId?: string; finishId?: string; price: number; pearls?: number; note?: string }
const PIP_POOL: Array<[string, number]> = [
  ['bait_ragworm', 18], ['bait_lantern_grub', 30], ['bait_void_chum', 48], ['iron_brazier', 62], ['whalebone_bench', 44], ['apothecary_jar', 58], ['mossy_gravestone', 52], ['tide_gate', 74],
  ['brine_tonic', 22], ['timber', 9], ['brass_scrap', 20], ['driftwood', 8], ['sea_glass', 12], ['oddity_tide_globe', 34], ['oddity_clock_gull', 38], ['oddity_bottled_fog', 52], ['rug_tide_woven', 36], ['rug_salt_braid', 28], ['gramophone', 120],
];
/** Wilbur & Whate: six wares of the day, the oddity and bait picks rotate with the day. Wallpaper/floors show up on a rotation too. */
export function pipStock(day: number): ShopEntry[] {
  const out: ShopEntry[] = [];
  const order = PIP_POOL.map((p, i) => ({ p, k: hash01(`pip:${day}:${i}`) })).sort((a, b) => a.k - b.k).slice(0, 6);
  for (const { p } of order) out.push({ key: `pip:${p[0]}`, itemId: p[0], price: Math.max(shopPrice(p[1]), (ITEMS[p[0]]?.valueTeeth ?? 0) * 2) });
  // Pass 7: six pieces of furniture from the rotating 144-piece catalogue, one seat/light/storage each when possible
  const fo = FURN_IDS.map((id, i) => ({ id, k: hash01(`pipf:${day}:${i}`) })).sort((a, b) => a.k - b.k).slice(0, 8);
  for (const { id } of fo) out.push({ key: `pip:${id}`, itemId: id, price: Math.max(100, nice(ITEMS[id].valueTeeth * 2.3)) });
  for (const sp of TREE_SPECIES) if (!sp.exotic) out.push({ key: `pip:sapling_${sp.id}`, itemId: `sapling_${sp.id}`, price: SAPLING_PRICE.native });
  const fin = FINISHES.filter((f) => f.shop === 'pip');
  for (let i = 0; i < 3; i++) { const f = fin[(day * 3 + i * 7) % fin.length]; if (!out.some((o) => o.finishId === f.id)) out.push({ key: `pip:${f.id}`, finishId: f.id, price: shopPrice(f.price) }); }
  return out;
}
/** The Delapore shows 5 finishes (the unsettling ones are never on the first visit) + 4 rugs at a time. */
export function draperStock(day: number, owned: string[]): ShopEntry[] {
  const out: ShopEntry[] = [];
  const pick = <T,>(pool: T[], n: number, salt: string): T[] => pool.map((x, i) => ({ x, k: hash01(`${salt}:${day}:${i}`) })).sort((a, b) => a.k - b.k).slice(0, n).map((o) => o.x);
  const fin = FINISHES.filter((f) => f.shop === 'draper');
  const plain = fin.filter((f) => f.kind === 'plain'), odd = fin.filter((f) => f.kind !== 'plain');
  const chosen = [...pick(plain.filter((f) => f.slot === 'wall'), 2, 'drw'), ...pick(plain.filter((f) => f.slot === 'floor'), 1, 'drf'), ...pick(odd, 2, 'dro')];
  for (const f of chosen) if (!out.some((o) => o.finishId === f.id)) out.push({ key: `dr:${f.id}`, finishId: f.id, price: shopPrice(f.price) });
  const rugs = Object.keys(ITEMS).filter((id) => id.startsWith('rug_'));
  for (const id of pick(rugs, 4, 'drr')) out.push({ key: `dr:${id}`, itemId: id, price: nice(ITEMS[id].valueTeeth * 2.4 + (ITEMS[id].prop?.rug?.kind === 'eye' || ITEMS[id].prop?.rug?.kind === 'weeping' ? 480 : 190)) });
  void owned;
  return out;
}
export function stitchStock(day: number, rapport: number): ShopEntry[] {
  // two garments per slot per day (hat, top, cloak, accessory), rotating over the whole wardrobe
  const open = GARMENTS.filter((g) => g.rapport === 0);
  const base = (['hat', 'top', 'cloak', 'accessory'] as const).flatMap((slot) => open.filter((g) => ITEMS[g.id]?.wear?.slot === slot).map((g, i) => ({ g, k: hash01(`st:${day}:${slot}:${i}`) })).sort((a, b) => a.k - b.k).slice(0, 2).map((x) => x.g));
  const vest = GARMENTS.filter((g) => g.rapport > 0 && rapport >= g.rapport);
  return [...base, ...vest].map((g) => ({ key: `st:${g.id}`, itemId: g.id, price: shopPrice(g.price), note: g.rapport ? 'Custom vestment' : undefined }));
}
export const SELENE_LORE = [
  'Waite does not look up. Asenath says, brightly, "She is shy!" Waite stitches faster.',
  'Waite, to the hem: "Asenath sells what people ask for. I make what they will need." She does not look at you.',
  'Waite: "The wool is from sheep that graze below the tide line. They come out salty and grey and never cold." A very small smile.',
  'Waite lifts her gaze, briefly. "My sister says the dread is only a feeling. A feeling is also a thing you can wear."',
  'Waite: "The first cloak I ever made was for the Groundskeeper before you. It stopped fitting. They kept growing." She does not say into what.',
  'Waite finally meets your eyes. "Thank you for coming back. I made you something. Ask Asenath what it costs. It costs nothing, but ask."',
];
export const SELENE_UNLOCKS: Record<number, string> = { 2: 'Vigil Cloak', 4: 'Starlit Hood', 6: "Cantor's Mantle" };

// ================================================================ Tillinghast and Wilcox: 1.5x buying, commissions
export const BUY_RATE = 1.5;
export function critterBuyPrice(itemId: string): number { return Math.ceil((ITEMS[itemId]?.valueTeeth ?? 0) * BUY_RATE); }
export const commissionPrice = (speciesId: string): number => nice((ITEMS[speciesId]?.valueTeeth ?? 200) * 2.4 + 600);

// ================================================================ Hollow Wisp: Soul-Motes
export const MOTE_SPOTS: Array<{ x: number; z: number }> = [
  { x: 7.5, z: 43.5 }, { x: 21.5, z: 45.5 }, { x: 28.5, z: 56.5 }, { x: 12.5, z: 55.5 }, { x: 40.5, z: 47.5 },
];
/** Night number if the Wisp event window is open (every 7th night, 21:00 - 04:00), else -1. */
export function wispNight(day: number, minute: number): number {
  const nightDay = minute < 240 ? day - 1 : day;
  const inWindow = minute >= 1260 || minute < 240;
  return inWindow && nightDay % 7 === 6 ? nightDay : -1;
}
export const WISP_CHOICES = {
  new: { label: 'Something New', blurb: 'A warm, humming lamp. Sanity returns. Dread eases.', toast: 'Mote-Lamp received: the Wisp hums, and for a moment you remember being small.' },
  unsettling: { label: 'Something Unsettling', blurb: 'A jar that remembers. Devotion rises. So does the dread.', toast: 'Hollow Mote-Jar received: the motes in it turned to look at you at once.' },
};
export const WISP_LINES = [
  'The Hollow Wisp has no mouth and speaks anyway. "Five of us were scattered when the keeper walked into the sea. Gather us, and I will give you one thing. You will choose what kind."',
  'It bobs with a hiss like candle wax. "One more? Two? We are only a little lost. Be gentle."',
];
export const motesLeft = (s: Pick<SaveState, 'roster' | 'day' | 'minuteOfDay'>): number => {
  const n = wispNight(s.day, s.minuteOfDay);
  const got = s.roster.wisp.night === n ? s.roster.wisp.got.length : 0;
  return Math.max(0, MOTE_SPOTS.length - got);
};
/** Re-key the event to tonight if needed (called when the player interacts). */
export function syncWisp(s: SaveState): void {
  const n = wispNight(s.day, s.minuteOfDay);
  if (n >= 0 && s.roster.wisp.night !== n) s.roster.wisp = { night: n, got: [], choice: '' };
}

export { pieceItemId };
