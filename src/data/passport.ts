import type { EyeStyle, HairStyle, HeadLook, MouthStyle, NoseStyle, SigilStyle } from '../render3d/charHeads';
import type { PassportSave, SaveState } from '../types';

/**
 * Pass 21: ACNH-style Arrival Passport. Pure data + validation for the player's identity (name, birthday / tide-sign)
 * and look (brine tone, hair / hood / crest, eyes, nose & mouth, cheek blush and face-paint sigils).
 * No save version bump: an older v13 save has no `passport` block and normalizes to the legacy look (creator seen),
 * which is exactly the current player head (human shell tone, chestnut cap hair, round eyes, smile, round ears).
 *
 * Unlockable packs are earned in play (Devotion, tithe instalments, visitor/friendship milestones, the Grotto or the
 * Reliquary) and persisted in `passport.packs`; `refreshPassportUnlocks` recomputes them safely on load and on open.
 */
export type PackId = 'shore' | 'devotion' | 'tithe' | 'visitors' | 'abyss';
export const ALL_PACK_IDS: readonly PackId[] = ['shore', 'devotion', 'tithe', 'visitors', 'abyss'];
/** Devotion needed for the Salt-Brine Pack (a new save starts at 12; rituals, archive readings, the cellar circle and crafting add more). */
export const DEVOTION_PACK_AT = 20;
export const MAX_NAME = 16;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export interface PassportPackDef {
  id: PackId;
  label: string;
  /** How to unlock it (shown while locked). */
  how: string;
  /** What it adds (shown once unlocked). */
  reward: string;
}
export const PASSPORT_PACKS: readonly PassportPackDef[] = [
  { id: 'shore', label: 'Shore Pack', how: 'Always yours.', reward: 'Keeper\'s cap, bob, bun, tuft, long and shorn hair; shell, peach, umber and pale tones; round, drowsy and beady eyes; smile or set mouth; button or soft nose; rose blush.' },
  { id: 'devotion', label: 'Salt-Brine Pack', how: 'Reach 20 Devotion (rituals, archive readings, the cellar circle and crafting add Devotion).', reward: 'Tide-Wave hair, kelp / sea-glass / plum colours, brine and lilac tones, bright and glass eyes, sea blush, Tide-Wave paint.' },
  { id: 'tithe', label: 'Tithe-House Pack', how: 'Pay one tithe instalment to Broker Obediah Marsh.', reward: 'Cloth Hood, brass and rose colours, ochre blush, the Waking Eye sigil and brass paint.' },
  { id: 'visitors', label: 'Visitors\' Pack', how: 'Earn a friendship or visitor milestone (villager milestone, Stitch-Sisters rapport, Keziah\'s lessons or Lavinia\'s songs).', reward: 'Fin Crest, coral and moon colours, cat smile, freckles, plum blush and the Star Chart sigil.' },
  { id: 'abyss', label: 'Abyssal Pack', how: 'Descend into the Abyssal Grotto, or donate five finds to the Reliquary.', reward: 'Abyssal brine tone, void and brine colours, slit eyes, verdigris paint and the Hollow Rune.' },
];
export const PACK_LABEL: Record<string, string> = Object.fromEntries(PASSPORT_PACKS.map((p) => [p.id, p.label]));

export interface PassportChoice {
  /** Style id, or the hex value for colour swatches. */
  id: string;
  label: string;
  /** Swatch colour when the option is a colour. */
  hex?: string;
  pack: PackId;
}

