import type { ItemDef, RecipeDef } from '../types';
import { EXTRA_PIECES } from './artGen';
import { WEAR_ITEMS, WEAR_ROWS } from './wardrobe';

/**
 * Pass 6 items: Quillon's rare pieces (genuine + forged twins), Stitch-Sister wearables, bait, oddities,
 * rugs and the celestial / wisp placeables. No dependency on ITEMS so catalog.ts can merge it.
 */

// ---------------------------------------------------------------- Quillon's rare pieces
export interface Piece {
  id: string;
  name: string;
  kind: 'painting' | 'idol' | 'carving';
  /** Pass 7: motif-driven SVG (see artGen.ts), whether a forgery exists, and the two tell types for marks 1 and 2. */
  motif?: 'tower' | 'portrait' | 'wreck' | 'orchard' | 'still' | 'night' | 'fog' | 'bird' | 'ship' | 'kraken' | 'mask' | 'comb' | 'idol' | 'twins' | 'bearer' | 'crown';
  fakeable?: boolean;
  tells?: [string, string];
  price: number;
  color: string;
  /** What Mordecai's catalogue records, versus what a forgery gets wrong. The same three marks appear in the inspection view. */
  marks: Array<{ key: string; real: string; fake: string }>;
  blurb: string;
}
export const PIECES: Piece[] = [
  { id: 'duchess', name: 'Portrait of the Drowned Duchess', kind: 'painting', price: 120, color: '#6b4e6e', blurb: 'Oil on salt-warped board. She is looking at whoever is not looking at her.', marks: [
    { key: 'Signature', real: 'S. Vael', fake: 'S. Veal' },
    { key: 'Craquelure', real: 'Fine vertical cracks, with the grain', fake: 'A neat square grid; varnish still tacky' },
    { key: 'Pearls at her throat', real: 'Three', fake: 'Four' }] },
  { id: 'tides', name: 'The Thirteenth Tide', kind: 'painting', price: 105, color: '#3f6470', blurb: 'A seascape with one wave too many. Hung wrong, it hangs correctly.', marks: [
    { key: 'Signature', real: 'M. Orrin', fake: 'M. Orrim' },
    { key: 'Horizon', real: 'Thirteen wave-crests', fake: 'Twelve wave-crests' },
    { key: 'Frame', real: 'Pegged oak, tide-stained', fake: 'Glued pine, stained with tea' }] },
  { id: 'lamps', name: 'Triptych of Lamps', kind: 'painting', price: 95, color: '#b08a3c', blurb: 'Three panels of lanterns at sea. In the third, one of them is lit from outside.', marks: [
    { key: 'Signature', real: 'T. Hale', fake: 'T. Hall' },
    { key: 'Lit lanterns', real: 'Seven', fake: 'Eight' },
    { key: 'Pigment', real: 'Dull ochre, cracked at the edges', fake: 'Bright ochre, smells of fresh paint' }] },
  { id: 'mother', name: 'Idol of the Brine Mother', kind: 'idol', price: 140, color: '#4d5e57', blurb: 'Basalt. Cold in summer. She has too many arms and wants you to count them.', marks: [
    { key: 'Eyes', real: 'Three, in a downward triangle', fake: 'Four, in a square' },
    { key: 'Tool marks', real: 'Chisel scars under the base', fake: 'A smooth mould seam round the middle' },
    { key: 'Weight', real: 'Heavy and cold', fake: 'Light and faintly warm (resin)' }] },
  { id: 'nine', name: 'The Hollow Nine', kind: 'idol', price: 110, color: '#8a7a5a', blurb: 'Nine tiny figures carved on one bone. They are not all facing the same way.', marks: [
    { key: 'Eyes', real: 'Two on each figure', fake: 'Three on the last one' },
    { key: 'Material', real: 'Whalebone, yellowed in the grain', fake: 'Plastercast, yellowed with tea' },
    { key: 'Maker\'s notch', real: 'Present, worn smooth', fake: 'Absent' }] },
  { id: 'cormorant', name: 'The Pale Cormorant', kind: 'idol', price: 90, color: '#c9c2b0', blurb: 'A carved bird with its beak shut tight. If you tap it, something inside taps back.', marks: [
    { key: 'Eyes', real: 'One, on the left', fake: 'Two' },
    { key: 'Patina', real: 'Green verdigris in the seams', fake: 'Painted-on green' },
    { key: 'Weight', real: 'Heavy, solid brass', fake: 'Hollow; rings like a bell' }] },
];
PIECES.push(...EXTRA_PIECES);
export const PIECE_BY_ID: Record<string, Piece> = Object.fromEntries(PIECES.map((p) => [p.id, p]));
export const pieceItemId = (pieceId: string, fake: boolean): string => `piece_${pieceId}${fake ? '_fake' : ''}`;
export function parsePieceItem(itemId: string): { piece: Piece; fake: boolean } | null {
  const m = /^piece_([a-z]+?)(_fake)?$/.exec(itemId);
  const piece = m ? PIECE_BY_ID[m[1]] : undefined;
  return m && piece ? { piece, fake: !!m[2] } : null;
}

