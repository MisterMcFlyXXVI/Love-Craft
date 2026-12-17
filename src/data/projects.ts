import type { SaveState } from '../types';
import { toolTier } from './toolCatalog';
import { COSTS } from './economy';

/**
 * Pass 4: structured, multi-step community / building projects, funded at the Village Ledger.
 * Completing steps unlocks permanent structures, blueprints and the hook to the sealed Abyssal Grotto.
 */
export interface ProjectStep { label: string; need: Array<[string, number]>; teeth?: number }
export interface ProjectDef {
  id: string; name: string; blurb: string; reward: string;
  steps: ProjectStep[];
  /** Why it is not available yet, or '' when open. */
  locked: (s: SaveState) => string;
}

export const PROJECTS: ProjectDef[] = [
  {
    id: 'causeway_lamps', name: 'Lamps for the Causeway',
    blurb: 'Light the sandbars so the shoals stop drinking footsteps.',
    reward: 'Five permanent lantern posts along the Broken Bridge approaches into Area 2, and +15 Devotion.',
    steps: [
      { label: 'Raise the posts', need: [['timber', 4], ['driftwood', 3]] },
      { label: 'Cast the lanterns', need: [['brass_scrap', 3], ['sea_glass', 3]] },
      { label: 'Wake the flame', need: [['pearl_oyster', 1], ['whalebone', 2]], teeth: 2_500 },
    ],
    locked: (s) => (s.blueprints.includes('vaulting_pole') || (s.inventory.vaulting_pole ?? 0) > 0 ? '' : 'Learn the Vaulting Pole first.'),
  },
  {
    id: 'tidewatch_obelisk', name: "The Tidewatcher's Obelisk",
    blurb: 'A standing stone for the plaza, to remind the sea whose land this is.',
    reward: 'A permanent obelisk by the plaza, +30 Devotion, and Armitage\'s Grave-Iron blueprint.',
    steps: [
      { label: 'Quarry the stone', need: [['whalebone', 3], ['rusted_relic', 2]] },
      { label: 'Inscribe the coins', need: [['ancient_coin', 2], ['shell_chitin', 4]] },
      { label: 'Set the eye', need: [['ocular_lens', 2], ['blight_sap', 2]], teeth: 6_000 },
    ],
    locked: (s) => (s.manorTier >= 1 ? '' : 'Needs the Salt-Timber Cottage (Broker Obediah Marsh).'),
  },
  {
    id: 'abyssal_seal', name: 'Unseal the Abyssal Grotto',
    blurb: 'The sealed grotto under the High Meadow cliff breathes with the tide. It can be asked to open.',
    reward: 'The seal breaks: descend into the Abyssal Grotto from its mouth in Area 2 (deep-pool fishing, abyssal relics and crystals). +50 Devotion.',
    steps: [
      { label: 'Offer sight', need: [['ocular_lens', 3], ['pearl_oyster', 3]] },
      { label: 'Offer the egg', need: [['void_egg', 2], ['blight_sap', 3]] },
      { label: 'Offer the name', need: [['hagfish_slime', 4], ['ancient_coin', 3]], teeth: COSTS.grottoSeal },
    ],
    locked: (s) => {
      if ((s.projects.causeway_lamps ?? 0) < 3 || (s.projects.tidewatch_obelisk ?? 0) < 3) return 'Finish the Causeway Lamps and the Tidewatcher\'s Obelisk first.';
      const t = { net: toolTier(s, 'net'), shovel: toolTier(s, 'shovel'), axe: toolTier(s, 'axe') };
      return t.net >= 2 && t.shovel >= 2 && t.axe >= 2 ? '' : 'Master the Whisper Net, Grave-Iron Shovel and Void-Edge Axe.';
    },
  },
];
export const PROJECT_BY_ID: Record<string, ProjectDef> = Object.fromEntries(PROJECTS.map((p) => [p.id, p]));
export const projectDone = (s: Pick<SaveState, 'projects'>, id: string): boolean => (s.projects[id] ?? 0) >= (PROJECT_BY_ID[id]?.steps.length ?? 99);

/** Where the Causeway Lamps stand once built (tile coordinates, all walkable decor spots). */
export const CAUSEWAY_LAMP_TILES: Array<[number, number]> = [[29, 49], [30, 52], [37, 49], [37, 52], [44, 50]];
export const OBELISK_TILE: [number, number] = [27, 44];
