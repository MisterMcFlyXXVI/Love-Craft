import { BugDef, FishDef, FishShape, FishZone, ItemDef, Season, ShadowSize, TimePhase } from '../types';

/**
 * Pass 7 content tables: extra fish (river mouth, brackish pond, clifftop pool, pier, Abyssal Grotto), crawlers,
 * moths and beetles, and sea creatures (tidepool wash-ups and deep-pool finds). Everything is compact tuples that are
 * expanded into ItemDef / FishDef / BugDef here, so adding a species is one line. Habitat labels are flavour: they
 * map onto the four real fish zones (surf, dock, tidepool, abyss).
 * Letter codes: seasons p=spring u=summer a=autumn w=winter; phases d=dawn n=afternoon k=dusk w=witching ('*' = all).
 */

const SEASON_CODE: Record<string, Season> = { p: 'spring', u: 'summer', a: 'autumn', w: 'winter' };
const PHASE_CODE: Record<string, TimePhase> = { d: 'dawn', n: 'afternoon', k: 'dusk', w: 'witching' };
const ZONE_CODE: Record<string, FishZone> = { s: 'surf', d: 'dock', t: 'tidepool', a: 'abyss' };
const seasonsOf = (c: string): Season[] => (c === '*' ? ['spring', 'summer', 'autumn', 'winter'] : [...c].map((x) => SEASON_CODE[x]));
const phasesOf = (c: string): TimePhase[] => (c === '*' ? ['dawn', 'afternoon', 'dusk', 'witching'] : [...c].map((x) => PHASE_CODE[x]));
const zonesOf = (c: string): FishZone[] => [...c].map((x) => ZONE_CODE[x]);

export type Habitat = 'River Mouth' | 'Brackish Pond' | 'Clifftop Pool' | 'Pier' | 'Open Surf' | 'Abyssal Grotto';
const HAB: Record<string, Habitat> = { R: 'River Mouth', P: 'Brackish Pond', C: 'Clifftop Pool', K: 'Pier', S: 'Open Surf', A: 'Abyssal Grotto' };

// id, name, description, rarity(c/u/e), teeth, pearls, colour, shadow, shape, seasons, phases, zones, habitat, weight, cm lo, cm hi, rodMin, minDread, quip
type FishRow = [string, string, string, 'c' | 'u' | 'e', number, number, string, ShadowSize, FishShape, string, string, string, string, number, number, number, 0 | 1 | 2, number, string];
const RAR = { c: 'common', u: 'uncommon', e: 'eldritch' } as const;

