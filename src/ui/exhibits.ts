import { ITEMS } from '../data/catalog';
import { FISH_DEFS, SHADOW_LABEL } from '../data/fishCatalog';
import { SEA_ALL_IDS } from '../data/contentFauna';
import { curatorNote } from '../data/roster';
import { EXHIBIT_DISPLAY_CAP, EXHIBITS, exhibitDonations, exhibitOf, exhibitPopulation, ExhibitId, plaqueFor, WING_CAP } from '../data/museum';
import type { ExhibitWing } from '../data/museum';
import type { SaveState } from '../types';

/**
 * Reliquary Exhibit Catalogue. One section per wing display (Grand Coastal Tank, Tidewater Pelagic Tank, Abyssal
 * Tank, Butterfly & Critter Atrium, Relic Gallery) with a brass-plaque card for each donated specimen, a completion
 * bar, and the species still missing.
 *
 * Capacity is intentionally below the catalogue size: 16 + 14 + 12 + 24 + 4 = 70 specimens can be displayed at once.
 * Every donation past its exhibit's cap stays catalogued in storage; its plaque says "In storage", never "On display",
 * and the same donation-order rule decides what the 3D renderer physically places.
 */
const ORDER = ['tiny', 'small', 'medium', 'large', 'huge', 'anomaly'];

const sortAlpha = (ids: string[]): string[] => [...ids].sort((a, b) => a.localeCompare(b));
const WING_LABEL: Record<ExhibitWing, string> = { tanks: 'Tanks', atrium: 'Atrium', gallery: 'Gallery' };

/** Every species / relic that belongs in each exhibit, in a stable order. */
export function exhibitRoster(id: ExhibitId): string[] {
  if (id === 'atrium') return sortAlpha(Object.values(ITEMS).filter((i) => i.museumWing === 'entomology').map((i) => i.id));
  if (id === 'gallery') return sortAlpha(Object.values(ITEMS).filter((i) => i.museumWing === 'lithic').map((i) => i.id));
  const fish = [...FISH_DEFS].filter((d) => exhibitOf(d.id) === id).sort((a, b) => ORDER.indexOf(a.shadow) - ORDER.indexOf(b.shadow) || a.id.localeCompare(b.id)).map((d) => d.id);
  const sea = SEA_ALL_IDS.filter((s) => exhibitOf(s) === id).sort((a, b) => a.localeCompare(b));
  return [...fish, ...sea];
}

export function exhibitProgress(state: SaveState, id: ExhibitId): { donated: number; total: number } {
  const roster = exhibitRoster(id);
  const have = new Set(state.donations);
  return { donated: roster.filter((r) => have.has(r)).length, total: roster.length };
}

/** Summaries for the museum UI: per-wing on-display / capacity / in-storage counts for a donation list. */
export function exhibitSummary(state: Pick<SaveState, 'donations'>): {
  preserved: number; total: number; onDisplay: number; displayCap: number; inStorage: number;
  wings: Record<ExhibitWing, { onDisplay: number; cap: number; inStorage: number }>;
} {
  const pop = exhibitPopulation(state.donations);
  const wings: Record<ExhibitWing, { onDisplay: number; cap: number; inStorage: number }> = {
    tanks: { onDisplay: 0, cap: WING_CAP.tanks, inStorage: 0 },
    atrium: { onDisplay: 0, cap: WING_CAP.atrium, inStorage: 0 },
    gallery: { onDisplay: 0, cap: WING_CAP.gallery, inStorage: 0 },
  };
  let total = 0;
  for (const ex of EXHIBITS) {
    wings[ex.wing].onDisplay += pop.shown[ex.id].length;
    wings[ex.wing].inStorage += pop.stored[ex.id].length;
    total += exhibitRoster(ex.id).length;
  }
  const preserved = Object.values(pop.donated).reduce((a, b) => a + b.length, 0);
  const onDisplay = Object.values(pop.shown).reduce((a, b) => a + b.length, 0);
  return { preserved, total, onDisplay, displayCap: EXHIBIT_DISPLAY_CAP, inStorage: Object.values(pop.stored).reduce((a, b) => a + b.length, 0), wings };
}