export const SKINS: readonly PassportChoice[] = [
  { id: '#f6cfa8', label: 'Shell', hex: '#f6cfa8', pack: 'shore' },
  { id: '#f2b58f', label: 'Peach', hex: '#f2b58f', pack: 'shore' },
  { id: '#b9794f', label: 'Umber', hex: '#b9794f', pack: 'shore' },
  { id: '#f3e4d0', label: 'Pale', hex: '#f3e4d0', pack: 'shore' },
  { id: '#7a4a35', label: 'Deep Umber', hex: '#7a4a35', pack: 'devotion' },
  { id: '#b4dccf', label: 'Brine', hex: '#b4dccf', pack: 'devotion' },
  { id: '#dcc0ea', label: 'Lilac Brine', hex: '#dcc0ea', pack: 'devotion' },
  { id: '#ecd09a', label: 'Carapace', hex: '#ecd09a', pack: 'devotion' },
  { id: '#7fa8b8', label: 'Abyssal', hex: '#7fa8b8', pack: 'abyss' },
];
export const HAIR_STYLES: readonly PassportChoice[] = [
  { id: 'cap', label: 'Keeper\'s Cap', pack: 'shore' },
  { id: 'bob', label: 'Bob', pack: 'shore' },
  { id: 'bun', label: 'Bun', pack: 'shore' },
  { id: 'tuft', label: 'Tuft', pack: 'shore' },
  { id: 'long', label: 'Long', pack: 'shore' },
  { id: 'bald', label: 'Shorn', pack: 'shore' },
  { id: 'wave', label: 'Tide Wave', pack: 'devotion' },
  { id: 'hood', label: 'Cloth Hood', pack: 'tithe' },
  { id: 'crest', label: 'Fin Crest', pack: 'visitors' },
];
export const HAIR_COLORS: readonly PassportChoice[] = [
  { id: '#6a4026', label: 'Chestnut', hex: '#6a4026', pack: 'shore' },
  { id: '#2f2a33', label: 'Ink', hex: '#2f2a33', pack: 'shore' },
  { id: '#c9a565', label: 'Sand', hex: '#c9a565', pack: 'shore' },
  { id: '#e9e2cc', label: 'Salt', hex: '#e9e2cc', pack: 'shore' },
  { id: '#a5523a', label: 'Rust', hex: '#a5523a', pack: 'shore' },
  { id: '#4f7b4a', label: 'Kelp', hex: '#4f7b4a', pack: 'devotion' },
  { id: '#3f7f8a', label: 'Sea Glass', hex: '#3f7f8a', pack: 'devotion' },
  { id: '#6c4472', label: 'Plum', hex: '#6c4472', pack: 'devotion' },
  { id: '#b8873c', label: 'Brass', hex: '#b8873c', pack: 'tithe' },
  { id: '#b1616e', label: 'Rose', hex: '#b1616e', pack: 'tithe' },
  { id: '#e2664f', label: 'Coral', hex: '#e2664f', pack: 'visitors' },
  { id: '#cfd6ee', label: 'Moon', hex: '#cfd6ee', pack: 'visitors' },
  { id: '#3a3550', label: 'Void', hex: '#3a3550', pack: 'abyss' },
  { id: '#7fb6c9', label: 'Brine', hex: '#7fb6c9', pack: 'abyss' },
];
export const EYE_SHAPES: readonly PassportChoice[] = [
  { id: 'round', label: 'Round', pack: 'shore' },
  { id: 'sleepy', label: 'Drowsy', pack: 'shore' },
  { id: 'beady', label: 'Beady', pack: 'shore' },
  { id: 'wide', label: 'Bright', pack: 'devotion' },
  { id: 'goggle', label: 'Glass', pack: 'devotion' },
  { id: 'slit', label: 'Slit', pack: 'abyss' },
];
export const EYE_COLORS: readonly PassportChoice[] = [
  { id: '#2a1f2d', label: 'Ink', hex: '#2a1f2d', pack: 'shore' },
  { id: '#2f6a5a', label: 'Moss', hex: '#2f6a5a', pack: 'shore' },
  { id: '#7a5a2a', label: 'Amber', hex: '#7a5a2a', pack: 'shore' },
  { id: '#2f6a8a', label: 'Tide', hex: '#2f6a8a', pack: 'devotion' },
  { id: '#6a4a8a', label: 'Violet', hex: '#6a4a8a', pack: 'devotion' },
  { id: '#4fc9a8', label: 'Glow', hex: '#4fc9a8', pack: 'abyss' },
];
export const MOUTHS: readonly PassportChoice[] = [
  { id: 'smile', label: 'Gentle Smile', pack: 'shore' },
  { id: 'flat', label: 'Set Mouth', pack: 'shore' },
  { id: 'cat', label: 'Cat Smile', pack: 'visitors' },
];
export const NOSES: readonly PassportChoice[] = [
  { id: 'button', label: 'Button Nose', pack: 'shore' },
  { id: 'soft', label: 'Soft Nose', pack: 'shore' },
  { id: 'freckle', label: 'Freckled', pack: 'visitors' },
];
export const BLUSHES: readonly PassportChoice[] = [
  { id: '#f29a8c', label: 'Rose', hex: '#f29a8c', pack: 'shore' },
  { id: '#e97f6a', label: 'Coral', hex: '#e97f6a', pack: 'shore' },
  { id: '#e8b06a', label: 'Sun', hex: '#e8b06a', pack: 'shore' },
  { id: '#7fb6c9', label: 'Sea', hex: '#7fb6c9', pack: 'devotion' },
  { id: '#b98ac9', label: 'Plum', hex: '#b98ac9', pack: 'visitors' },
];
export const SIGILS: readonly PassportChoice[] = [
  { id: 'none', label: 'Clean Cheeks', pack: 'shore' },
  { id: 'wave', label: 'Tide Wave', pack: 'devotion' },
  { id: 'eye', label: 'Waking Eye', pack: 'tithe' },
  { id: 'star', label: 'Star Chart', pack: 'visitors' },
  { id: 'rune', label: 'Hollow Rune', pack: 'abyss' },
];
export const SIGIL_COLORS: readonly PassportChoice[] = [
  { id: '#7fb6c9', label: 'Sea', hex: '#7fb6c9', pack: 'shore' },
  { id: '#d9864a', label: 'Ochre', hex: '#d9864a', pack: 'shore' },
  { id: '#f2e3a4', label: 'Bone', hex: '#f2e3a4', pack: 'shore' },
  { id: '#d9b14a', label: 'Brass', hex: '#d9b14a', pack: 'tithe' },
  { id: '#6fe0c0', label: 'Verdigris', hex: '#6fe0c0', pack: 'abyss' },
];