const FISH_ROWS: FishRow[] = [
  // ---- River mouth
  ['river_herring', 'River Herring', 'Runs up the creek mouth in silver thousands, all facing the same direction.', 'c', 6, 0, '#9fb4bf', 'small', 'fish', 'pu', 'dn', 'sd', 'R', 11, 20, 32, 0, 0, 'A River Herring! There were supposed to be more of you.'],
  ['brook_trout', 'Brook Trout', 'Jewelled spots on a mossy back. It tastes of cold stone and rain.', 'u', 14, 0, '#7a8a5a', 'small', 'fish', 'pa', 'dk', 'sd', 'R', 8, 22, 40, 0, 0, 'A Brook Trout! The spots almost look like they are watching.'],
  ['sea_run_char', 'Sea-Run Char', 'Went to sea, came back red-bellied and opinionated.', 'u', 20, 1, '#c26a4a', 'medium', 'fish', 'aw', 'dk', 'sd', 'R', 6, 35, 65, 0, 0, 'A Sea-Run Char! It has seen things and is not going to talk about them.'],
  ['american_shad', 'American Shad', 'A bony, silvery traveller. It swims upriver once a year and never says why.', 'u', 18, 0, '#aebcc2', 'medium', 'fish', 'p', 'dnk', 'sd', 'R', 7, 40, 65, 0, 0, 'An American Shad! Bony, proud, and mid-pilgrimage.'],
  ['atlantic_salmon', 'Atlantic Salmon', 'Leaps weirs and waterfalls toward a home it only half remembers.', 'u', 34, 2, '#b4888a', 'large', 'fish', 'au', 'dk', 'sd', 'R', 5, 70, 110, 1, 0, 'An Atlantic Salmon! It was on its way somewhere. Sorry.'],
  ['hollow_eel', 'Hollow Eel', 'Slim, brown and weightless. Its spine is a string of bells that do not ring.', 'u', 24, 1, '#5a5846', 'medium', 'long', 'upa', 'kw', 'sd', 'R', 6, 50, 90, 0, 12, 'A Hollow Eel! You can feel it humming through the line.'],
  ['sturgeon', 'Lake Sturgeon', 'Armoured like a knight and older than the town charter.', 'u', 60, 3, '#6a7468', 'huge', 'fish', 'ua', 'nk', 'sd', 'R', 3, 120, 220, 1, 0, 'A Sturgeon! Plates, whiskers, and centuries.'],
  ['ghost_shad', 'Ghost Shad', 'Pale as paper. The run was last month; the fish is not aware of this.', 'e', 38, 2, '#d8dad2', 'medium', 'fish', 'pw', 'kw', 'sd', 'R', 4, 38, 60, 0, 28, 'A Ghost Shad! It is migrating in a year that has not happened.'],
  // ---- Brackish pond
  ['mud_minnow', 'Mud Minnow', 'Sulks in the silt and surfaces to complain.', 'c', 3, 0, '#7d6e4f', 'tiny', 'fish', '*', 'dnk', 'ts', 'P', 12, 6, 11, 0, 0, 'A Mud Minnow! It is not a good minnow, but it is yours.'],
  ['killifish', 'Killifish', 'Striped like a tiny convict. Hard to catch, harder to hold.', 'c', 4, 0, '#8aa27a', 'tiny', 'fish', 'pua', 'dn', 'ts', 'P', 11, 6, 12, 0, 0, 'A Killifish! The name is worse than the fish.'],
  ['pond_perch', 'Pond Perch', 'Yellow, barred, and keen to be your friend until the hook.', 'c', 8, 0, '#c4b24a', 'small', 'fish', 'pua', 'dn', 'ts', 'P', 10, 14, 26, 0, 0, 'A Pond Perch! Prickly, golden, brave.'],
  ['glass_eel', 'Glass Eel', 'A clear thread with two black dots. It slips through any thought.', 'u', 12, 1, '#cfe0e0', 'tiny', 'long', 'pw', 'kw', 'ts', 'P', 6, 5, 9, 0, 0, 'A Glass Eel! You can see the pond through it.'],
  ['sunfish_pumpkinseed', 'Pumpkinseed Sunfish', 'A tiny sunset with fins, ringed in orange and teal.', 'c', 7, 0, '#d9904a', 'small', 'fish', 'up', 'n', 'ts', 'P', 9, 10, 20, 0, 0, 'A Pumpkinseed! Round, bright, entirely unbothered.'],
  ['carp_golden', 'Golden Carp', 'Some old keeper released it here and then left the village. It has not noticed.', 'u', 26, 1, '#d4a43a', 'medium', 'fish', 'upa', 'dn', 'ts', 'P', 5, 40, 70, 0, 0, 'A Golden Carp! It is a tiny, moving lantern.'],
  ['weeping_carp', 'Weeping Carp', 'Tears run down both cheeks. The pond is a little higher than it was.', 'e', 32, 2, '#7a8c9a', 'medium', 'fish', 'aw', 'kw', 'ts', 'P', 4, 36, 60, 0, 24, 'A Weeping Carp! You are suddenly very sorry about something.'],
  ['pond_pike', 'Pond Pike', 'A long green rake of teeth that hides in the reeds and hates a bobber.', 'u', 28, 1, '#58704a', 'large', 'long', 'ua', 'nk', 'ts', 'P', 4, 60, 105, 0, 0, 'A Pond Pike! The reeds were not hiding it. It was hiding the reeds.'],
  // ---- Clifftop pools
  ['rock_goby', 'Rock Goby', 'Lives in a bowl of rain on a cliff and has opinions about the sea below.', 'c', 5, 0, '#8a8068', 'tiny', 'fish', '*', 'dn', 'ts', 'C', 10, 5, 10, 0, 0, 'A Rock Goby! It has never seen the sea and claims to hate it.'],
  ['cliff_stickleback', 'Cliff Stickleback', 'Three spines and three grudges.', 'c', 5, 0, '#9aa88a', 'tiny', 'fish', 'pua', 'n', 'ts', 'C', 10, 5, 9, 0, 0, 'A Cliff Stickleback! It spiked your thumb on purpose.'],
  ['gale_blenny', 'Gale Blenny', 'Hangs on in storms by its fins and its stubbornness.', 'c', 6, 0, '#a0804a', 'tiny', 'fish', 'apw', 'dk', 'ts', 'C', 9, 7, 14, 0, 0, 'A Gale Blenny! It will not let go of your rod either.'],
  ['skyfall_trout', 'Skyfall Trout', 'Nobody put it in the pool. The pool is two hundred feet up, and the nearest stream is a mile off.', 'u', 22, 1, '#7aa0c0', 'small', 'fish', 'pw', 'dn', 'ts', 'C', 5, 18, 34, 0, 0, 'A Skyfall Trout! Nobody has the heart to ask how it got up here.'],
  ['gull_bait_sculpin', 'Gull-Bait Sculpin', 'A knobbly little mouthful, forever one step ahead of the gulls.', 'c', 6, 0, '#7a5f4a', 'small', 'fish', 'ua', 'dnk', 'ts', 'C', 8, 10, 22, 0, 0, 'A Sculpin! A gull screamed with rage somewhere.'],
  ['storm_lamprey_pale', 'Pale Storm-Lamprey', 'Arrives after the thunder on a ladder of rain, and leaves the same way.', 'e', 36, 2, '#c8c8be', 'medium', 'long', 'aw', 'kw', 'ts', 'C', 4, 40, 75, 0, 30, 'A Pale Storm-Lamprey! It dripped upward.'],
  // ---- Pier
  ['tautog', 'Tautog', 'Thick-lipped and barnacle-cheeked. It guards the pilings like a landlord.', 'u', 16, 0, '#5a6a70', 'medium', 'fish', 'apw', 'dnk', 'd', 'K', 9, 30, 55, 0, 0, 'A Tautog! A piling-hugging curmudgeon.'],
  ['scup', 'Scup', 'Pie-plate round with a mouth like a coin slot.', 'c', 9, 0, '#8a98a4', 'small', 'fish', 'u', 'nk', 'd', 'K', 10, 18, 32, 0, 0, 'A Scup! Round and pleased about it.'],
  ['black_sea_bass', 'Black Sea Bass', 'Navy-blue and shy, it keeps a house among the old pier posts.', 'u', 18, 0, '#33425a', 'medium', 'fish', 'ua', 'nk', 'd', 'K', 7, 30, 52, 0, 0, 'A Black Sea Bass! It is wearing its mourning colours.'],
  ['pier_cunner', 'Pier Cunner', 'A small fish with a large pier. Greedy about shrimp.', 'c', 4, 0, '#a89a6a', 'small', 'fish', 'upa', 'n', 'd', 'K', 10, 12, 24, 0, 0, 'A Pier Cunner! The pier is its entire world.'],
  ['northern_puffer', 'Northern Puffer', 'Swells to twice its size when startled. It has not once looked dignified.', 'u', 20, 1, '#a8a46a', 'small', 'fish', 'u', 'nk', 'd', 'K', 6, 16, 30, 0, 0, 'A Northern Puffer! It inflated out of spite.'],
  ['lamp_squidfish', 'Lamp-Squidfish', 'Hovers under the lantern-lit pier in rows, glowing a little each time one of the lamps flickers.', 'u', 24, 1, '#c8c06a', 'medium', 'fish', 'wpa', 'kw', 'd', 'K', 5, 24, 44, 0, 8, 'A Lamp-Squidfish! It blinked in time with the lantern.'],
  ['pilings_ghoul', 'Piling Ghoul', 'A pale blind thing that grows from the underside of the wood and is not at all sorry about it.', 'e', 40, 3, '#7a7a68', 'large', 'flat', 'aw', 'w', 'd', 'K', 3, 55, 95, 0, 35, 'A Piling Ghoul! It was part of the pier.'],
  ['bell_hake', 'Bell Hake', 'Rings, faintly, when it is lifted. Nobody has found the bell.', 'e', 34, 2, '#a4a0aa', 'medium', 'fish', 'apw', 'kw', 'd', 'K', 4, 40, 70, 0, 22, 'A Bell Hake! Somewhere a very small bell tolled.'],
  // ---- Open surf extras
  ['halibut', 'Atlantic Halibut', 'A flat grey door that swims. It holds grudges the way glaciers hold stones.', 'u', 54, 3, '#7a7466', 'huge', 'flat', 'wp', 'dn', 's', 'S', 3, 120, 220, 1, 0, 'An Atlantic Halibut! You hauled up a barn door.'],
  ['skate_barn_door', 'Barndoor Skate', 'Wide as a table and just as polite.', 'u', 40, 2, '#8a7a5a', 'large', 'flat', 'wa', 'kw', 's', 'S', 4, 80, 140, 1, 0, 'A Barndoor Skate! It looks remarkably flat for its age.'],
  ['spiny_dogfish', 'Spiny Dogfish', 'The dog of the sea: small, grey, and always in a pack.', 'c', 11, 0, '#7e8890', 'medium', 'long', 'aw', 'dnk', 's', 'S', 9, 60, 100, 0, 0, 'A Spiny Dogfish! The rest of the pack followed it with their eyes.'],
  ['atlantic_wolffish', 'Atlantic Wolffish', 'Teeth like a row of old doorknobs. Eats sea urchins whole, shell and all.', 'u', 30, 1, '#6a6a5a', 'large', 'long', 'wa', 'dk', 's', 'S', 5, 70, 120, 1, 0, 'An Atlantic Wolffish! Glad it is on your side of the line.'],
  ['tidewalker_blenny', 'Tidewalker Blenny', 'Crawls on its fins along the strand and watches you the whole way.', 'e', 28, 2, '#6a7a4a', 'small', 'fish', 'upa', 'dk', 'st', 'S', 5, 12, 24, 0, 20, 'A Tidewalker Blenny! Its walk is a little too human.'],
  // ---- Abyssal Grotto extras
  ['viperfish', 'Viperfish', 'Fangs so long it keeps them outside its mouth. Politeness is not on the menu.', 'u', 40, 2, '#2a4048', 'medium', 'fish', '*', '*', 'a', 'A', 7, 28, 50, 0, 0, 'A Viperfish! It has a tooth for every thought you have had.'],
  ['hatchetfish', 'Hatchetfish', 'A silvery blade with its lights on its underside.', 'c', 16, 0, '#9aa8b4', 'small', 'fish', '*', '*', 'a', 'A', 9, 8, 15, 0, 0, 'A Hatchetfish! It lit its belly in alarm.'],
  ['blackdevil', 'Blackdevil', 'Soot-black and sorrowful. It did not volunteer to be down here.', 'u', 50, 3, '#1c1e24', 'large', 'fish', '*', 'kw', 'a', 'A', 5, 60, 110, 1, 18, 'A Blackdevil! The rest of the pool got quieter.'],
  ['vampire_squid_fish', 'Cloaked Lanternfish', 'Wears a cape of its own fins, and has only the one expression.', 'u', 44, 2, '#4a2a4a', 'medium', 'fish', '*', 'kw', 'a', 'A', 5, 26, 46, 0, 15, 'A Cloaked Lanternfish! Draw the cape back. It is clapping.'],
  ['bone_pilgrim', 'Bone Pilgrim', 'All spine and slow intention. It walks the floor of the grotto toward the Colossus, carrying a lamp.', 'e', 70, 4, '#e0d8c0', 'large', 'long', '*', 'kw', 'a', 'A', 3, 80, 150, 1, 45, 'A Bone Pilgrim! It was heading somewhere. It will be late now.'],
  ['mirror_loach', 'Mirror-Loach', 'Flat and silver; it keeps your face for one breath and gives it back worse.', 'e', 64, 4, '#c4d0d4', 'large', 'flat', '*', 'w', 'a', 'A', 3, 55, 90, 1, 40, 'A Mirror-Loach! Whose face was that?'],
  ['tide_oracle', 'Tide Oracle', 'A small, patient, pale-eyed fish that answers questions you only half asked.', 'e', 90, 5, '#8aa0c8', 'large', 'fish', '*', 'kw', 'a', 'A', 2.2, 70, 130, 2, 55, 'A Tide Oracle! It told you the next three things. Three of them are bad.'],
  ['abyssal_lacewing', 'Abyssal Lacewing', 'A fish like a stained-glass window. It sheds a light that carries a sound.', 'u', 56, 3, '#78c0b0', 'medium', 'fish', '*', 'dw', 'a', 'A', 4, 30, 55, 1, 10, 'An Abyssal Lacewing! The glass sang.'],
  ['starved_choir_smelt', 'Starved Choir-Smelt', 'It sings a single note. The note is the sound of a very large room being very empty.', 'e', 54, 3, '#4a4a60', 'small', 'fish', '*', 'w', 'a', 'A', 4, 14, 24, 0, 38, 'A Starved Choir-Smelt! It will not stop humming.'],
  ['crown_of_the_deep', 'Crown of the Deep', 'A great royal, spined fish. It moves as if it has only ever been asked politely.', 'e', 200, 10, '#d4b050', 'anomaly', 'anomaly', '*', 'w', 'a', 'A', 1, 280, 480, 2, 70, 'THE CROWN OF THE DEEP. It bowed to you. Do not bow back.'],
];

