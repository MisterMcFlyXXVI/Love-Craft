import { BugDef, FishDef, ItemDef, Season, TimePhase } from '../types';
import { NEW_BUG_DEFS, NEW_BUG_ITEMS, NEW_FISH_DEFS, NEW_FISH_ITEMS, NEW_SEA_ITEMS } from './contentFauna';

/**
 * Field Guide roster: real New England coastal fish mixed with Lovecraftian horrors, plus seasonal critters.
 * Legacy ids (codling, lantern_eel, three_eyed_haddock, whispering_coelacanth, grave_moth, ...) are kept
 * so v1 saves keep working; `whispering_coelacanth` is displayed as the Choir-Gilled Coelacanth.
 */

export const SEASON_ORDER: Season[] = ['spring', 'summer', 'autumn', 'winter'];
export const DAYS_PER_SEASON = 7;

export const SEASON_INFO: Record<Season, { name: string; short: string; blurb: string; color: string }> = {
  spring: { name: 'Salt Fog Spring', short: 'Spring', blurb: 'Pale sprouts, damp mist and shoreline blooms.', color: '#a6cf72' },
  summer: { name: 'Brine Summer', short: 'Summer', blurb: 'Deep kelp green, lantern haze, lively tidepools.', color: '#e0b04c' },
  autumn: { name: 'Rot Autumn', short: 'Autumn', blurb: 'Rusted copper grass, fallen leaves, heavy fog.', color: '#c9722f' },
  winter: { name: 'Black Frost Winter', short: 'Winter', blurb: 'Rimed slate grass, snow-dusted roofs, crisp air.', color: '#9db6d0' },
};

const ALL: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const PH_ALL: TimePhase[] = ['dawn', 'afternoon', 'dusk', 'witching'];

export const SHADOW_LABEL: Record<string, string> = {
  tiny: 'Tiny', small: 'Small', medium: 'Medium', large: 'Large', huge: 'Huge', anomaly: 'Anomaly',
};

type FishItemSpec = [id: string, name: string, description: string, rarity: ItemDef['rarity'], teeth: number, pearls: number, color: string];

const FISH_ITEM_SPECS: FishItemSpec[] = [
  // ---- real coastal species
  ['sand_lance', 'Sand Lance', 'A needle of silver that burrows into the sand when the tide runs out.', 'common', 5, 0, '#b9c4c8'],
  ['rainbow_smelt', 'Rainbow Smelt', 'Smells faintly of cucumbers and cold water. Pretty in a pale way.', 'common', 6, 0, '#a8bcc4'],
  ['atlantic_mackerel', 'Atlantic Mackerel', 'Wavy tiger-stripes across a steel-blue back. Fast, oily, honest.', 'common', 8, 0, '#5a8aa0'],
  ['silver_hake', 'Silver Hake', 'Long-jawed, bright as a spoon, and always a little startled.', 'common', 9, 0, '#c3ccd0'],
  ['sea_robin', 'Sea Robin', 'Fans out wing-like fins and grumbles like a pigeon when lifted from the water.', 'common', 10, 0, '#c0764a'],
  ['winter_flounder', 'Winter Flounder', 'Both eyes on one side; it has made peace with that.', 'common', 12, 0, '#8a7a5a'],
  ['bluefish', 'Bluefish', 'All teeth and appetite. Do not offer it a finger.', 'uncommon', 16, 0, '#5f8ca8'],
  ['striped_bass', 'Striped Bass', 'Seven dark stripes, like the bars of a very small prison.', 'uncommon', 22, 1, '#7f9a9a'],
  ['atlantic_cod', 'Atlantic Cod', 'The founding fish of every coastal town. Heavy, patient, whiskered.', 'uncommon', 20, 1, '#a89a6a'],
  ['monkfish', 'Monkfish', 'Mostly mouth. A lure dangles from its brow like a thought it is having.', 'uncommon', 30, 2, '#6a5a46'],
  ['giant_oarfish', 'Giant Oarfish', 'A silver ribbon taller than a door. Sailors called its arrival an omen.', 'uncommon', 70, 4, '#cfd6dc'],
  ['coelacanth', 'Coelacanth', 'A living fossil with lobed fins, as if it never agreed the sea should change.', 'uncommon', 90, 5, '#3f5668'],
  // ---- Lovecraftian horrors
  ['ocular_lamprey', 'Ocular Lamprey', 'A ring of pupils blinks along its spine. Not in unison.', 'eldritch', 34, 2, '#6a6f58'],
  ['whispering_pale_skate', 'Whispering Pale Skate', 'Its translucent underside shows rib ridges very like our own.', 'eldritch', 40, 3, '#d6d2c4'],
  ['barnacle_crowned_hagfish', 'Barnacle-Crowned Hagfish', 'Wears a crown of barnacles and leaks iridescent oil-slick slime.', 'eldritch', 30, 2, '#9a8f9a'],
  ['six_jawed_trench_eel', 'Six-Jawed Trench Eel', 'Concentric hinged mandibles unfold in sequence, one apology at a time.', 'eldritch', 52, 4, '#3c4a44'],
  // ---- Abyssal Grotto (deep pool)
  ['fangtooth', 'Fangtooth', 'Teeth too big for its head, so it can never fully close its mouth. It does not seem to mind.', 'common', 14, 0, '#3d3a34'],
  ['barreleye', 'Barreleye', 'A clear dome of a head with two green eyes swivelling inside it. You can see it thinking.', 'uncommon', 28, 1, '#4f6f5f'],
  ['gulper_eel', 'Gulper Eel', 'Mostly a hinged mouth with a tail on it. It swallows the dark and then looks surprised.', 'uncommon', 46, 2, '#2a2a30'],
  ['deep_anglerfish', 'Deep Anglerfish', 'The lure hangs ahead of it like a little lantern. Follow it and you have already lost.', 'uncommon', 58, 3, '#4a3b32'],
  ['sunken_choir_angler', 'Sunken Choir-Angler', 'Seven lures, seven different notes. Together they almost spell a word.', 'eldritch', 88, 5, '#33405a'],
  ['ink_veiled_lurker', 'Ink-Veiled Lurker', 'A flat black fish that is the shape of a hole. Looking away does not help.', 'eldritch', 74, 4, '#1f1b26'],
  ['the_sleeper_below', 'The Sleeper Below', 'Barely a fish. It has been dreaming up the whole coast. You woke a corner of it.', 'eldritch', 260, 14, '#2b2540'],
  ['drowned_herald', 'Drowned Herald', 'Something very old sent this ahead to announce itself. It is still announcing.', 'eldritch', 120, 8, '#2b3a46'],
];