// ---------------------------------------------------------------- tide-signs
export interface TideSign {
  name: string;
  omen: string;
}
/** The twelve tide-signs in calendar order, starting at the Winter lantern (Dec 22). */
const TIDE_SIGNS: ReadonlyArray<TideSign & { from: number; to: number }> = [
  { name: 'The Lantern', omen: 'A light kept for strangers.', from: 1222, to: 119 },
  { name: 'The Anchor', omen: 'Steady hands, steady tide.', from: 120, to: 218 },
  { name: 'The Tide', omen: 'You come back changed, and that is the point.', from: 219, to: 320 },
  { name: 'The Gull', omen: 'You find what the shore forgets.', from: 321, to: 419 },
  { name: 'The Kelp', omen: 'You hold on, quietly, until the storm passes.', from: 420, to: 520 },
  { name: 'The Pearl', omen: 'Small, patient, and worth the dive.', from: 521, to: 620 },
  { name: 'The Compass', omen: 'You know which way home lies.', from: 621, to: 722 },
  { name: 'The Bell', omen: 'Your kindness is heard further than you think.', from: 723, to: 822 },
  { name: 'The Skiff', omen: 'You arrive, again and again.', from: 823, to: 922 },
  { name: 'The Harpoon', omen: 'You do not flinch from deep water.', from: 923, to: 1022 },
  { name: 'The Eye', omen: 'You notice what others look away from.', from: 1023, to: 1121 },
  { name: 'The Deep', omen: 'You keep a door closed, for now.', from: 1122, to: 1221 },
];
export function tideSign(month: number, day: number): TideSign {
  const md = Math.max(1, Math.min(12, Math.floor(month) || 1)) * 100 + Math.max(1, Math.min(31, Math.floor(day) || 1));
  for (const s of TIDE_SIGNS) {
    if (s.from > s.to ? md >= s.from || md <= s.to : md >= s.from && md <= s.to) return { name: s.name, omen: s.omen };
  }
  return { name: TIDE_SIGNS[0].name, omen: TIDE_SIGNS[0].omen };
}