function fishItem(r: FishRow): ItemDef {
  return { id: r[0], name: r[1], category: 'fish', description: r[2], rarity: RAR[r[3]], museumWing: 'ichthyology', valueTeeth: r[4], valuePearls: r[5], color: r[6] };
}
function fishDef(r: FishRow): FishDef {
  const [, , , rar, , , , shadow, shape, seasons, phases, zones, , weight, lo, hi, rodMin, minDread, quip] = r;
  const k = shape === 'long' ? 0.0000035 : shape === 'flat' ? 0.000012 : 0.000016;
  const kg = (cm: number): number => Math.max(0.01, +(cm * cm * cm * k).toFixed(2));
  return {
    id: r[0], shadow, shape, seasons: seasonsOf(seasons), phases: phasesOf(phases), zones: zonesOf(zones), weight,
    cm: [lo, hi], kg: [kg(lo), kg(hi)], rodMin, ...(minDread ? { minDread } : {}), ...(rar === 'e' ? { horror: true } : {}), quip,
  };
}

export const NEW_FISH_ITEMS: Record<string, ItemDef> = Object.fromEntries(FISH_ROWS.map((r) => [r[0], fishItem(r)]));
export const NEW_FISH_DEFS: FishDef[] = FISH_ROWS.map(fishDef);
export const FISH_HABITAT: Record<string, Habitat> = Object.fromEntries(FISH_ROWS.map((r) => [r[0], HAB[r[12]]]));