export function renderExhibits(state: SaveState, focus: ExhibitId | null): HTMLElement {
  const root = document.createElement('div');
  root.className = 'exhibits';
  const sum = exhibitSummary(state);
  const head = document.createElement('p');
  head.className = 'guide-head';
  head.innerHTML = `<b>Exhibit Catalogue</b> · ${sum.preserved}/${sum.total} preserved · on display ${sum.onDisplay}/${sum.displayCap}` +
    ` (${(Object.keys(WING_LABEL) as ExhibitWing[]).map((w) => `${WING_LABEL[w]} ${sum.wings[w].onDisplay}/${sum.wings[w].cap}`).join(' · ')})` +
    ` · ${sum.inStorage} in storage · ${Math.round((sum.preserved / Math.max(1, sum.total)) * 100)}% complete`;
  root.appendChild(head);
  for (const ex of EXHIBITS) {
    const sec = document.createElement('section');
    sec.className = `exhibit${focus === ex.id ? ' focus' : ''}`;
    sec.dataset.exhibit = ex.id;
    sec.dataset.wing = ex.wing;
    const roster = exhibitRoster(ex.id);
    const have = exhibitDonations(state.donations, ex.id);
    const prog = exhibitProgress(state, ex.id);
    const shown = Math.min(have.length, ex.cap);
    const stored = Math.max(0, have.length - ex.cap);
    sec.innerHTML = `
      <h3 class="exhibit-h">${ex.name} <span class="exhibit-wing">${WING_LABEL[ex.wing]}</span></h3>
      <div class="exhibit-sub">${ex.blurb}</div>
      <div class="exhibit-bar"><div style="width:${Math.round((prog.donated / Math.max(1, prog.total)) * 100)}%"></div></div>
      <div class="exhibit-count">${prog.donated}/${prog.total} preserved · ${shown}/${ex.cap} on display${stored ? ` · ${stored} in storage` : ''}</div>`;
    const grid = document.createElement('div');
    grid.className = 'grid-cards plaque-grid';
    have.forEach((id, i) => {
      const pl = plaqueFor(id, state.records[id]);
      const def = FISH_DEFS.find((d) => d.id === id);
      const displayStatus = i >= ex.cap ? 'In storage' : 'On display';
      const card = document.createElement('div');
      card.className = `card-tile plaque${pl.rarity === 'eldritch' ? ' horror' : ''}${displayStatus === 'In storage' ? ' stored' : ''}`;
      card.dataset.status = displayStatus;
      card.innerHTML = `<div class="plaque-top"><span class="plaque-no">No.${String(roster.indexOf(id) + 1).padStart(2, '0')}</span>${def ? `<span class="g-shadow ${def.shadow}">${SHADOW_LABEL[def.shadow]}</span>` : ''}<span class="g-status donated">${displayStatus}</span></div>
        <strong>${pl.title}</strong>${pl.lines.map((l) => `<div class="g-desc">${l}</div>`).join('')}<div class="g-desc curator">${curatorNote(id)}</div>`;
      grid.appendChild(card);
    });
    const haveSet = new Set(have);
    for (const id of roster.filter((r) => !haveSet.has(r)).slice(0, Math.max(0, 6 - have.length))) {
      const unseen = (state.records[id]?.count ?? 0) > 0 || (state.inventory[id] ?? 0) > 0;
      const card = document.createElement('div');
      card.className = 'card-tile plaque empty';
      card.innerHTML = `<div class="plaque-top"><span class="plaque-no">No.${String(roster.indexOf(id) + 1).padStart(2, '0')}</span></div><strong>${unseen ? ITEMS[id].name : '???'}</strong><div class="g-desc">${unseen ? ((state.inventory[id] ?? 0) > 0 ? 'In your satchel: donate it to fill this plaque.' : 'Seen, but never preserved.') : 'An empty plaque. Something is meant to hang here.'}</div>`;
      grid.appendChild(card);
    }
    sec.appendChild(grid);
    root.appendChild(sec);
  }
  if (focus) requestAnimationFrame(() => root.querySelector('.exhibit.focus')?.scrollIntoView({ block: 'nearest' }));
  return root;
}