// ---------------------------------------------------------------- defaults & validation
export const monthDays = (month: number): number => MONTH_DAYS[Math.max(1, Math.min(12, Math.floor(month) || 1)) - 1];

/** The look every existing v13 save already wears: the current player head (human shell tone, chestnut cap, round eyes, smile). */
export const legacyPassport = (): PassportSave => ({
  name: 'Groundskeeper',
  month: 1,
  day: 1,
  skin: '#f6cfa8',
  hairStyle: 'cap',
  hairColor: '#6a4026',
  eyeShape: 'round',
  eyeColor: '#2a1f2d',
  mouth: 'smile',
  nose: 'button',
  blush: '#f29a8c',
  sigil: 'none',
  sigilColor: '#7fb6c9',
  creatorSeen: true,
  packs: ['shore'],
});

/** A new game writes the same look but plays the Passport creator right after the Arrival Intro. */
export const defaultPassport = (): PassportSave => ({ ...legacyPassport(), creatorSeen: false });

/** Trim, strip markup/control characters and cap at 16 characters. */
export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Groundskeeper';
  const s = raw.replace(/<[^>]*>/g, '').replace(/[<>]/g, '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME).trim();
  return s || 'Groundskeeper';
}

const pickOption = (v: unknown, list: readonly PassportChoice[], fallback: string): string => {
  if (typeof v !== 'string') return fallback;
  const low = v.toLowerCase();
  const hit = list.find((o) => o.id.toLowerCase() === low);
  return hit ? hit.id : fallback;
};

