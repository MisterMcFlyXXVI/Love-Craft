import { ITEMS } from '../data/catalog';
import { FISH_HABITAT, SEA_ALL_IDS, SEA_HABITAT, SEA_DEEP_IDS } from '../data/contentFauna';
import { BUG_DEFS, FISH_DEFS, PHASE_NAME, SEASON_INFO, SEASON_ORDER, SHADOW_LABEL } from '../data/fishCatalog';
import { SEA_SHORE_DEFS as SEA_SHORE } from '../data/contentFauna';
import { eligibleFish } from '../state/fishSim';
import { SaveState, Season, TideLevel, TimePhase } from '../types';
import { tideIn } from '../data/weather';

/** Catalog tides were authored low / rising / high; "rising" means mid-tide, so it reads Rising or Falling. */
const tideWords = (list: TideLevel[]): string => list.map((t) => (t === 'rising' ? 'Rising or Falling' : t[0].toUpperCase() + t.slice(1))).join(' / ');

/**
 * Critterpedia-style Field Guide: one card per fish / critter with its shadow size, seasons, time of day,
 * water and tide, whether it is out right now, your record, and its Reliquary status.
 * Entries you have never caught stay "???" with only the shadow size and place - like the real thing.
 */

export type GuideTab = 'fish' | 'bugs' | 'sea' | 'relics';
export interface GuideEnv { season: Season; phase: TimePhase; tide: TideLevel; dread: number }

const PH_SHORT: Record<TimePhase, string> = { dawn: 'Dawn', afternoon: 'Day', dusk: 'Dusk', witching: 'Night' };
const ZONE_NAME = { surf: 'Surf', dock: 'Dock', tidepool: 'Tidepool', abyss: 'Abyssal Grotto' } as const;

export function isKnown(state: SaveState, id: string): boolean {
  return (state.records[id]?.count ?? 0) > 0 || state.donations.includes(id) || (state.inventory[id] ?? 0) > 0;
}

const chips = <T extends string>(all: T[], on: T[], label: (v: T) => string, cur?: T): string =>
  all.map((v) => `<span class="chip${on.includes(v) ? ' on' : ''}${cur === v && on.includes(v) ? ' now' : ''}">${label(v)}</span>`).join('');

export const RELIC_IDS = (): string[] => Object.values(ITEMS).filter((i) => i.museumWing === 'lithic').map((i) => i.id);

export function guideCounts(state: SaveState): { fishKnown: number; fishTotal: number; bugKnown: number; bugTotal: number; seaKnown: number; seaTotal: number; relicKnown: number; relicTotal: number } {
  return {
    fishKnown: FISH_DEFS.filter((d) => isKnown(state, d.id)).length,
    fishTotal: FISH_DEFS.length,
    bugKnown: BUG_DEFS.filter((d) => isKnown(state, d.id)).length,
    bugTotal: BUG_DEFS.length,
    seaKnown: SEA_ALL_IDS.filter((id) => isKnown(state, id)).length,
    seaTotal: SEA_ALL_IDS.length,
    relicKnown: RELIC_IDS().filter((id) => isKnown(state, id)).length,
    relicTotal: RELIC_IDS().length,
  };
}

