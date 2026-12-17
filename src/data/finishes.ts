/**
 * Pass 7 Sanctum finishes: 30 wall coverings and 25 floors, each a 64x64 pixel pattern in two colours (drawn once to a canvas by
 * render3d/finishTextures.ts, NearestFilter, one repeat per tile). `kind` marks the unsettling Dread variants: weeping streaks,
 * shifting eyes. Wilbur & Whate sell the cosy plain ones, the Delapore stocks the rest.
 */
export type Pattern = 'plain' | 'stripe' | 'hstripe' | 'plank' | 'tile' | 'checker' | 'herring' | 'damask' | 'brick' | 'scale' | 'diamond' | 'waves' | 'vine' | 'plaid' | 'stars' | 'shell' | 'beadboard' | 'flag';
export interface Finish { id: string; slot: 'floor' | 'wall'; name: string; price: number; color: string; color2: string; pattern: Pattern; kind: 'plain' | 'weeping' | 'eyes'; shop: 'pip' | 'draper'; blurb: string }

// id, slot, name, price, colour, colour2, pattern, kind, shop, blurb
type Row = [string, 'floor' | 'wall', string, number, string, string, Pattern, 'plain' | 'weeping' | 'eyes', 'pip' | 'draper', string];
const ROWS: Row[] = [
  // ---- walls
  ['wall_sea_green', 'wall', 'Sea-Green Papering', 52, '#8fc0a8', '#79ad95', 'stripe', 'plain', 'pip', 'A cheerful green, with only one stripe that curves.'],
  ['wall_fog_stripe', 'wall', 'Fog-Stripe Wallpaper', 46, '#cfd6d6', '#b8c2c4', 'stripe', 'plain', 'pip', 'Pale grey stripes. They sometimes line up differently.'],
  ['wall_cream_plaster', 'wall', 'Cream Plaster', 30, '#e6d8b8', '#d8c8a2', 'plain', 'plain', 'pip', 'Rough-trowelled, warm, and nearly free of cracks.'],
  ['wall_white_wash', 'wall', 'Whitewash', 28, '#eeeae0', '#dcd6c8', 'plain', 'plain', 'pip', 'Lime and brine. Brightens everything but the corners.'],
  ['wall_sand_plaster', 'wall', 'Sandstone Plaster', 34, '#d4b484', '#c4a274', 'plain', 'plain', 'pip', 'Sandy pink. Good in morning light.'],
  ['wall_honey_board', 'wall', 'Honey Beadboard', 44, '#c89a58', '#a87a3e', 'beadboard', 'plain', 'pip', 'Vertical boards, warm as toast.'],
  ['wall_drift_board', 'wall', 'Driftwood Beadboard', 40, '#a8a090', '#8a8272', 'beadboard', 'plain', 'pip', 'Silvered boards with salt in the grain.'],
  ['wall_navy_board', 'wall', 'Navy Beadboard', 48, '#34466a', '#28385a', 'beadboard', 'plain', 'pip', 'Ship-paint blue. Brass looks wonderful on it.'],
  ['wall_red_brick', 'wall', 'Red Brick', 50, '#a8503a', '#d8c8a8', 'brick', 'plain', 'pip', 'Harbour brick, soot-kissed.'],
  ['wall_slate_brick', 'wall', 'Grey Slate Brick', 52, '#6a6e78', '#a0a4ac', 'brick', 'plain', 'pip', 'Cold, even, dry. A good place to lean a ladder.'],
  ['wall_sage_sprig', 'wall', 'Sage Sprig Paper', 56, '#bccaa0', '#7a9a68', 'vine', 'plain', 'pip', 'Little green sprigs on cream. Cottage afternoons.'],
  ['wall_rose_trellis', 'wall', 'Rose Trellis', 58, '#e8c8c0', '#b86a6a', 'diamond', 'plain', 'pip', 'A diamond trellis with a small rose at every crossing.'],
  ['wall_daisy_plaid', 'wall', 'Cabin Plaid', 54, '#c8d4b0', '#7a9a5a', 'plaid', 'plain', 'pip', 'Pale green plaid with a stitch of yellow.'],
  ['wall_light_stripe', 'wall', 'Lighthouse Stripe', 60, '#e8e4d8', '#b83a32', 'hstripe', 'plain', 'pip', 'White and red, painted by someone very keen on being seen.'],
  ['wall_sailcloth', 'wall', 'Sailcloth Canvas', 38, '#d8d0b4', '#c0b898', 'plank', 'plain', 'pip', 'Stitched sailcloth panels, softly patched.'],
  ['wall_ship_plank', 'wall', 'Dark Ship-Planking', 62, '#5a4636', '#3e2e22', 'plank', 'plain', 'draper', 'Black teak, caulked in tar. Smells faintly of a long crossing.'],
  ['wall_shell_fan', 'wall', 'Shell-Fan Paper', 66, '#78b4b0', '#c8e4d8', 'shell', 'plain', 'draper', 'Scalloped shells in teal and pearl.'],
  ['wall_mermaid_scale', 'wall', 'Mermaid-Scale Paper', 72, '#5a8ab0', '#8a6ab0', 'scale', 'plain', 'draper', 'Overlapping scales in changing blue-violet. They flick when you look away.'],
  ['wall_wave_paper', 'wall', 'Wave Paper', 58, '#6a9ac8', '#a8c8e8', 'waves', 'plain', 'draper', 'Soft blue waves. Very restful, as long as you do not count.'],
  ['wall_star_chart', 'wall', 'Star-Chart Paper', 74, '#1e2a4a', '#e0d4a0', 'stars', 'plain', 'draper', 'Midnight blue, speckled with correct constellations (and a few incorrect ones).'],
  ['wall_barnacle_damask', 'wall', 'Barnacle Damask', 78, '#b9a8c8', '#9a88b0', 'damask', 'plain', 'draper', 'Raised plaster in a pattern of shells. Do not lean on it.'],
  ['wall_plum_damask', 'wall', 'Plum Damask', 80, '#5a2a5c', '#8a4a8a', 'damask', 'plain', 'draper', 'Dark plum flock. Cosy gothic, with the emphasis on cosy.'],
  ['wall_black_gold', 'wall', 'Black-and-Gold Flock', 86, '#1e1a22', '#c8a850', 'damask', 'plain', 'draper', 'Black velvet-flock with gold fleurs. Impossible not to feel important.'],
  ['wall_oxblood', 'wall', 'Oxblood Leather-Paper', 76, '#6a2a2e', '#8a3a3e', 'diamond', 'plain', 'draper', 'Embossed deep red. The study of a person who reads a lot.'],
  ['wall_ivy_dark', 'wall', 'Ivy-Dark Paper', 64, '#2e4a3a', '#5a8a5a', 'vine', 'plain', 'draper', 'Heavy green ivy that has overgrown the repeat.'],
  ['wall_weeping', 'wall', 'Weeping Wallpaper', 110, '#6a7a9a', '#52628a', 'damask', 'weeping', 'draper', 'Blue-grey damask that slowly runs in streaks. It is not damp. It is sad.'],
  ['wall_watching', 'wall', 'Wallpaper of a Thousand Eyes', 150, '#9a8a6a', '#7a6a4a', 'damask', 'eyes', 'draper', 'Warm ochre flock. Some of the flowers have lids.'],
  ['wall_tide_tears', 'wall', 'Tide-Tear Stripe', 104, '#8a9aa8', '#6a7a8a', 'stripe', 'weeping', 'draper', 'Pale blue stripes, weeping from the top each evening.'],
  ['wall_blinking_stripe', 'wall', 'Blinking Stripe', 126, '#cdb98a', '#a8946a', 'stripe', 'eyes', 'draper', 'Cheerful cream stripes with an eye in every third band. They only blink when you do.'],
  ['wall_choir_eyes', 'wall', 'Choir of Eyes', 136, '#3a3250', '#5a4a70', 'diamond', 'eyes', 'draper', 'Deep indigo diamonds. The eyes line up as a congregation.'],
  ['wall_sobbing_plaster', 'wall', 'Sobbing Plaster', 98, '#c8c0b0', '#b0a898', 'plain', 'weeping', 'draper', 'Plain plaster that quietly weeps in the corners. It is nothing. It is a nothing that cries.'],
  // ---- floors
  ['floor_ochre_tile', 'floor', 'Ochre Hearth-Tile', 55, '#d9b266', '#c49a4e', 'tile', 'plain', 'pip', 'Warm clay tile, scrubbed to a pleasant shine.'],
  ['floor_tar_black', 'floor', 'Tarred Deck Planks', 48, '#5a5a62', '#44444c', 'plank', 'plain', 'pip', 'Ship-deck black. Very hard to see crumbs on.'],
  ['floor_oak_plank', 'floor', 'Honey Oak Planks', 40, '#b88a54', '#9a6f3e', 'plank', 'plain', 'pip', 'Wide oak boards, softly worn.'],
  ['floor_white_board', 'floor', 'Whitewashed Boards', 36, '#e0dccc', '#c4c0ac', 'plank', 'plain', 'pip', 'Limed boards. Wipe your feet, or do not.'],
  ['floor_drift_board', 'floor', 'Driftwood Boards', 34, '#a89a7c', '#8a7c60', 'plank', 'plain', 'pip', 'Mismatched silver boards from many wrecks.'],
  ['floor_walnut', 'floor', 'Dark Walnut Planks', 58, '#5a3a2a', '#3e281c', 'plank', 'plain', 'pip', 'Deep brown boards that hold the lamplight.'],
  ['floor_slate_flag', 'floor', 'Slate Flagstone', 50, '#6e7480', '#555a66', 'flag', 'plain', 'pip', 'Cold slate, pleasantly irregular.'],
  ['floor_check_bw', 'floor', 'Black & White Check', 62, '#e8e4d8', '#2a2a30', 'checker', 'plain', 'pip', 'Classic harbour-pub check. You will find yourself moving diagonally.'],
  ['floor_check_teal', 'floor', 'Teal & Cream Check', 60, '#e8dcb8', '#4a9a9a', 'checker', 'plain', 'pip', 'A softer check, for the less severe of mind.'],
  ['floor_terracotta', 'floor', 'Terracotta Tile', 54, '#b8603a', '#9a4c2c', 'tile', 'plain', 'pip', 'Southern clay that has never seen a southern sun.'],
  ['floor_delft', 'floor', 'Blue Delft Tile', 66, '#e4e8ec', '#3a5a9a', 'tile', 'plain', 'pip', 'White tile with a little blue ship in every square.'],
  ['floor_sandstone', 'floor', 'Sandstone Flags', 46, '#c8aa78', '#a88c5c', 'flag', 'plain', 'pip', 'Sandy flags. Warm underfoot.'],
  ['floor_herring', 'floor', 'Herringbone Driftboards', 70, '#c4a478', '#a4845a', 'herring', 'plain', 'draper', 'Hand-laid and salt-cured. Slightly mismatched on purpose.'],
  ['floor_dark_herring', 'floor', 'Dark Herringbone', 82, '#6a4a34', '#4a3224', 'herring', 'plain', 'draper', 'Chocolate parquet, laid in tight arrows.'],
  ['floor_shell_mosaic', 'floor', 'Shell Mosaic', 78, '#9ac8c0', '#e8dcc0', 'shell', 'plain', 'draper', 'Thousands of tiny shells, set by a patient hand.'],
  ['floor_scale_tile', 'floor', 'Fish-Scale Tile', 74, '#5a8ab0', '#88b4d4', 'scale', 'plain', 'draper', 'Blue ceramic scales. Cool on a summer day.'],
  ['floor_cabin_plaid', 'floor', 'Cabin Tartan', 56, '#8a3a32', '#2e3a5a', 'plaid', 'plain', 'draper', 'A woven tartan floorcloth tacked to the boards.'],
  ['floor_star_marble', 'floor', 'Star-Chart Marble', 96, '#1e2a4a', '#d8d0a0', 'stars', 'plain', 'draper', 'Midnight marble with a glittering vein of constellations.'],
  ['floor_black_marble', 'floor', 'Black Marble Diamonds', 88, '#1c1a20', '#7a7a88', 'diamond', 'plain', 'draper', 'Polished black diamonds. Your reflection is a little behind.'],
  ['floor_bone_parquet', 'floor', 'Bone Parquet', 92, '#e0d8c0', '#bcb298', 'herring', 'plain', 'draper', 'Pale parquet laid like a very long spine.'],
  ['floor_moss_stone', 'floor', 'Moss-Flag Stone', 52, '#6e8a62', '#4a6240', 'flag', 'plain', 'draper', 'Old flags with moss in every joint.'],
  ['floor_watching', 'floor', 'Watching Parquet', 120, '#8a6a4a', '#6a4a30', 'herring', 'eyes', 'draper', 'Dark parquet with shifting eyes inlaid in the knots. They are only decorative. They are only looking.'],
  ['floor_blink_check', 'floor', 'Blinking Check', 124, '#d8d0b4', '#3a3a42', 'checker', 'eyes', 'draper', 'Black and cream, with an eye in every black square. Walk on the white.'],
  ['floor_weeping_flag', 'floor', 'Weeping Flagstone', 108, '#5a6a7a', '#44525e', 'flag', 'weeping', 'draper', 'Stone that puddles where you stood a moment ago.'],
  ['floor_tide_tears', 'floor', 'Tide-Tear Planks', 100, '#7a8a8e', '#5e6e72', 'plank', 'weeping', 'draper', 'Salt-grey boards, beaded with small bright tears.'],
];
export const FINISHES: Finish[] = ROWS.map(([id, slot, name, price, color, color2, pattern, kind, shop, blurb]) => ({ id, slot, name, price, color, color2, pattern, kind, shop, blurb }));
export const FINISH_BY_ID: Record<string, Finish> = Object.fromEntries(FINISHES.map((f) => [f.id, f]));