const pieceItems = (): Record<string, ItemDef> => {
  const out: Record<string, ItemDef> = {};
  for (const p of PIECES) {
    out[pieceItemId(p.id, false)] = {
      id: pieceItemId(p.id, false), name: p.name, category: 'relic', rarity: 'eldritch', museumWing: 'lithic',
      description: `${p.blurb} Provenance: Quillon Vane (look closely, then ask Mordecai).`, valueTeeth: Math.round(p.price * 0.55), valuePearls: 2, color: p.color,
    };
    if (p.fakeable === false) continue;
    out[pieceItemId(p.id, true)] = {
      id: pieceItemId(p.id, true), name: p.name, category: 'relic', rarity: 'eldritch',
      description: `${p.blurb} Provenance: Quillon Vane (look closely, then ask Mordecai).`, valueTeeth: 5, valuePearls: 0, color: p.color,
    };
  }
  return out;
};

// ---------------------------------------------------------------- Stitch-Sisters
const wear = (id: string, name: string, slot: 'cloak' | 'hat', style: string, color: string, accent: string, description: string, teeth: number): ItemDef => ({
  id, name, category: 'crafted', rarity: teeth > 70 ? 'eldritch' : teeth > 30 ? 'uncommon' : 'common', description, valueTeeth: Math.round(teeth * 0.4), valuePearls: 0, color,
  wear: { slot, color, accent, style },
});
export interface GarmentStock { id: string; price: number; rapport: number }
/** Everything the Stitch-Sisters sell; `rapport` is the Selene friendship required for the custom vestments. */
export const GARMENTS: GarmentStock[] = [
  { id: 'wear_slicker', price: 36, rapport: 0 }, { id: 'wear_tide_cloak', price: 44, rapport: 0 }, { id: 'wear_mourner_hood', price: 40, rapport: 0 },
  { id: 'wear_souwester', price: 26, rapport: 0 }, { id: 'wear_lamp_cap', price: 30, rapport: 0 }, { id: 'wear_barnacle_crown', price: 55, rapport: 0 },
  { id: 'wear_vigil_cloak', price: 70, rapport: 2 }, { id: 'wear_starlit_hood', price: 85, rapport: 4 }, { id: 'wear_cantor_mantle', price: 120, rapport: 6 },
];
GARMENTS.push(...WEAR_ROWS.map((r) => ({ id: r.id, price: r.price, rapport: 0 })));
const wearables: Record<string, ItemDef> = {
  wear_slicker: wear('wear_slicker', 'Oilskin Slicker', 'cloak', 'slicker', '#d6a82e', '#7a5a14', 'Bright yellow oilskin. Keeps the fog off and the gulls honest.', 36),
  wear_tide_cloak: wear('wear_tide_cloak', 'Indigo Tide-Cloak', 'cloak', 'cloak', '#2e3f7a', '#d8cfb8', 'Long, heavy, hemmed with salt crystals that jingle when you do not.', 44),
  wear_mourner_hood: wear('wear_mourner_hood', "Mourner's Hood", 'hat', 'hood', '#4a4752', '#b8b0a0', 'A grey peaked hood with a veil. Nobody has died. Yet.', 40),
  wear_souwester: wear('wear_souwester', "Sou'wester", 'hat', 'souwester', '#d6a82e', '#7a5a14', 'The brim is wider at the back. For the drips.', 26),
  wear_lamp_cap: wear('wear_lamp_cap', "Lamp-Keeper's Cap", 'hat', 'cap', '#2f3f58', '#c9a24a', 'Navy wool with a brass buckle. Smells faintly of lamp oil.', 30),
  wear_barnacle_crown: wear('wear_barnacle_crown', 'Barnacle Crown', 'hat', 'crown', '#8a8f86', '#e8dcb8', 'Grown, not made. Heavier than it looks and slightly damp.', 55),
  wear_vigil_cloak: wear('wear_vigil_cloak', 'Vigil Cloak', 'cloak', 'cloak', '#4b2a5c', '#e0b84a', "Selene's own pattern: plum wool, gold thread in the shape of a lighthouse beam.", 70),
  wear_starlit_hood: wear('wear_starlit_hood', 'Starlit Hood', 'hat', 'hood', '#1e2540', '#9fd6ff', 'Midnight blue with pinprick stitching. Stand still and the stars appear to rotate.', 85),
  wear_cantor_mantle: wear('wear_cantor_mantle', "Cantor's Mantle", 'cloak', 'mantle', '#d8d0b0', '#6b3a3a', 'Bone-white wool with a long red hem. Made for someone who sings to the sea. Fits you.', 120),
};