// ---------------------------------------------------------------- critters (net)
export type BugForm = 'beetle' | 'moth' | 'spider' | 'hopper' | 'dragon' | 'snail' | 'crawler' | 'cricket' | 'worm';
// id, name, description, rarity, teeth, pearls, colour, form, seasons, phases, tides, weight, horror
type BugRow = [string, string, string, 'c' | 'u' | 'e', number, number, string, BugForm, string, string, string, number, 0 | 1];

const BUG_ROWS: BugRow[] = [
  // ---- coastal
  ['sand_flea', 'Sand-Flea', 'Hops in sprays from the wrack line. A good fisher\'s bait; a poor houseguest.', 'c', 3, 0, '#c4b48a', 'hopper', '*', 'dnk', 'lr', 12, 0],
  ['kelp_fly', 'Kelp Fly', 'Boils up from rotting weed in a gold buzzing cloud.', 'c', 3, 0, '#a89a4a', 'hopper', 'up', 'dn', 'lr', 10, 0],
  ['rock_slater', 'Rock Slater', 'A grey armoured woodlouse of the wave-line. Rolls up when you frown.', 'c', 4, 0, '#7a7a80', 'crawler', '*', 'dnk', '', 11, 0],
  ['beach_hopper', 'Beach Hopper', 'A thumb-sized shrimp of the dry sand. It leaps when the dusk comes in.', 'c', 4, 0, '#d4b87a', 'hopper', 'upa', 'kw', '', 10, 0],
  ['sea_roach', 'Sea Roach', 'Scuttles across the tideline rocks. Thrives anywhere you would rather it did not.', 'c', 5, 0, '#4a3f36', 'crawler', 'ua', 'kw', 'lr', 8, 0],
  ['tide_spider', 'Tide-Spider', 'Spins tiny webs between mussels. Crabs have learned not to ask.', 'u', 9, 0, '#6a7a8a', 'spider', 'upa', 'dnk', 'l', 6, 0],
  ['brine_beetle', 'Brine Beetle', 'Glossy green-black and always damp.', 'c', 6, 0, '#2a4a46', 'beetle', 'upa', 'dn', 'lr', 9, 0],
  ['wrack_weevil', 'Wrack Weevil', 'Small snouted beetle that chews through washed-up weed and old rope.', 'c', 5, 0, '#6a5a3a', 'beetle', 'pua', 'nk', '', 9, 0],
  ['shell_snail', 'Periwinkle', 'Rides a spiral of grey-blue shell. Slow and a little smug.', 'c', 4, 0, '#7a8a9a', 'snail', '*', 'dnkw', 'l', 9, 0],
  ['dune_cricket', 'Dune Cricket', 'Sings the grass to sleep. Never at your bedtime.', 'c', 4, 0, '#a89a5a', 'cricket', 'ua', 'kw', '', 10, 0],
  ['spume_skater', 'Spume Skater', 'Skims the pools on four long legs and leaves four small dimples.', 'c', 5, 0, '#9ab0b0', 'spider', 'pu', 'dn', 'lr', 8, 0],
  ['gull_louse', 'Gull Louse', 'Passed from gull to gull to gull, and then to you.', 'c', 2, 0, '#c8c0b0', 'crawler', 'u', 'n', '', 8, 0],
  // ---- woodland
  ['pine_beetle', 'Pine Beetle', 'Drills a tidy gallery through bark, in rows that look written.', 'c', 6, 0, '#5a3a2a', 'beetle', 'pua', 'dn', '', 9, 0],
  ['stag_beetle', 'Hollow Stag Beetle', 'Massive jaws. It wants badly to be intimidating, and succeeds a little.', 'u', 18, 0, '#3a2a22', 'beetle', 'u', 'kw', '', 5, 0],
  ['bark_moth', 'Bark Moth', 'Grey on grey on lichen. You looked straight through it three times.', 'c', 6, 0, '#8a8478', 'moth', 'pua', 'dkw', '', 9, 0],
  ['luna_moth', 'Pale Luna Moth', 'A green-white lantern of a moth with sweeping tails.', 'u', 22, 1, '#bfe0b0', 'moth', 'pu', 'kw', '', 4, 0],
  ['fir_sawfly', 'Fir Sawfly', 'Not a fly. Not a saw. A very strange wasp, politely.', 'c', 5, 0, '#a4a050', 'hopper', 'pu', 'dn', '', 8, 0],
  ['forest_ladybird', 'Fog Ladybird', 'Pale red with pale spots, like a ladybird remembered from far away.', 'c', 5, 0, '#c27a6a', 'beetle', 'pua', 'dn', '', 9, 0],
  ['wood_cricket', 'Wood Cricket', 'Dark, shy and musical, with one very long song.', 'c', 4, 0, '#4a3e32', 'cricket', 'ua', 'kw', '', 9, 0],
  ['stonefly', 'Rooted Stonefly', 'A pale stream-fly with wings folded flat like a closed book.', 'c', 5, 0, '#a09878', 'dragon', 'wp', 'dn', '', 8, 0],
  ['forest_mantis', 'Bracken Mantis', 'Stands as if praying; it is merely deciding.', 'u', 16, 0, '#6a8a4a', 'cricket', 'ua', 'dn', '', 5, 0],
  ['orchard_spider', 'Orchard Orb-Weaver', 'Weaves a web with exactly the right number of rings. You counted. It was right.', 'u', 10, 0, '#b0803a', 'spider', 'ua', 'dnk', '', 6, 0],
  ['leaf_worm', 'Loop Caterpillar', 'Measures the leaf in lengths of itself.', 'c', 3, 0, '#8ab04a', 'worm', 'pu', 'dn', '', 9, 0],
  ['bog_dragonfly', 'Bog Dragonfly', 'A hovering flash of jade and cobalt over the pond edge.', 'u', 14, 0, '#3a8a8a', 'dragon', 'u', 'n', '', 6, 0],
  ['marsh_darter', 'Marsh Darter', 'Hangs in the air a hand above the water, then is gone.', 'c', 8, 0, '#a05a3a', 'dragon', 'ua', 'nk', '', 7, 0],
  // ---- nocturnal
  ['lamp_moth', 'Lamp-Moth', 'Circles every lantern in the Hollow. Has been told not to.', 'c', 6, 0, '#e0d4a0', 'moth', 'upa', 'kw', '', 11, 0],
  ['ash_moth', 'Ash Moth', 'Wings like burnt paper. Leaves soot on the net.', 'u', 12, 0, '#4a4642', 'moth', 'aw', 'kw', '', 6, 0],
  ['glow_cricket', 'Glow Cricket', 'The song is green. Do not ask.', 'u', 12, 1, '#a8d870', 'cricket', 'ua', 'w', '', 5, 0],
  ['night_beetle', 'Night Beetle', 'Blue-black and silent. Shines faintly when you are not watching it.', 'c', 7, 0, '#22243a', 'beetle', '*', 'w', '', 8, 0],
  ['bell_spider', 'Bell-Spider', 'Hangs from a single thread over the lamp-post and rings, a little, in wind.', 'u', 13, 1, '#8a7a9a', 'spider', 'aw', 'kw', '', 5, 0],
  ['starlight_firefly', 'Starlight Firefly', 'Blinks in patterns that look suspiciously like constellations.', 'u', 18, 1, '#e8f08a', 'dragon', 'u', 'kw', '', 4, 0],
  ['sleeping_moth', 'Sleeping Moth', 'Always at rest. Always on the one thing you were about to touch.', 'c', 6, 0, '#9a9088', 'moth', 'pwa', 'dkw', '', 7, 0],
  ['wick_worm', 'Wickworm', 'Burns a pinprick candle at its tail while it digs.', 'u', 12, 0, '#d09a5a', 'worm', 'aw', 'kw', '', 5, 0],
  // ---- seasonal
  ['spring_hoverfly', 'Blossom Hoverfly', 'Dressed like a wasp, behaves like a prayer.', 'c', 5, 0, '#e0c04a', 'dragon', 'p', 'dn', '', 8, 0],
  ['summer_cicada', 'Brine Cicada', 'Sings like the heat itself. One note; held until it hurts.', 'u', 10, 0, '#5a7a4a', 'dragon', 'u', 'n', '', 6, 0],
  ['autumn_leafhopper', 'Rust Leafhopper', 'The exact colour of the fallen oak leaf it lands on.', 'c', 5, 0, '#b0602a', 'hopper', 'a', 'dnk', '', 8, 0],
  ['winter_gnat', 'Frost Gnat', 'A flitting spark of white over snow. It lives for an afternoon.', 'c', 3, 0, '#d4e4f0', 'dragon', 'w', 'n', '', 8, 0],
  ['snow_flea', 'Snow Flea', 'Springs out of the drifts in a black pepper of dots.', 'c', 3, 0, '#4a4a56', 'hopper', 'w', 'dn', '', 8, 0],
  ['monarch_ghost', 'Monarch of the Mist', 'An orange moth-thing of the autumn fog. Every wing-vein is a road.', 'u', 20, 1, '#d88a3a', 'moth', 'a', 'dn', '', 4, 0],
  // ---- eldritch
  ['eyed_moth', 'Argus Moth', 'Six eyes on each wing. Several of them follow you.', 'e', 26, 2, '#8a7a5a', 'moth', 'ua', 'kw', '', 4, 1],
  ['bone_beetle', 'Bone Beetle', 'A pale scarab with a ribcage pattern across its shell.', 'e', 24, 2, '#e0d8c0', 'beetle', 'aw', 'kw', '', 4, 1],
  ['whisper_cricket', 'Whisper Cricket', 'It chirps your name, but only in the one syllable you have never liked.', 'e', 22, 2, '#4a3a5a', 'cricket', 'aw', 'w', '', 4, 1],
  ['drowned_spider', 'Drowned Spider', 'Wet, silver, patient. It builds its web underwater, and then upward.', 'e', 28, 2, '#a8b4b8', 'spider', 'pua', 'kw', 'l', 4, 1],
  ['chitin_priest', 'Chitin Priest', 'Folds its forelegs together and bows. You find yourself bowing back.', 'e', 38, 3, '#3a2a30', 'cricket', 'aw', 'w', '', 3, 1],
  ['threadbare_moth', 'Threadbare Moth', 'Holes in its wings in the shape of a face. It looks relieved to be seen.', 'e', 30, 2, '#b8a8a0', 'moth', 'wa', 'kw', '', 3, 1],
  ['void_worm', 'Void-Worm', 'A coil of nothing, very thick at one end. The grass bends toward it.', 'e', 34, 3, '#14121c', 'worm', '*', 'w', '', 3, 1],
  ['hive_nymph', 'Hive Nymph', 'A pale, patient cluster of one. It arrived part of a larger arrangement.', 'e', 42, 3, '#d8d0b0', 'crawler', 'ua', 'w', '', 2.4, 1],
  ['thousand_eye_beetle', 'Thousand-Eye Beetle', 'Its shell is a lens. Behind it, something is looking at the thing you are looking at.', 'e', 52, 4, '#6a8a5a', 'beetle', 'u', 'w', '', 2, 1],
  ['mourning_mantis', 'Mourning Mantis', 'It stands in a doorway of grass. It is in black, and slightly bent.', 'e', 46, 3, '#1c1a20', 'cricket', 'aw', 'w', '', 2.4, 1],
];