export const FISH_ITEMS: Record<string, ItemDef> = { ...NEW_FISH_ITEMS };
for (const [id, name, description, rarity, valueTeeth, valuePearls, color] of FISH_ITEM_SPECS) {
  FISH_ITEMS[id] = { id, name, category: 'fish', description, rarity, museumWing: 'ichthyology', valueTeeth, valuePearls, color };
}

export const BUG_ITEMS: Record<string, ItemDef> = {
  ...NEW_BUG_ITEMS,
  ...NEW_SEA_ITEMS,
  shore_crab: { id: 'shore_crab', name: 'Hollow-Shelled Shore Crab', category: 'bug', description: 'Scuttles sideways. Its shell is empty, and it is still very busy.', rarity: 'common', museumWing: 'entomology', valueTeeth: 7, valuePearls: 0, color: '#b3563a' },
  salt_scarab: { id: 'salt_scarab', name: 'Salt-Scarab', category: 'bug', description: 'A beetle crusted in brine crystals that clicks along to the tide.', rarity: 'uncommon', museumWing: 'entomology', valueTeeth: 14, valuePearls: 0, color: '#3f7a7a' },
  phosphor_centipede: { id: 'phosphor_centipede', name: 'Phosphor Centipede', category: 'bug', description: 'Glows a cold green wherever it has been. Wherever.', rarity: 'uncommon', museumWing: 'entomology', valueTeeth: 20, valuePearls: 1, color: '#b6e08a' },
};

export const ROD_ITEMS: Record<string, ItemDef> = {
  barnacle_iron_rod: { id: 'barnacle_iron_rod', name: 'Barnacle-Iron Rod', category: 'tool', description: 'Iron wound with live barnacles. Wider bite window; lures Huge shadows.', rarity: 'uncommon', rodTier: 1, valueTeeth: 40, valuePearls: 1, color: '#6d6e66' },
  abyssal_sinew_rod: { id: 'abyssal_sinew_rod', name: 'Abyssal Sinew Rod', category: 'tool', description: 'Strung with something that twitches. The widest bite window; calls up Anomalies.', rarity: 'eldritch', rodTier: 2, valueTeeth: 90, valuePearls: 3, color: '#7a3b2a' },
};
export const DRIFTWOOD_ROD_NAME = 'Driftwood Rod';
export const ROD_NAMES = [DRIFTWOOD_ROD_NAME, ROD_ITEMS.barnacle_iron_rod.name, ROD_ITEMS.abyssal_sinew_rod.name];
/** Hook window in seconds, lure radius in tiles and the share of rarer shadows that follow, per rod tier. */
export const ROD_STATS = [
  { window: 0.75, lure: 3.8 },
  { window: 0.95, lure: 4.6 },
  { window: 1.2, lure: 5.4 },
];

