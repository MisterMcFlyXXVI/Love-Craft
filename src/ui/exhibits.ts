import { ITEMS } from '../data/catalog';
import { BUG_DEFS, FISH_DEFS, SHADOW_LABEL } from '../data/fishCatalog';
import { SEA_ALL_IDS } from '../data/contentFauna';
import { curatorNote } from '../data/roster';
import { EXHIBIT_DISPLAY_CAP, EXHIBITS, exhibitOf, ExhibitId, plaqueFor } from '../data/museum';
import type { Exhibit } from '../data/museum';
import type { SaveState } from '../types';

/**
 * Pass 5: the Reliquary's Exhibit Catalogue. One section per display (Grand Coastal Tank, Abyssal Tank, North Gallery)
 * with a brass-plaque card for each donated specimen, a completion bar, and the species still missing.
 *
 * Capacity is intentionally below the catalogue size: 16 + 14 + 10 = 40 of 193 specimens can be displayed at once
 * (coastal 70, abyss 40, gallery 83). Every donation past an exhibit's cap stays catalogued in storage; its plaque
 * must say "In storage", including in the North Gallery.
 */
const ORDER = ['tiny', 'small', 'medium', 'large', 'huge', 'anomaly'];

/** Every species / relic that belongs in each exhibit, in a stable order. */
export function exhibitRoster(id: ExhibitId): string[] {
  if (id === 'gallery') return [...BUG_DEFS.map((d) => d.id), ...Object.values(ITEMS).filter((i) => i.museumWing === 'lithic').map((i) => i.id)];
  const fish = [...FISH_DEFS].filter((d) => exhibitOf(d.id) === id).sort((a, b) => ORDER.indexOf(a.shadow) - ORDER.indexOf(b.shadow) || a.id.localeCompare(b.id)).map((d) => d.id);
  return [...fish, ...SEA_ALL_IDS.filter((s) => exhibitOf(s) === id)];
}

export function exhibitProgress(state: SaveState, id: ExhibitId): { donated: number; total: number } {
  const roster = exhibitRoster(id);
  return { donated: roster.filter((r) => state.donations.includes(r)).length, total: roster.length };
}

/** Plaque label for a donated specimen at index `donatedIndex` in its exhibit's catalogue order. */
export function exhibitDisplayStatus(exhibit: Pick<Exhibit, 'cap'>, donatedIndex: number): 'In storage' | 'On display' {
  return donatedIndex >= exhibit.cap ? 'In storage' : 'On display';
}

export function renderExhibits(state: SaveState, focus: ExhibitId | null): HTMLElement {
  const root = document.createElement('div');
  root.className = 'exhibits';
  const all = EXHIBITS.reduce((a, e) => { const p = exhibitProgress(state, e.id); return { d: a.d + p.donated, t: a.t + p.total }; }, { d: 0, t: 0 });
  const head = document.createElement('p');
  head.className = 'guide-head';
  head.innerHTML = `<b>Exhibit Catalogue</b> · ${all.d}/${all.t} specimens preserved · display cap ${EXHIBIT_DISPLAY_CAP}/${all.t} at once; overflow stays in storage · ${Math.round((all.d / Math.max(1, all.t)) * 100)}% complete`;
  root.appendChild(head);
  for (const ex of EXHIBITS) {
    const sec = document.createElement('section');
    sec.className = `exhibit${focus === ex.id ? ' focus' : ''}`;
    sec.dataset.exhibit = ex.id;
    const roster = exhibitRoster(ex.id);
    const have = roster.filter((r) => state.donations.includes(r));
    const prog = exhibitProgress(state, ex.id);
    sec.innerHTML = `
      <h3 class="exhibit-h">${ex.name}</h3>
      <div class="exhibit-sub">${ex.blurb}</div>
      <div class="exhibit-bar"><div style="width:${Math.round((prog.donated / Math.max(1, prog.total)) * 100)}%"></div></div>
      <div class="exhibit-count">${prog.donated}/${prog.total} preserved${have.length > ex.cap ? ` · ${have.length - ex.cap} in storage` : ''}</div>`;
    const grid = document.createElement('div');
    grid.className = 'grid-cards plaque-grid';
    have.forEach((id, i) => {
      const pl = plaqueFor(id, state.records[id]);
      const def = FISH_DEFS.find((d) => d.id === id);
      const displayStatus = exhibitDisplayStatus(ex, i);
      const card = document.createElement('div');
      card.className = `card-tile plaque${pl.rarity === 'eldritch' ? ' horror' : ''}${displayStatus === 'In storage' ? ' stored' : ''}`;
      card.innerHTML = `<div class="plaque-top"><span class="plaque-no">No.${String(roster.indexOf(id) + 1).padStart(2, '0')}</span>${def ? `<span class="g-shadow ${def.shadow}">${SHADOW_LABEL[def.shadow]}</span>` : ''}<span class="g-status donated">${displayStatus}</span></div>
        <strong>${pl.title}</strong>${pl.lines.map((l) => `<div class="g-desc">${l}</div>`).join('')}<div class="g-desc curator">${curatorNote(id)}</div>`;
      grid.appendChild(card);
    });
    for (const id of roster.filter((r) => !state.donations.includes(r)).slice(0, Math.max(0, 6 - have.length))) {
      const seen = (state.records[id]?.count ?? 0) > 0 || (state.inventory[id] ?? 0) > 0;
      const card = document.createElement('div');
      card.className = 'card-tile plaque empty';
      card.innerHTML = `<div class="plaque-top"><span class="plaque-no">No.${String(roster.indexOf(id) + 1).padStart(2, '0')}</span></div><strong>${seen ? ITEMS[id].name : '???'}</strong><div class="g-desc">${seen ? ((state.inventory[id] ?? 0) > 0 ? 'In your satchel: donate it to fill this plaque.' : 'Seen, but never preserved.') : 'An empty plaque. Something is meant to hang here.'}</div>`;
      grid.appendChild(card);
    }
    sec.appendChild(grid);
    root.appendChild(sec);
  }
  if (focus) requestAnimationFrame(() => root.querySelector('.exhibit.focus')?.scrollIntoView({ block: 'nearest' }));
  return root;
}
