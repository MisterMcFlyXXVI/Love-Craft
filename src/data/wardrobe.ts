import type { ItemDef } from '../types';

/**
 * Pass 7 wardrobe: ~90 wearables generated from style x palette tables (hats, cloaks, tops, accessories), stocked by the
 * Stitch-Sisters. Styles are drawn by shared low-poly builders in render3d/rosterFx.ts and tinted by the palette, so a hundred
 * garments cost only a few dozen lines of geometry. Ids are `wear_<style>_<palette>`.
 */
export type WearSlot = 'cloak' | 'hat' | 'top' | 'accessory';
export const WEAR_SLOTS: WearSlot[] = ['hat', 'top', 'cloak', 'accessory'];
export const SLOT_LABEL: Record<WearSlot, string> = { hat: 'Headgear', top: 'Tops', cloak: 'Cloaks & Slickers', accessory: 'Accessories' };

// key, name, colour, accent
type Pal = [string, string, string, string];
const PLAIN: Pal[] = [
  ['oilskin', 'Oilskin Yellow', '#d6a82e', '#7a5a14'], ['indigo', 'Indigo', '#2e3f7a', '#d8cfb8'], ['seagreen', 'Sea-Green', '#3b6b66', '#d8cfb8'], ['oxblood', 'Oxblood', '#6a2a2e', '#d9b46a'],
  ['oatmeal', 'Oatmeal', '#c8b898', '#6a5a44'], ['charcoal', 'Charcoal', '#3a3a42', '#b8b0a0'], ['heather', 'Heather', '#7a6a8a', '#e0d8c8'], ['rust', 'Rust', '#a8582a', '#e8d4a0'],
];
const RITUAL: Pal[] = [
  ['plum', 'Plum', '#4b2a5c', '#e0b84a'], ['bone', 'Bone', '#d8d0b0', '#6b3a3a'], ['void', 'Void', '#1e1a2a', '#9fd6ff'], ['ochre', 'Ochre', '#b8902a', '#2a1a14'], ['weedblack', 'Weed-Black', '#14221e', '#7ae8c8'],
];

// slot, style key, noun, blurb, base price, ritual, palette count
type Style = [WearSlot, string, string, string, number, boolean, number];
export const STYLES: Style[] = [
  ['hat', 'wool', 'Wool Cap', 'A chunky knit cap with a pompom. Warm enough for the Witching Hour, barely.', 22, false, 4],
  ['hat', 'beret', 'Painter\'s Beret', 'Worn at an angle that says you saw something, once, and painted it.', 24, false, 4],
  ['hat', 'tricorn', 'Tricorn', 'A three-cornered hat. One corner always points toward the sea.', 34, false, 4],
  ['hat', 'flat', 'Flat Cap', 'Dockside, dependable, impossible to lose to the wind. It is the wind that loses.', 20, false, 4],
  ['hat', 'bandana', 'Salt Bandana', 'Knotted behind the head. Sweat, spray and the occasional prayer.', 14, false, 4],
  ['hat', 'bonnet', 'Fog Bonnet', 'A frilled bonnet, tied under the chin against the damp.', 26, false, 3],
  ['hat', 'mitre', 'Tide-Priest Mitre', 'Tall, two-pointed, stitched with a wave pattern. Everyone defers to it.', 70, true, 3],
  ['hat', 'cultist', 'Pointed Hood', 'A tall pointed hood, eye-line shadowed. Nobody asks. Nobody wants to.', 62, true, 3],
  ['top', 'sweater', 'Fisherman Sweater', 'Cable-knit in a pattern unique to the knitter\'s drowned relatives.', 34, false, 4],
  ['top', 'vest', 'Oilcloth Vest', 'Stiff oilcloth with brass snaps. Shrugs off a wave.', 28, false, 4],
  ['top', 'tunic', 'Lamplighter Tunic', 'Belted wool with deep pockets for wicks, matches and small regrets.', 30, false, 4],
  ['top', 'smock', 'Net-Mender Smock', 'A loose canvas smock. Salt fibres in the weave glitter when the lamps are low.', 26, false, 3],
  ['top', 'jerkin', 'Laced Jerkin', 'Leather and lacing, in the style of the people who lived here first.', 36, false, 3],
  ['top', 'habit', 'Ritual Habit', 'A plain robe-top with a sigil over the heart. The sigil does not rest.', 64, true, 3],
  ['cloak', 'cape', 'Short Cape', 'A short cape for walking the pier. It is, technically, only for show.', 30, false, 3],
  ['cloak', 'poncho', 'Rain Poncho', 'A squared poncho in heavy wool. Poncho-shaped fog follows you in.', 32, false, 3],
  ['cloak', 'coat', 'Harbour Greatcoat', 'A six-button coat with a collar like a headland. Impossible to be cold in.', 48, false, 3],
  ['cloak', 'shawl', 'Widow\'s Shawl', 'A fringed shawl in dark wool. It remembers everyone it has been worn for.', 36, false, 3],
  ['cloak', 'robe', 'Ritual Robe', 'Floor-length, hooded, hemmed in the wrong direction. Fits better than it should.', 74, true, 3],
  ['accessory', 'scarf', 'Long Scarf', 'A scarf long enough to be a minor navigational hazard.', 16, false, 4],
  ['accessory', 'pendant', 'Salt-Glass Pendant', 'Green glass on a cord. Hold it up and the sea is on the other side.', 28, false, 3],
  ['accessory', 'eyepatch', 'Eyepatch', 'It does not cover an injury. It covers something that wants to look.', 18, false, 3],
  ['accessory', 'spectacles', 'Brass Spectacles', 'Round, brass-rimmed, and a half-step too good at reading you back.', 30, false, 3],
  ['accessory', 'charm', 'Lantern Charm', 'A tiny brass lantern at the hip. The flame inside is real. It has never gone out.', 36, false, 3],
  ['accessory', 'mask', 'Gull-Bone Mask', 'A white half-mask carved from the breast-bone of a bird that did not want to be asked.', 58, true, 3],
];

export interface WearRow { id: string; slot: WearSlot; style: string; name: string; color: string; accent: string; description: string; price: number; ritual: boolean }
export const WEAR_ROWS: WearRow[] = [];
STYLES.forEach(([slot, style, noun, blurb, base, ritual, n], si) => {
  const pal = ritual ? RITUAL : PLAIN;
  for (let j = 0; j < n; j++) {
    const p = pal[(si * 3 + j * 2) % pal.length];
    WEAR_ROWS.push({ id: `wear_${style}_${p[0]}`, slot, style, name: `${p[1]} ${noun}`, color: p[2], accent: p[3], description: blurb, price: base + (j % 2) * 3, ritual });
  }
});

export const WEAR_ITEMS: Record<string, ItemDef> = Object.fromEntries(WEAR_ROWS.map((r) => [r.id, {
  id: r.id, name: r.name, category: 'crafted', rarity: r.ritual ? 'eldritch' : r.price > 34 ? 'uncommon' : 'common', description: r.description,
  valueTeeth: Math.round(r.price * 0.4), valuePearls: 0, color: r.color, wear: { slot: r.slot, color: r.color, accent: r.accent, style: r.style },
} as ItemDef]));