// ---------------------------------------------------------------- bait, oddities, rugs, placeables
const baitItem = (id: string, name: string, boost: number, casts: number, description: string, color: string, teeth: number): ItemDef => ({
  id, name, category: 'material', rarity: boost > 2 ? 'eldritch' : 'common', description, valueTeeth: Math.round(teeth * 0.4), valuePearls: 0, color, bait: { boost, casts },
});
const rug = (id: string, name: string, kind: 'woven' | 'braid' | 'eye' | 'weeping' | 'stripe' | 'diamond' | 'round', color: string, trim: string, description: string, rarity: ItemDef['rarity'], teeth: number): ItemDef => ({
  id, name, category: 'crafted', rarity, placeable: true, devotionBonus: kind === 'eye' || kind === 'weeping' ? 9 : 3, description, valueTeeth: Math.round(teeth * 0.4), valuePearls: 0, color,
  prop: { rug: { color, trim, kind }, ...(kind === 'eye' ? { whisper: { range: 1.8, dread: 0.5, lines: ['...the pattern is looking up...', '...it follows your feet...'] } } : kind === 'weeping' ? { whisper: { range: 1.6, dread: 0.4, lines: ['...it is damp again...', '...do not step on the tears...'] } } : {}) },
});
const placed = (id: string, name: string, rarity: ItemDef['rarity'], color: string, description: string, prop: NonNullable<ItemDef['prop']>, devotionBonus = 8): ItemDef =>
  ({ id, name, category: 'crafted', rarity, placeable: true, devotionBonus, description, prop, valueTeeth: 30, valuePearls: 1, color });