const TIDE_CODE: Record<string, 'low' | 'rising' | 'high'> = { l: 'low', r: 'rising', h: 'high' };

export const NEW_BUG_ITEMS: Record<string, ItemDef> = Object.fromEntries(BUG_ROWS.map((r) => [r[0], {
  id: r[0], name: r[1], category: 'bug', description: r[2], rarity: RAR[r[3]], museumWing: 'entomology', valueTeeth: r[4], valuePearls: r[5], color: r[6],
} as ItemDef]));
export const NEW_BUG_DEFS: BugDef[] = BUG_ROWS.map((r) => ({
  id: r[0], seasons: seasonsOf(r[8]), phases: phasesOf(r[9]), ...(r[10] ? { tides: [...r[10]].map((x) => TIDE_CODE[x]) } : {}), weight: r[11], ...(r[12] ? { horror: true } : {}),
}));
export const BUG_FORM: Record<string, BugForm> = Object.fromEntries(BUG_ROWS.map((r) => [r[0], r[7]]));

// ---------------------------------------------------------------- sea creatures (tidepool wash-ups and deep-pool finds)
export type SeaForm = 'star' | 'urchin' | 'jelly' | 'crab' | 'octo' | 'shell' | 'slug' | 'worm' | 'horse' | 'ray';
// id, name, description, rarity, teeth, pearls, colour, form, seasons, phases, tides, weight, deep(0/1)
type SeaRow = [string, string, string, 'c' | 'u' | 'e', number, number, string, SeaForm, string, string, string, number, 0 | 1];