const f = (d: Omit<FishDef, 'tides'> & { tides?: FishDef['tides'] }): FishDef => d;

export const FISH_DEFS: FishDef[] = [
  // ---------------- Abyssal Grotto (zone 'abyss'): any season, the dark does not keep a calendar
  f({ id: 'fangtooth', shadow: 'small', shape: 'fish', seasons: ALL, phases: PH_ALL, zones: ['abyss'], weight: 12, cm: [14, 26], kg: [0.1, 0.5], rodMin: 0, quip: 'A Fangtooth! It cannot close its mouth. It looks embarrassed about that.' }),
  f({ id: 'barreleye', shadow: 'medium', shape: 'fish', seasons: ALL, phases: PH_ALL, zones: ['abyss'], weight: 9, cm: [12, 22], kg: [0.1, 0.4], rodMin: 0, quip: 'A Barreleye! You can see right through its head. It can see right through yours.' }),
  f({ id: 'gulper_eel', shadow: 'large', shape: 'long', seasons: ALL, phases: PH_ALL, zones: ['abyss'], weight: 7, cm: [90, 160], kg: [1, 4], rodMin: 1, quip: 'A Gulper Eel! All mouth, no regrets, a little bit of tail.' }),
  f({ id: 'deep_anglerfish', shadow: 'large', shape: 'fish', seasons: ALL, phases: ['dusk', 'witching', 'dawn'], zones: ['abyss'], weight: 6, cm: [40, 95], kg: [4, 20], rodMin: 1, quip: 'A Deep Anglerfish! The little lantern is the least frightening part.' }),
  f({ id: 'sunken_choir_angler', shadow: 'huge', shape: 'fish', seasons: ALL, phases: ['dusk', 'witching'], zones: ['abyss'], weight: 4, minDread: 30, cm: [140, 230], kg: [30, 110], rodMin: 1, horror: true, quip: 'A Sunken Choir-Angler! Seven lures, seven notes. Do not hum along.' }),
  f({ id: 'ink_veiled_lurker', shadow: 'large', shape: 'flat', seasons: ALL, phases: ['witching', 'dawn'], zones: ['abyss'], weight: 3, minDread: 45, cm: [80, 140], kg: [5, 18], rodMin: 1, horror: true, quip: 'An Ink-Veiled Lurker! It leaves a darker patch where it was. The patch is still looking.' }),
  f({ id: 'the_sleeper_below', shadow: 'anomaly', shape: 'anomaly', seasons: ALL, phases: ['witching'], zones: ['abyss'], weight: 1.2, minDread: 60, cm: [520, 900], kg: [300, 1200], rodMin: 2, horror: true, quip: 'THE SLEEPER BELOW. It rolled over. Somewhere above, a tide went the wrong way.' }),
  // ---------------- real coastal fish
  f({ id: 'sand_lance', shadow: 'tiny', shape: 'long', seasons: ['spring', 'summer', 'autumn'], phases: ['dawn', 'afternoon'], zones: ['surf', 'tidepool'], weight: 10, cm: [12, 22], kg: [0.01, 0.05], rodMin: 0, quip: 'A Sand Lance! Tiny, but it has big plans.' }),
  f({ id: 'rainbow_smelt', shadow: 'tiny', shape: 'fish', seasons: ['winter', 'spring'], phases: ['dawn', 'dusk'], zones: ['surf', 'tidepool', 'dock'], weight: 10, cm: [14, 24], kg: [0.02, 0.1], rodMin: 0, quip: 'A Rainbow Smelt. It smells like cucumbers. Why does it smell like cucumbers?' }),
  f({ id: 'atlantic_mackerel', shadow: 'small', shape: 'fish', seasons: ['spring', 'summer', 'autumn'], phases: ['dawn', 'afternoon', 'dusk'], zones: ['surf', 'dock'], weight: 12, cm: [26, 40], kg: [0.3, 0.9], rodMin: 0, quip: 'An Atlantic Mackerel! Holy mackerel. (Yes, really.)' }),
  f({ id: 'silver_hake', shadow: 'small', shape: 'fish', seasons: ['summer', 'autumn'], phases: ['dusk', 'witching'], zones: ['surf', 'dock'], weight: 8, cm: [25, 45], kg: [0.2, 0.9], rodMin: 0, quip: 'A Silver Hake. It looks like it heard something behind you.' }),
  f({ id: 'sea_robin', shadow: 'small', shape: 'fish', seasons: ['summer', 'autumn'], phases: ['afternoon', 'dusk'], zones: ['surf', 'dock', 'tidepool'], weight: 8, cm: [25, 40], kg: [0.3, 0.8], rodMin: 0, quip: 'A Sea Robin! It grumbled at you. That was rude, honestly.' }),
  f({ id: 'codling', shadow: 'small', shape: 'fish', seasons: ['spring', 'autumn', 'winter'], phases: ['dawn', 'afternoon', 'dusk'], zones: ['surf', 'dock'], weight: 12, cm: [28, 46], kg: [0.4, 1.2], rodMin: 0, quip: 'A Fog Codling. Mostly ordinary. Mostly.' }),
  f({ id: 'winter_flounder', shadow: 'medium', shape: 'flat', seasons: ['winter', 'spring'], phases: PH_ALL, zones: ['surf', 'dock'], weight: 12, cm: [25, 45], kg: [0.5, 1.5], rodMin: 0, quip: 'A Winter Flounder. Both eyes on you. Both. On one side.' }),
  f({ id: 'bluefish', shadow: 'medium', shape: 'fish', seasons: ['summer', 'autumn'], phases: ['dawn', 'afternoon', 'dusk'], zones: ['surf', 'dock'], weight: 9, cm: [40, 70], kg: [1.5, 6], rodMin: 0, quip: 'A Bluefish! Mind the teeth. Mind your fingers. Mind everything.' }),
  f({ id: 'three_eyed_haddock', shadow: 'medium', shape: 'fish', seasons: ['spring', 'autumn', 'winter'], phases: ['dusk', 'witching'], zones: ['surf', 'dock'], weight: 6, cm: [30, 55], kg: [0.6, 2.2], rodMin: 0, horror: true, quip: 'A Three-Eyed Haddock! All three are looking at the lantern. Then at you.' }),
  f({ id: 'lantern_eel', shadow: 'medium', shape: 'long', seasons: ['summer', 'autumn', 'winter'], phases: ['dusk', 'witching'], zones: ['surf', 'dock'], weight: 6, cm: [45, 90], kg: [0.8, 3], rodMin: 0, horror: true, quip: 'A Trench Lantern Eel! It is still dripping oil. Somehow it drips upward.' }),
  f({ id: 'striped_bass', shadow: 'large', shape: 'fish', seasons: ['spring', 'autumn'], phases: ['dawn', 'dusk', 'witching'], zones: ['surf', 'dock'], weight: 7, cm: [60, 110], kg: [3, 20], rodMin: 0, quip: 'A Striped Bass! It is bass-ically perfect.' }),
  f({ id: 'atlantic_cod', shadow: 'large', shape: 'fish', seasons: ['autumn', 'winter'], phases: PH_ALL, zones: ['surf', 'dock'], weight: 7, cm: [55, 100], kg: [2, 15], rodMin: 0, quip: 'An Atlantic Cod! Do not tell it what became of the other ones.' }),
  f({ id: 'monkfish', shadow: 'huge', shape: 'flat', seasons: ['autumn', 'winter'], phases: ['dusk', 'witching'], tides: ['high', 'rising'], zones: ['surf'], weight: 4, cm: [70, 120], kg: [8, 25], rodMin: 1, quip: 'A Monkfish! Mostly mouth. It has been waiting a long time to use it.' }),
  f({ id: 'giant_oarfish', shadow: 'huge', shape: 'long', seasons: ['winter', 'spring'], phases: ['dawn', 'witching'], zones: ['surf'], weight: 2, cm: [250, 450], kg: [40, 200], rodMin: 2, quip: 'A Giant Oarfish! Sailors called it an omen. Of what, nobody agreed.' }),
  f({ id: 'coelacanth', shadow: 'huge', shape: 'fish', seasons: ['summer', 'autumn'], phases: ['witching'], tides: ['low'], zones: ['surf'], weight: 2, cm: [120, 180], kg: [40, 90], rodMin: 2, quip: 'A Coelacanth! A living fossil. It looks unimpressed with the last 400 million years.' }),
  // ---------------- Lovecraftian horrors
  f({ id: 'ocular_lamprey', shadow: 'medium', shape: 'long', seasons: ['spring', 'autumn'], phases: ['dusk', 'witching'], zones: ['surf', 'dock'], weight: 5, minDread: 25, cm: [40, 80], kg: [0.4, 1.4], rodMin: 0, horror: true, quip: 'An Ocular Lamprey! The row of eyes along its back blinks out of sync. Blink. Blink. Blink.' }),
  f({ id: 'barnacle_crowned_hagfish', shadow: 'medium', shape: 'long', seasons: ['summer', 'autumn'], phases: ['afternoon', 'dusk'], zones: ['surf', 'dock', 'tidepool'], weight: 6, minDread: 15, cm: [45, 75], kg: [0.5, 1.6], rodMin: 0, horror: true, quip: 'A Barnacle-Crowned Hagfish! It oozes iridescent slime. It seems proud of the crown.' }),
  f({ id: 'whispering_pale_skate', shadow: 'large', shape: 'flat', seasons: ['autumn', 'winter'], phases: ['dawn', 'witching'], tides: ['low', 'rising'], zones: ['surf'], weight: 4, minDread: 30, cm: [60, 120], kg: [3, 14], rodMin: 1, horror: true, quip: 'A Whispering Pale Skate! Its belly has ribs. Familiar ones. It whispers your name wrong.' }),
  f({ id: 'six_jawed_trench_eel', shadow: 'anomaly', shape: 'anomaly', seasons: ['autumn', 'winter', 'spring'], phases: ['dusk', 'witching'], zones: ['surf'], weight: 3, minDread: 40, cm: [90, 160], kg: [4, 16], rodMin: 1, horror: true, quip: 'A Six-Jawed Trench Eel! The jaws unfold in order. Hinge, hinge, hinge, hinge, hinge, hinge.' }),
  f({ id: 'whispering_coelacanth', shadow: 'huge', shape: 'fish', seasons: ['summer', 'winter'], phases: ['witching'], tides: ['low'], zones: ['surf'], weight: 2, minDread: 35, cm: [130, 190], kg: [40, 95], rodMin: 2, horror: true, quip: 'A Choir-Gilled Coelacanth! It hums a chord. Do not resolve the chord.' }),
  f({ id: 'drowned_herald', shadow: 'anomaly', shape: 'anomaly', seasons: ALL, phases: ['witching'], zones: ['surf'], weight: 1.4, minDread: 65, cm: [300, 520], kg: [120, 480], rodMin: 2, horror: true, quip: 'THE DROWNED HERALD. It was announcing something. It would like to finish.' }),
];