/** Sanitize the `passport` save block. Missing or malformed data falls back to the legacy look (creator already seen). */
export function normalizePassport(raw: unknown): PassportSave {
  const d = legacyPassport();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
  const r = raw as Partial<PassportSave> & Record<string, unknown>;
  const int = (v: unknown, lo: number, hi: number, fall: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : fall;
  const month = int(r.month, 1, 12, d.month);
  const day = Math.min(monthDays(month), int(r.day, 1, 31, d.day));
  const known = new Set<string>(ALL_PACK_IDS);
  const packs = ['shore', ...(Array.isArray(r.packs) ? r.packs.filter((id): id is string => typeof id === 'string' && known.has(id)) : [])];
  return {
    name: cleanName(r.name),
    month,
    day,
    skin: pickOption(r.skin, SKINS, d.skin),
    hairStyle: pickOption(r.hairStyle, HAIR_STYLES, d.hairStyle),
    hairColor: pickOption(r.hairColor, HAIR_COLORS, d.hairColor),
    eyeShape: pickOption(r.eyeShape, EYE_SHAPES, d.eyeShape),
    eyeColor: pickOption(r.eyeColor, EYE_COLORS, d.eyeColor),
    mouth: pickOption(r.mouth, MOUTHS, d.mouth),
    nose: pickOption(r.nose, NOSES, d.nose),
    blush: pickOption(r.blush, BLUSHES, d.blush),
    sigil: pickOption(r.sigil, SIGILS, d.sigil),
    sigilColor: pickOption(r.sigilColor, SIGIL_COLORS, d.sigilColor),
    creatorSeen: typeof r.creatorSeen === 'boolean' ? r.creatorSeen : true,
    packs: ALL_PACK_IDS.filter((id) => packs.includes(id)),
  };
}

// ---------------------------------------------------------------- unlockable packs
export type PassportGate = Pick<SaveState, 'devotion' | 'roster' | 'visitors' | 'milestones' | 'grottoVisits' | 'donations'>;

/** Packs the save has earned so far (Devotion, tithe instalments, visitor/friendship milestones, the Grotto / Reliquary). */
export function unlockedPackIds(s: PassportGate, devotion: number): PackId[] {
  const ids: PackId[] = ['shore'];
  if (devotion >= DEVOTION_PACK_AT) ids.push('devotion');
  if ((s.roster?.instalments ?? 0) >= 1) ids.push('tithe');
  const visited =
    (s.milestones?.length ?? 0) > 0 ||
    (s.roster?.selene ?? 0) >= 1 ||
    (s.roster?.lessons ?? 0) >= 1 ||
    (s.roster?.tracks?.length ?? 0) >= 1 ||
    Object.values(s.visitors ?? {}).some((v) => (v?.step ?? 0) >= 1);
  if (visited) ids.push('visitors');
  if ((s.grottoVisits ?? 0) >= 1 || (s.donations?.length ?? 0) >= 5) ids.push('abyss');
  return ids;
}

/** Add any newly earned packs to the save block; returns the ids that were just unlocked. */
export function refreshPassportUnlocks(p: PassportSave, s: PassportGate, devotion: number): PackId[] {
  const earned = unlockedPackIds(s, devotion);
  const cur = new Set<string>([...p.packs.filter((id) => (ALL_PACK_IDS as readonly string[]).includes(id)), 'shore']);
  const added = earned.filter((id) => !cur.has(id));
  for (const id of added) cur.add(id);
  p.packs = ALL_PACK_IDS.filter((id) => cur.has(id));
  return added;
}

// ---------------------------------------------------------------- head look & staged debug looks
/** Map a saved passport to the runtime head look shared by the world rig and the creator preview. */
export function playerHeadLook(p: PassportSave): HeadLook {
  return {
    skin: p.skin,
    hair: p.hairColor,
    eyes: p.eyeShape as EyeStyle,
    mouth: p.mouth as MouthStyle,
    ears: 'round',
    hairStyle: p.hairStyle as HairStyle,
    iris: p.eyeColor,
    blush: p.blush,
    nose: p.nose as NoseStyle,
    sigil: p.sigil as SigilStyle,
    sigilColor: p.sigilColor,
  };
}

/** Debug / gate staging (`&plook=wave|hood|crest`): a fully dressed passport look with every pack unlocked. */
export function stagedPassport(kind: string): PassportSave {
  const base: PassportSave = {
    ...legacyPassport(),
    name: 'Wren',
    month: 6,
    day: 21,
    skin: '#b4dccf',
    hairStyle: 'wave',
    hairColor: '#3f7f8a',
    eyeShape: 'goggle',
    eyeColor: '#6a4a8a',
    mouth: 'smile',
    nose: 'button',
    blush: '#f29a8c',
    sigil: 'wave',
    sigilColor: '#d9b14a',
    packs: [...ALL_PACK_IDS],
  };
  if (kind === 'hood') {
    return { ...base, name: 'Brine', month: 10, day: 31, skin: '#ecd09a', hairStyle: 'hood', hairColor: '#b1616e', eyeShape: 'wide', eyeColor: '#2f6a8a', mouth: 'cat', nose: 'freckle', blush: '#e8b06a', sigil: 'eye', sigilColor: '#d9b14a' };
  }
  if (kind === 'crest') {
    return { ...base, name: 'Marrow', month: 12, day: 24, skin: '#7fa8b8', hairStyle: 'crest', hairColor: '#cfd6ee', eyeShape: 'slit', eyeColor: '#4fc9a8', mouth: 'flat', nose: 'soft', blush: '#b98ac9', sigil: 'rune', sigilColor: '#6fe0c0' };
  }
  return base;
}