export const ROSTER_ITEMS: Record<string, ItemDef> = {
  ...pieceItems(),
  ...wearables,
  ...WEAR_ITEMS,
  bait_ragworm: baitItem('bait_ragworm', 'Salt Ragworm Tin', 1.5, 4, 'Wriggles in brine. Use from the Bag: the next 4 casts draw shadows in 1.5x faster.', '#c0705a', 18),
  bait_lantern_grub: baitItem('bait_lantern_grub', 'Lantern-Grub Jar', 1.9, 3, 'Glows faintly green. Use: the next 3 casts draw shadows in nearly twice as fast.', '#a9d86a', 28),
  bait_void_chum: baitItem('bait_void_chum', 'Void-Chum Bucket', 2.5, 3, 'You will not like the smell. The fish will adore it. Use: the next 3 casts, 2.5x draw.', '#4e585f', 44),
  oddity_tide_globe: { id: 'oddity_tide_globe', name: 'Pocket Tide-Globe', category: 'crafted', rarity: 'uncommon', description: 'A glass globe with a tiny tide that is never quite in sync with the real one. Use: +10 Sanity.', use: { sanity: 10 }, valueTeeth: 14, valuePearls: 0, color: '#8fb8d8' },
  oddity_clock_gull: { id: 'oddity_clock_gull', name: 'Clockwork Gull', category: 'crafted', rarity: 'uncommon', description: 'It winds itself when you are not watching. Use: -5 Dread, +1 Devotion.', use: { dread: -5, devotion: 1 }, valueTeeth: 16, valuePearls: 0, color: '#c9b79c' },
  oddity_bottled_fog: { id: 'oddity_bottled_fog', name: 'Bottled Fog', category: 'crafted', rarity: 'eldritch', description: 'It presses against the cork. Use: -12 Dread, -4 Sanity. (It remembers where it has been.)', use: { dread: -12, sanity: -4 }, valueTeeth: 20, valuePearls: 1, color: '#bcc7cc' },
  rug_tide_woven: rug('rug_tide_woven', 'Tide-Woven Rug', 'woven', '#3f6470', '#d8cfb8', 'Teal wool in a wave pattern. Walkable, warm, and only slightly moving.', 'common', 30),
  rug_salt_braid: rug('rug_salt_braid', 'Salt-Braid Mat', 'braid', '#b08a3c', '#6b4528', 'Rope braided into a spiral. It looks like a clock face if you squint.', 'common', 24),
  rug_eye_deep: rug('rug_eye_deep', 'Eye-of-the-Deep Rug', 'eye', '#2a3a4a', '#d9a43d', 'A great woven pupil in a dark iris. When you walk across it the pupil drifts after you.', 'eldritch', 60),
  rug_weeping: rug('rug_weeping', 'Weeping Runner', 'weeping', '#5a4a6a', '#9fb8d8', 'Sodden wool runner that never dries. The dampness gathers in the shape of tears.', 'eldritch', 52),
  ...Object.fromEntries(([
    ['rug_dune_woven', 'Dune-Weave Rug', 'woven', '#c8a870', '#6a4a30', 'Sand-and-brown wool in a ripple pattern.', 28],
    ['rug_kelp_woven', 'Kelp-Weave Rug', 'woven', '#4a7a58', '#d8cfa8', 'Green wool in a swaying pattern that sways, a little.', 30],
    ['rug_ember_woven', 'Ember-Weave Rug', 'woven', '#a8582a', '#e8d4a0', 'Rust and gold. A hearth rug for rooms that lack a hearth.', 32],
    ['rug_harbour_woven', 'Harbour-Weave Rug', 'woven', '#2e3f6a', '#e8e4d8', 'Navy with a cream border of tiny moorings.', 34],
    ['rug_rope_braid', 'Hemp Rope Mat', 'braid', '#b8986a', '#7a5a32', 'A braided doormat of old mooring rope.', 22],
    ['rug_sail_braid', 'Sailcloth Braid Mat', 'braid', '#e0d8c0', '#4a6a9a', 'Patched sailcloth braided in blue and white.', 26],
    ['rug_moss_braid', 'Moss Braid Mat', 'braid', '#6a8a5a', '#3a4a2e', 'A green-wool braid, soft as a lawn.', 24],
    ['rug_lighthouse_runner', 'Lighthouse Runner', 'stripe', '#e8e4d8', '#b83a32', 'A long red-and-white runner. Always points toward the door.', 34],
    ['rug_fisher_stripe', 'Fisher-Stripe Runner', 'stripe', '#2e3f6a', '#e8dcb8', 'Navy and cream, like a very tidy sweater on the floor.', 32],
    ['rug_plum_runner', 'Plum Velvet Runner', 'stripe', '#4b2a5c', '#c8a850', 'Plum and gold. Quietly expensive-looking.', 44],
    ['rug_harlequin', 'Harlequin Rug', 'diamond', '#3a8a8a', '#d9a43d', 'Teal and ochre diamonds. Playful, in a nautical way.', 38],
    ['rug_gothic_diamond', 'Blackwood Diamond Rug', 'diamond', '#1e1a22', '#7a5a9a', 'Black wool, violet diamond lattice. Cosy and dire.', 46],
    ['rug_cottage_diamond', 'Cottage Quilt Rug', 'diamond', '#e8dcc0', '#8aa070', 'A quilted diamond rug in cream and sage.', 36],
    ['rug_pearl_round', 'Pearl Round Rug', 'round', '#e8e0d0', '#3a8a8a', 'A big round rug the colour of the inside of a shell.', 40],
    ['rug_hearth_round', 'Hearth Round Rug', 'round', '#6a2a2e', '#d8b45a', 'Oxblood with a gold ring. The cat would like it.', 42],
    ['rug_tidepool_round', 'Tide-Pool Round Rug', 'round', '#4a7aa8', '#c8e0e8', 'Blue concentric rings. Step onto it and you slow down.', 38],
  ] as const).map(([id, name, kind, c, t, d, teeth]) => [id, rug(id, name, kind, c, t, d, 'common', teeth)])),
  rug_blink_runner: rug('rug_blink_runner', 'Blinking Runner', 'eye', '#3a2a5a', '#d9a43d', 'A purple runner with a great gold iris. It blinks when you stop looking.', 'eldritch', 64),
  rug_tearstain: rug('rug_tearstain', 'Tear-Stained Rug', 'weeping', '#7a8088', '#8aa8c8', 'A grey rug with a slow dark tide-line that never reaches the edge.', 'eldritch', 54),
  gramophone: placed('gramophone', 'Sanctum Gramophone', 'uncommon', '#b89a4a', 'A brass-horned gramophone. Press E beside it to play any song Gideon has taught you. The horn leans toward whoever is listening.', { whisper: { range: 1.2, dread: 0.0, lines: ['...a little louder, if you would...'] } }, 4),
  astral_lantern: placed('astral_lantern', 'Astral Lantern', 'eldritch', '#9fd6ff', 'Glass pricked with constellations that are not in the sky. Casts a cold white pool of light.', { light: { i: 1.25, radius: 3.0, color: '#bfe4ff', flicker: 0.05 } }, 12),
  void_orrery: placed('void_orrery', 'Void Orrery', 'eldritch', '#6a5aa8', 'Rings of black brass turning around nothing. The nothing is heavier than it should be.', { light: { i: 0.6, radius: 2.0, color: '#b49aff', flicker: 0.1 }, whisper: { range: 2.2, dread: 0.9, lines: ['...one more orbit and I know your name...', '...the centre is hungry...'] } }, 15),
  tidal_censer: placed('tidal_censer', 'Tidal Censer', 'eldritch', '#6ac0a8', 'A hanging censer that smokes in time with the tide. The smoke leans toward the sea.', { light: { i: 0.9, radius: 2.4, color: '#8fe6c8', flicker: 0.16 } }, 14),
  mote_lamp: placed('mote_lamp', 'Mote-Lamp', 'uncommon', '#ffe9a8', 'A bottle holding a single warm Soul-Mote. It hums a lullaby you almost remember.', { light: { i: 1.15, radius: 2.8, color: '#ffe0a0', flicker: 0.04 } }, 8),
  mote_jar: placed('mote_jar', 'Hollow Mote-Jar', 'eldritch', '#9fe0c0', 'The motes in this jar have turned to face you. They are counting. They do not stop at five.', { light: { i: 0.8, radius: 2.2, color: '#a0ffd0', flicker: 0.2 }, whisper: { range: 2.4, dread: 1.1, lines: ['...five of us, and one of you...', '...we remember the keeper before you...'] } }, 16),
};