const SEA_ROWS: SeaRow[] = [
  ['common_starfish', 'Hollow Starfish', 'Five arms, each of which would like a word with the other four.', 'c', 6, 0, '#d4784a', 'star', '*', 'dnk', 'l', 10, 0],
  ['blood_star', 'Blood Star', 'Deep red, and always a little warm to the touch.', 'u', 12, 1, '#a02a2a', 'star', 'wpa', 'dk', 'l', 6, 0],
  ['sun_star', 'Sun-Star', 'Twelve arms of coral-orange; it hauls itself through the pool like a slow spoked wheel.', 'u', 16, 1, '#e49a4a', 'star', 'pu', 'dn', 'lr', 5, 0],
  ['green_urchin', 'Green Sea Urchin', 'A pincushion of pale jade spines with a mouth in the middle.', 'c', 8, 0, '#8ab06a', 'urchin', '*', 'dnk', 'l', 9, 0],
  ['purple_urchin', 'Purple Urchin', 'A satin-purple ball that wears seaweed hats for no good reason.', 'c', 9, 0, '#7a4a9a', 'urchin', 'upa', 'nk', 'l', 8, 0],
  ['pencil_urchin', 'Pencil Urchin', 'Blunt, chalky spines the width of a thumb. It sounds like an old piano when you shake it.', 'u', 14, 0, '#c4a46a', 'urchin', 'u', 'n', 'lr', 5, 0],
  ['moon_jelly', 'Moon Jelly', 'A pale disc drifts in the cove, with four rings inside like a tiny lunar eclipse.', 'c', 10, 0, '#cfd8f0', 'jelly', 'pua', 'dkw', 'rh', 8, 0],
  ['lions_mane_jelly', 'Lion\'s Mane Jelly', 'Streamers of copper and bruise-gold that sting a day after you forgot it.', 'u', 20, 1, '#d4803a', 'jelly', 'ua', 'nk', 'rh', 5, 0],
  ['comb_jelly', 'Comb Jelly', 'Rainbows run down its eight rows of cilia and then run back again.', 'c', 9, 0, '#c8e8e0', 'jelly', 'u', 'kw', 'rh', 7, 0],
  ['ghost_jelly', 'Ghost Jelly', 'A jelly that is the idea of a jelly. The net passes straight through, then catches.', 'e', 34, 3, '#e8f0f0', 'jelly', 'aw', 'w', 'rh', 3, 0],
  ['hermit_crab', 'Hermit Crab', 'Wears a whelk for a house and a bad mood for a cloak.', 'c', 7, 0, '#c47a4a', 'crab', '*', 'dnk', 'l', 10, 0],
  ['green_crab', 'Green Crab', 'The villain of every salt-marsh. Delicious in a pie, perhaps.', 'c', 6, 0, '#5a7a4a', 'crab', 'upa', 'nk', 'lr', 10, 0],
  ['spider_crab', 'Spider Crab', 'Walks on stilts and decorates itself with whatever the tide drops. Today, a sock.', 'u', 18, 1, '#b8624a', 'crab', 'wpa', 'dk', 'lr', 5, 0],
  ['horseshoe_crab', 'Horseshoe Crab', 'Older than the pines, older than the bones, older than the shoreline.', 'u', 30, 2, '#6a5a44', 'crab', 'pu', 'kw', 'rh', 4, 0],
  ['fiddler_crab', 'Fiddler Crab', 'Waves its one huge claw at you as if conducting the tide.', 'c', 7, 0, '#d09a5a', 'crab', 'u', 'dn', 'l', 8, 0],
  ['pale_octopus', 'Pale Octopus', 'Flows from a jar and out of the room again. It has already tried your door.', 'u', 36, 2, '#d8b4a0', 'octo', 'wpa', 'kw', 'l', 4, 0],
  ['blue_ringed_octopus', 'Ring-Eyed Octopus', 'Small, calm and rippled with blue. Do not take its calm for kindness.', 'u', 40, 2, '#4aa0c8', 'octo', 'u', 'nk', 'l', 3, 0],
  ['blue_mussel', 'Black Mussel', 'A hard blue-black oval that sings softly through its seam at the turn of the tide.', 'c', 5, 0, '#2a3248', 'shell', '*', 'dnk', 'l', 10, 0],
  ['razor_clam', 'Razor Clam', 'Digs faster than you can. It is not a competition, except it is.', 'c', 6, 0, '#b4a47a', 'shell', 'wpa', 'dnk', 'l', 9, 0],
  ['moon_snail', 'Moon Snail', 'A great round whorl of shell. It ploughs the flat sand with a foot like a pillow.', 'u', 14, 0, '#c4b8a0', 'shell', 'pua', 'dnk', 'lr', 6, 0],
  ['scallop', 'Singing Scallop', 'Rows of blue eyes along its mantle; it claps itself shut when it is lonely.', 'u', 16, 1, '#e0a07a', 'shell', 'upa', 'dn', 'lr', 6, 0],
  ['nudibranch', 'Candy Nudibranch', 'A sea-slug in lemon and plum, lit up like a stage. It is entirely poison.', 'u', 20, 1, '#e060c0', 'slug', 'wp', 'dn', 'l', 4, 0],
  ['sea_hare', 'Sea Hare', 'A great slug with ears. Ink the colour of old wine.', 'c', 11, 0, '#8a6a7a', 'slug', 'pu', 'nk', 'lr', 6, 0],
  ['lugworm', 'Lugworm', 'Wears the whole beach through itself, twice a day.', 'c', 4, 0, '#7a5a4a', 'worm', '*', 'dnk', 'l', 9, 0],
  ['bootlace_worm', 'Bootlace Worm', 'Fifteen feet of knotted brown cord. Unknot it and it sulks.', 'u', 12, 0, '#5a4a3a', 'worm', 'upa', 'kw', 'l', 5, 0],
  ['sea_pen_lamp', 'Lamp Sea-Pen', 'A feather of lit coral on a stalk that bows when you speak.', 'u', 18, 1, '#e0c06a', 'worm', 'wpa', 'kw', 'l', 4, 0],
  ['seahorse', 'Hollow Seahorse', 'Hangs on to the weed by its tail and answers every question in the negative.', 'u', 24, 1, '#d8a84a', 'horse', 'u', 'dn', 'rh', 4, 0],
  ['pipefish_seahorse', 'Dusk Pipehorse', 'A long thin seahorse in the colour of the hour it was found.', 'c', 10, 0, '#8a8aa8', 'horse', 'pua', 'dk', 'rh', 6, 0],
  ['clearnose_ray', 'Clearnose Skate-Ray', 'A small, kite-shaped ray with a window-pane snout.', 'u', 22, 1, '#a89a7a', 'ray', 'ua', 'nk', 'rh', 4, 0],
  // ---- Abyssal Grotto finds (deep): yielded by grotto nodes
  ['glow_urchin', 'Glow Urchin', 'Cold teal spines that light up in sequence like a tiny lantern festival.', 'u', 30, 2, '#5ad0c0', 'urchin', '*', '*', '', 0, 1],
  ['abyssal_jelly', 'Abyssal Jelly', 'A drifting bell with a heart of cold light. The light flickers in your pulse.', 'u', 42, 3, '#9a7ae0', 'jelly', '*', '*', '', 0, 1],
  ['trench_crab', 'Trench Crab', 'Pale, eyeless and kind of beautiful, like a chess piece that has been underwater a very long time.', 'u', 38, 2, '#c8c0b0', 'crab', '*', '*', '', 0, 1],
  ['hollow_nautilus', 'Hollow Nautilus', 'A chambered shell with someone still tending each chamber.', 'e', 64, 4, '#d8c4a0', 'shell', '*', '*', '', 0, 1],
  ['seven_armed_star', 'Seven-Armed Star', 'There is meant to be a fifth, not a seventh. It does not mind being counted wrong.', 'e', 48, 3, '#6a4a7a', 'star', '*', '*', '', 0, 1],
  ['abyssal_octopus', 'Abyssal Octopus', 'Large, dim and thoughtful. Every sucker has an eye.', 'e', 80, 5, '#4a2a5a', 'octo', '*', '*', '', 0, 1],
  ['choir_polyp', 'Choir Polyp', 'A coral that sings. It has been singing since before the Hollow had a name.', 'e', 58, 4, '#e0a0c8', 'worm', '*', '*', '', 0, 1],
  ['drowned_cherub', 'Drowned Cherub', 'A pale nudibranch with the face of a sleeping child where the face should not be.', 'e', 96, 6, '#f0d8d0', 'slug', '*', '*', '', 0, 1],
];