export function renderFieldGuide(state: SaveState, tab: GuideTab, env: GuideEnv): HTMLElement {
  const root = document.createElement('div');
  root.className = 'guide';
  const c = guideCounts(state);
  const donatedOf = (ids: string[]): number => ids.filter((id) => state.donations.includes(id)).length;
  const ids = tab === 'fish' ? FISH_DEFS.map((d) => d.id) : tab === 'bugs' ? BUG_DEFS.map((d) => d.id) : tab === 'sea' ? SEA_ALL_IDS : RELIC_IDS();
  const known = tab === 'fish' ? c.fishKnown : tab === 'bugs' ? c.bugKnown : tab === 'sea' ? c.seaKnown : c.relicKnown;
  const head = document.createElement('p');
  head.className = 'guide-head';
  head.innerHTML = `<b>${SEASON_INFO[env.season].name}</b> · ${known}/${ids.length} recorded · ${donatedOf(ids)} in the Reliquary`;
  root.appendChild(head);

  const grid = document.createElement('div');
  grid.className = 'grid-cards guide-grid';
  const order = ['tiny', 'small', 'medium', 'large', 'huge', 'anomaly'];
  const fishSorted = [...FISH_DEFS].sort((a, b) => order.indexOf(a.shadow) - order.indexOf(b.shadow) || (ITEMS[a.id]?.name ?? '').localeCompare(ITEMS[b.id]?.name ?? ''));
  const entries = tab === 'fish' ? fishSorted.map((d) => d.id) : tab === 'bugs' ? BUG_DEFS.map((d) => d.id) : tab === 'sea' ? SEA_ALL_IDS : RELIC_IDS();
  entries.forEach((id, i) => {
    const item = ITEMS[id];
    if (!item) return;
    const rec = state.records[id];
    const known = isKnown(state, id);
    const donated = state.donations.includes(id);
    const card = document.createElement('div');
    card.className = `card-tile guide-card${known ? '' : ' unknown'}${item.rarity === 'eldritch' ? ' horror' : ''}`;
    const no = String(i + 1).padStart(2, '0');
    const status = donated ? '<span class="g-status donated">In Reliquary</span>' : known ? '<span class="g-status caught">Caught</span>' : '<span class="g-status">Unseen</span>';
    if (tab === 'fish') {
      const def = FISH_DEFS.find((d) => d.id === id)!;
      const now = eligibleFish(def, env, 'surf') || eligibleFish(def, env, 'dock') || eligibleFish(def, env, 'tidepool') || eligibleFish(def, env, 'abyss');
      const rodNames = ['', 'Needs Barnacle-Iron Rod+', 'Needs Abyssal Sinew Rod'];
      card.innerHTML = `
        <div class="g-top"><span class="g-no">No.${no}</span><span class="g-shadow ${def.shadow}">${SHADOW_LABEL[def.shadow]} shadow</span>${status}</div>
        <strong>${known ? item.name : '???'}</strong>
        <div class="g-place">${FISH_HABITAT[id] ? `${FISH_HABITAT[id]} · ` : ''}${def.zones.map((z) => ZONE_NAME[z]).join(' · ')}</div>
        ${known ? `
          <div class="g-row"><span class="g-k">Season</span>${chips(SEASON_ORDER, def.seasons, (s) => SEASON_INFO[s].short.slice(0, 2), env.season)}</div>
          <div class="g-row"><span class="g-k">Time</span>${chips(['dawn', 'afternoon', 'dusk', 'witching'] as TimePhase[], def.phases, (p) => PH_SHORT[p], env.phase)}</div>
          ${def.tides ? `<div class="g-row"><span class="g-k">Tide</span>${tideWords(def.tides)}</div>` : ''}
          ${def.minDread ? `<div class="g-row"><span class="g-k">Dread</span>${def.minDread}%+</div>` : ''}
          ${def.rodMin ? `<div class="g-note">${rodNames[def.rodMin]}</div>` : ''}
          <div class="g-desc">${item.description}</div>
          <div class="g-rec">${rec ? `Caught ${rec.count} · Best ${rec.best.toFixed(1)} cm` : 'In the satchel'} · ${item.valueTeeth.toLocaleString('en-US')}T</div>
          ${now ? '<div class="g-now">Out now</div>' : ''}
        ` : `<div class="g-desc">Cast near the shadow to find out what this is.</div>`}
      `;
    } else if (tab === 'sea') {
      const deep = SEA_DEEP_IDS.includes(id);
      const sdef = BUG_DEFS.find((d) => d.id === id) ?? SEA_SHORE.find((d) => d.id === id);
      const now = sdef ? sdef.seasons.includes(env.season) && sdef.phases.includes(env.phase) && tideIn(sdef.tides, env.tide) : false;
      card.innerHTML = `
        <div class="g-top"><span class="g-no">No.${no}</span><span class="g-shadow ${deep ? 'large' : 'small'}">${deep ? 'Deep find' : 'Wash-up'}</span>${status}</div>
        <strong>${known ? item.name : '???'}</strong>
        <div class="g-place">${SEA_HABITAT[id]}</div>
        ${known ? `
          ${sdef ? `<div class="g-row"><span class="g-k">Season</span>${chips(SEASON_ORDER, sdef.seasons, (s) => SEASON_INFO[s].short.slice(0, 2), env.season)}</div>
          <div class="g-row"><span class="g-k">Time</span>${chips(['dawn', 'afternoon', 'dusk', 'witching'] as TimePhase[], sdef.phases, (p) => PH_SHORT[p], env.phase)}</div>
          ${sdef.tides ? `<div class="g-row"><span class="g-k">Tide</span>${tideWords(sdef.tides)}</div>` : ''}` : '<div class="g-row"><span class="g-k">Found</span>Harvest nodes in the Abyssal Grotto</div>'}
          <div class="g-desc">${item.description}</div>
          <div class="g-rec">${rec ? `Found ${rec.count}` : 'In the satchel'} · ${item.valueTeeth.toLocaleString('en-US')}T</div>
          ${now ? '<div class="g-now">Out now</div>' : ''}
        ` : `<div class="g-desc">${deep ? 'Something lives in the deep-pool nodes. Harvest them with a free hand.' : 'Sweep a net along the waterline when the tide is out.'}</div>`}
      `;
    } else if (tab === 'relics') {
      card.innerHTML = `
        <div class="g-top"><span class="g-no">No.${no}</span><span class="g-shadow tiny">Relic</span>${status}</div>
        <strong>${known ? item.name : '???'}</strong>
        ${known ? `<div class="g-desc">${item.description}</div><div class="g-rec">${item.rarity === 'eldritch' ? 'Eldritch' : item.rarity === 'uncommon' ? 'Uncommon' : 'Common'} · ${item.valueTeeth.toLocaleString('en-US')}T</div>` : `<div class="g-desc">Dig the mounds, search the wrecks, or harvest the drowned ruins below the Grotto Shoal.</div>`}
      `;
    } else {
      const def = BUG_DEFS.find((d) => d.id === id)!;
      const now = def.seasons.includes(env.season) && def.phases.includes(env.phase) && tideIn(def.tides, env.tide);
      card.innerHTML = `
        <div class="g-top"><span class="g-no">No.${no}</span><span class="g-shadow tiny">Net critter</span>${status}</div>
        <strong>${known ? item.name : '???'}</strong>
        ${known ? `
          <div class="g-row"><span class="g-k">Season</span>${chips(SEASON_ORDER, def.seasons, (s) => SEASON_INFO[s].short.slice(0, 2), env.season)}</div>
          <div class="g-row"><span class="g-k">Time</span>${chips(['dawn', 'afternoon', 'dusk', 'witching'] as TimePhase[], def.phases, (p) => PH_SHORT[p], env.phase)}</div>
          ${def.tides ? `<div class="g-row"><span class="g-k">Tide</span>${tideWords(def.tides)}</div>` : ''}
          <div class="g-desc">${item.description}</div>
          <div class="g-rec">${rec ? `Netted ${rec.count}` : 'In the satchel'} · ${item.valueTeeth.toLocaleString('en-US')}T</div>
          ${now ? '<div class="g-now">Out now</div>' : ''}
        ` : `<div class="g-desc">Sweep a net near something that scuttles.</div>`}
      `;
    }
    grid.appendChild(card);
  });
  root.appendChild(grid);
  void PHASE_NAME;
  return root;
}