export const ROSTER_RECIPES: RecipeDef[] = [
  { id: 'craft_gramophone', category: 'sanctum', resultId: 'gramophone', name: 'Sanctum Gramophone', ingredients: [{ itemId: 'brass_scrap', qty: 2 }, { itemId: 'driftwood', qty: 2 }, { itemId: 'sea_glass', qty: 1 }], devotionReq: 4, manorReq: 0, description: 'A horn, a crank, and a very patient needle. Plays the songs you have learned.' },
  { id: 'craft_astral_lantern', category: 'outdoor', resultId: 'astral_lantern', name: 'Astral Lantern', ingredients: [{ itemId: 'ocular_lens', qty: 1 }, { itemId: 'sea_glass', qty: 2 }, { itemId: 'brass_scrap', qty: 1 }], devotionReq: 0, manorReq: 0, blueprint: 'astral_lantern', description: "Vespera's first night-lesson: a lantern that burns pale starlight." },
  { id: 'craft_void_orrery', category: 'sanctum', resultId: 'void_orrery', name: 'Void Orrery', ingredients: [{ itemId: 'rusted_relic', qty: 1 }, { itemId: 'ocular_lens', qty: 2 }, { itemId: 'pearl_oyster', qty: 1 }], devotionReq: 8, manorReq: 1, blueprint: 'void_orrery', description: "Vespera's second night-lesson: orbits around a nothing that listens." },
  { id: 'craft_tidal_censer', category: 'outdoor', resultId: 'tidal_censer', name: 'Tidal Censer', ingredients: [{ itemId: 'brass_scrap', qty: 2 }, { itemId: 'hagfish_slime', qty: 1 }, { itemId: 'whalebone', qty: 1 }], devotionReq: 10, manorReq: 1, blueprint: 'tidal_censer', description: "Vespera's third night-lesson: incense that leans toward the moon-pulled sea." },
];