FISH_DEFS.push(...NEW_FISH_DEFS);
export const FISH_BY_ID: Record<string, FishDef> = Object.fromEntries(FISH_DEFS.map((d) => [d.id, d]));

export const BUG_DEFS: BugDef[] = [
  { id: 'grave_moth', seasons: ALL, phases: ['dawn', 'dusk', 'witching'], weight: 10 },
  { id: 'shore_crab', seasons: ['spring', 'summer', 'autumn', 'winter'], phases: ['dawn', 'afternoon', 'dusk'], tides: ['low', 'rising'], weight: 10 },
  { id: 'salt_scarab', seasons: ['summer', 'autumn'], phases: ['afternoon', 'dusk'], weight: 8 },
  { id: 'luminescent_centipede', seasons: ['spring', 'summer', 'winter'], phases: PH_ALL, weight: 8 },
  { id: 'phosphor_centipede', seasons: ['autumn', 'winter', 'spring'], phases: ['dusk', 'witching'], weight: 7, horror: true },
  { id: 'whisper_beetle', seasons: ['autumn', 'winter'], phases: ['dawn', 'dusk', 'witching'], weight: 6, horror: true },
];
BUG_DEFS.push(...NEW_BUG_DEFS);
export const BUG_BY_ID: Record<string, BugDef> = Object.fromEntries(BUG_DEFS.map((d) => [d.id, d]));

export const PHASE_NAME: Record<TimePhase, string> = { dawn: 'Dawn', afternoon: 'Afternoon', dusk: 'Dusk', witching: 'Witching Hour' };