export const NEW_SEA_ITEMS: Record<string, ItemDef> = Object.fromEntries(SEA_ROWS.map((r) => [r[0], {
  id: r[0], name: r[1], category: 'bug', description: r[2], rarity: RAR[r[3]], museumWing: 'ichthyology', valueTeeth: r[4], valuePearls: r[5], color: r[6],
} as ItemDef]));
export const SEA_SHORE_DEFS: BugDef[] = SEA_ROWS.filter((r) => !r[12]).map((r) => ({
  id: r[0], seasons: seasonsOf(r[8]), phases: phasesOf(r[9]), ...(r[10] ? { tides: [...r[10]].map((x) => TIDE_CODE[x]) } : {}), weight: r[11], ...(r[3] === 'e' ? { horror: true } : {}),
}));
export const SEA_DEEP_IDS: string[] = SEA_ROWS.filter((r) => r[12]).map((r) => r[0]);
export const SEA_ALL_IDS: string[] = SEA_ROWS.map((r) => r[0]);
export const SEA_FORM: Record<string, SeaForm> = Object.fromEntries(SEA_ROWS.map((r) => [r[0], r[7]]));
export const SEA_HABITAT: Record<string, string> = Object.fromEntries(SEA_ROWS.map((r) => [r[0], r[12] ? 'Abyssal Grotto' : r[7] === 'jelly' || r[7] === 'horse' || r[7] === 'ray' ? 'Cove shallows' : 'Tidepool & strand']));
export const isSea = (id: string): boolean => id in SEA_FORM;
