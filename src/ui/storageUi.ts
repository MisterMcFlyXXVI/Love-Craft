import { fmtT, STORAGE_CAP } from '../data/economy';
import { ITEMS } from '../data/catalog';
import { soundEngine } from '../audio/soundEngine';
import { addItem, removeItem, saveState } from '../state/gameState';
import { tutorialNoteExchange } from '../data/tutorial';
import type { SaveState } from '../types';
import type { Ui } from './rosterUi';
import { itemIconSvg } from './itemIcon';

/**
 * Pass 11: the ACNH-style Sell Counter (Wilbur & Whate) and the Sanctum Storage chest. Both are filterable item lists
 * that repaint in place, so typing in the search box never loses focus.
 */
type SellGroup = 'all' | 'forage' | 'fish' | 'critters' | 'fruit' | 'other';
type StoreGroup = 'all' | 'furniture' | 'tools' | 'catch' | 'relics' | 'wardrobe' | 'finishes' | 'materials';
type Sort = 'name' | 'value' | 'count';

const nm = (id: string): string => ITEMS[id]?.name ?? id;
const isWorn = (st: SaveState, id: string): boolean => { const w = ITEMS[id]?.wear; return !!w && st.roster.worn[w.slot] === id; };
const unitPrice = (id: string): number => ITEMS[id]?.valueTeeth ?? 0;

/** Tools grant tiers by ownership and art pieces belong to Armitage: neither may be sold or stored. */
export function tradable(st: SaveState, id: string): boolean {
  const it = ITEMS[id];
  return !!it && it.category !== 'tool' && !id.startsWith('piece_') && !isWorn(st, id);
}
const sellGroup = (id: string): Exclude<SellGroup, 'all'> => {
  const it = ITEMS[id];
  if (id.startsWith('fruit_')) return 'fruit';
  if (it.category === 'fish') return 'fish';
  if (it.category === 'bug') return 'critters';
  if (it.category === 'forage' || it.category === 'material') return 'forage';
  return 'other';
};
const storeGroup = (id: string): Exclude<StoreGroup, 'all'> => {
  const it = ITEMS[id];
  if (/^(wall|floor)_/.test(id)) return 'finishes';
  if (it.wear || id.startsWith('wear_')) return 'wardrobe';
  if (it.category === 'tool' || it.toolKind || it.rodTier !== undefined) return 'tools';
  if (it.furn || (it.placeable && !it.trophyOf && !it.prop?.tree)) return 'furniture';
  if (it.category === 'fish' || it.category === 'bug') return 'catch';
  if (it.category === 'relic' || id.startsWith('piece_')) return 'relics';
  return 'materials';
};

let sellGroupSel: SellGroup = 'all';
let storeGroupSel: StoreGroup = 'all';
let sellQuery = '', storeQuery = '';
let storeSort: Sort = 'name', sellSort: Sort = 'name';
let storeSide: 'bag' | 'storage' = 'bag';
let lastSale = '';

const sortIds = (ids: string[], by: Sort, qty: (id: string) => number): string[] =>
  ids.sort((a, b) => by === 'value' ? unitPrice(b) - unitPrice(a) || nm(a).localeCompare(nm(b)) : by === 'count' ? qty(b) - qty(a) || nm(a).localeCompare(nm(b)) : nm(a).localeCompare(nm(b)));

function chips<T extends string>(root: HTMLElement, label: string, opts: Array<[T, string]>, cur: T, set: (v: T) => void): void {
  const row = document.createElement('div'); row.className = 'chip-row';
  if (label) { const l = document.createElement('span'); l.className = 'dim'; l.textContent = label; row.appendChild(l); }
  for (const [v, text] of opts) {
    const b = document.createElement('button'); b.className = `chip-btn${cur === v ? ' on' : ''}`; b.textContent = text;
    b.addEventListener('click', () => set(v));
    row.appendChild(b);
  }
  root.appendChild(row);
}
function searchBox(root: HTMLElement, value: string, onInput: (v: string) => void): void {
  const s = document.createElement('input'); s.type = 'search'; s.className = 'craft-search'; s.placeholder = 'Search items...'; s.value = value;
  s.addEventListener('input', () => onInput(s.value.trim().toLowerCase()));
  root.appendChild(s);
}
function row(list: HTMLElement, html: string): HTMLDivElement {
  const c = document.createElement('div'); c.className = 'card-tile craft-card storage-row'; c.innerHTML = html; list.appendChild(c); return c;
}
function rowBtn(p: HTMLElement, label: string, fn: () => void, primary = false): void {
  const b = document.createElement('button'); b.className = `eldritch-btn${primary ? ' primary' : ''}`; b.textContent = label; b.addEventListener('click', fn); p.appendChild(b);
}
const bump = (root: HTMLElement, st: SaveState): void => {
  const p = root.querySelector('.shop-purse'); if (p) p.textContent = `Teeth ${fmtT(st.teeth)} · Pearls ${st.pearls}`;
};

// ---------------------------------------------------------------- Sell counter
export function renderSellCounter(root: HTMLElement, st: SaveState, ui: Ui): void {
  const head = document.createElement('p'); head.className = 'dim shop-note';
  head.textContent = 'Wilbur: Sell Items! Whate: ...anything you carry! Wilbur: At fair prices. Whate: Fair to us.';
  root.appendChild(head);
  const readout = document.createElement('div'); readout.className = 'sell-readout'; root.appendChild(readout);
  const paintReadout = (): void => { readout.textContent = lastSale || 'Pick something to sell. Tools, worn clothes and art pieces are not for sale.'; readout.classList.toggle('on', !!lastSale); };
  paintReadout();

  chips<SellGroup>(root, '', [['all', 'All'], ['forage', 'Forage & Materials'], ['fish', 'Fish'], ['critters', 'Critters'], ['fruit', 'Fruit'], ['other', 'Other']], sellGroupSel, (v) => { sellGroupSel = v; ui.rerender(); });
  chips<Sort>(root, 'Sort:', [['name', 'Name'], ['value', 'Value'], ['count', 'Count']], sellSort, (v) => { sellSort = v; ui.rerender(); });
  const list = document.createElement('div'); list.className = 'storage-list';
  const inView = (): string[] => sortIds(Object.keys(st.inventory).filter((id) => (st.inventory[id] ?? 0) > 0 && tradable(st, id) && (unitPrice(id) > 0 || ITEMS[id].valuePearls > 0)
    && (sellGroupSel === 'all' || sellGroup(id) === sellGroupSel) && (!sellQuery || nm(id).toLowerCase().includes(sellQuery))), sellSort, (id) => st.inventory[id] ?? 0);
  const sell = (id: string, qty: number): number => {
    const q = Math.min(qty, st.inventory[id] ?? 0); if (q <= 0 || !removeItem(st, id, q)) return 0;
    const t = unitPrice(id) * q, pl = ITEMS[id].valuePearls * q;
    st.teeth += t; st.pearls += pl; st.unlocks.sold += t;
    tutorialNoteExchange(st.tutorial);
    return t;
  };
  const paint = (): void => {
    list.innerHTML = '';
    const ids = inView();
    if (!ids.length) { const e = document.createElement('p'); e.className = 'dim shop-note'; e.textContent = 'Nothing here to sell.'; list.appendChild(e); return; }
    const total = ids.reduce((s, id) => s + unitPrice(id) * (st.inventory[id] ?? 0), 0);
    const all = row(list, `<div><strong>Sell everything in view</strong><div class="dim">${ids.length} kind${ids.length > 1 ? 's' : ''} · ${fmtT(total)} Teeth</div></div>`);
    rowBtn(all, `Sell All (+${fmtT(total)})`, () => {
      let t = 0, n = 0;
      for (const id of ids) { const q = st.inventory[id] ?? 0; n += q; t += sell(id, q); }
      done(t, `${n} item${n === 1 ? '' : 's'}`);
    }, true);
    for (const id of ids) {
      const q = st.inventory[id] ?? 0, p = unitPrice(id);
      const c = row(list, `<div><span class="swatch" style="background:${ITEMS[id].color}"></span><strong>${nm(id)}</strong> ×${q}<div class="dim">${fmtT(p)}T each${ITEMS[id].valuePearls ? ` + ${ITEMS[id].valuePearls} Pearl` : ''} · stack ${fmtT(p * q)}T</div></div>`);
      rowBtn(c, `Sell 1 (+${fmtT(p)})`, () => done(sell(id, 1), `1 ${nm(id)}`));
      if (q > 1) rowBtn(c, `Sell stack (+${fmtT(p * q)})`, () => done(sell(id, q), `${q} ${nm(id)}`), true);
    }
  };
  const done = (t: number, what: string): void => {
    lastSale = `Sold ${what}: +${fmtT(t)} Teeth`;
    soundEngine.playSfx('coin'); ui.toast(lastSale);
    saveState(st); bump(root, st); paintReadout(); paint();
  };
  searchBox(root, sellQuery, (v) => { sellQuery = v; paint(); });
  root.appendChild(list);
  paint();
}

// ---------------------------------------------------------------- Storage chest / home inventory
export const storageUsed = (st: SaveState): number => Object.values(st.storage).reduce((s, n) => s + n, 0);

const STORE_TABS: Array<{ id: StoreGroup; label: string; icon: string }> = [
  { id: 'all', label: 'All', icon: '<path d="M4 9.5 6.5 5h11L20 9.5v9.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19Z"/><path d="M4 9.5h16M9.5 13h5"/>' },
  { id: 'furniture', label: 'Furniture', icon: '<path d="M7 11V6.5A1.5 1.5 0 0 1 8.5 5h7A1.5 1.5 0 0 1 17 6.5V11"/><path d="M5 11.5a1.5 1.5 0 0 1 1.5 1.5v4h11v-4A1.5 1.5 0 0 1 19 11.5"/><path d="M6.5 17v2M17.5 17v2M7 14h10"/>' },
  { id: 'tools', label: 'Tools', icon: '<path d="M5.5 18.5 14.5 9.5"/><path d="M13.5 6.5a3.6 3.6 0 0 0 4.2 4.2l-1.9 1.9-4.2-4.2Z"/><path d="M5.5 18.5a1.8 1.8 0 1 0 2.5 2.5"/>' },
  { id: 'catch', label: 'Critters/Fish', icon: '<path d="M3 12c3.5-5 10-5 14 0-4 5-10.5 5-14 0Z"/><path d="M17 12l4-4v8l-4-4Z"/><circle cx="8" cy="11" r="1.1" fill="currentColor" stroke="none"/>' },
  { id: 'relics', label: 'Relics', icon: '<path d="M12 3.5 20 12l-8 8.5L4 12Z"/><path d="M7.5 12s1.8-3 4.5-3 4.5 3 4.5 3-1.8 3-4.5 3-4.5-3-4.5-3Z"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>' },
  { id: 'wardrobe', label: 'Wardrobe', icon: '<path d="M12 4.5a2.2 2.2 0 0 1 2.2 2.2c0 1.5-2.2 2.2-2.2 2.2s-2.2-.7-2.2-2.2A2.2 2.2 0 0 1 12 4.5Z"/><path d="M4.5 12.2 12 8.9l7.5 3.3-2.2 2.1v6.2H6.7v-6.2Z"/>' },
  { id: 'finishes', label: 'Walls/Floors', icon: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>' },
  { id: 'materials', label: 'Materials', icon: '<path d="M4.5 19.5C4.5 10.5 9.5 5 20 4c1 10-4.5 15.5-14 15.5"/><path d="M4.5 19.5 14 10"/>' },
];

function brassSearchBox(root: HTMLElement, value: string, placeholder: string, onInput: (v: string) => void): void {
  const wrap = document.createElement('label'); wrap.className = 'brass-search';
  wrap.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15.2 15.2 20 20"/></svg>';
  const s = document.createElement('input'); s.type = 'search'; s.className = 'craft-search storage-search'; s.placeholder = placeholder; s.value = value;
  s.setAttribute('aria-label', placeholder);
  s.addEventListener('input', () => onInput(s.value.trim().toLowerCase()));
  wrap.appendChild(s); root.appendChild(wrap);
}

export function renderStorage(root: HTMLElement, st: SaveState, ui: Ui): void {
  const wrap = document.createElement('div'); wrap.className = 'storage-wrap'; root.appendChild(wrap);
  const note = document.createElement('p'); note.className = 'dim shop-note storage-note';
  note.textContent = 'The steamer trunk and apothecary drawers keep everything you stash. Tools and worn clothes stay with you.';
  wrap.appendChild(note);
  const used = storageUsed(st);
  const meter = document.createElement('div'); meter.className = 'storage-meter';
  meter.innerHTML = `<div class="storage-bar"><i style="width:${Math.min(100, (used / STORAGE_CAP) * 100).toFixed(1)}%"></i></div><span>${fmtT(used)} / ${fmtT(STORAGE_CAP)} stored</span>`;
  wrap.appendChild(meter);

  const sideRow = document.createElement('div'); sideRow.className = 'storage-side'; sideRow.setAttribute('role', 'tablist'); sideRow.setAttribute('aria-label', 'Move direction');
  for (const [v, label] of [['bag', 'Satchel → Trunk'], ['storage', 'Trunk → Satchel']] as const) {
    const b = document.createElement('button'); b.className = `storage-side-btn${storeSide === v ? ' on' : ''}`; b.type = 'button';
    b.innerHTML = `<span class="side-ico" aria-hidden="true">${v === 'bag' ? '↓' : '↑'}</span><span>${label}</span>`;
    b.addEventListener('click', () => { storeSide = v; ui.rerender(); });
    sideRow.appendChild(b);
  }
  wrap.appendChild(sideRow);

  const catRow = document.createElement('div'); catRow.className = 'storage-cats'; catRow.setAttribute('role', 'tablist'); catRow.setAttribute('aria-label', 'Storage categories');
  for (const tab of STORE_TABS) {
    const b = document.createElement('button'); b.type = 'button'; b.className = `storage-cat${storeGroupSel === tab.id ? ' on' : ''}`;
    b.dataset.group = tab.id; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', storeGroupSel === tab.id ? 'true' : 'false');
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${tab.icon}</svg><span>${tab.label}</span>`;
    b.addEventListener('click', () => { storeGroupSel = tab.id; ui.rerender(); });
    catRow.appendChild(b);
  }
  wrap.appendChild(catRow);

  const controls = document.createElement('div'); controls.className = 'storage-controls';
  brassSearchBox(controls, storeQuery, 'Search the trunk...', (v) => { storeQuery = v; paint(); });
  chips<Sort>(controls, 'Sort', [['name', 'Name'], ['value', 'Value'], ['count', 'Count']], storeSort, (v) => { storeSort = v; ui.rerender(); });
  wrap.appendChild(controls);

  const grid = document.createElement('div'); grid.className = 'storage-grid';
  const src = (): Record<string, number> => (storeSide === 'bag' ? st.inventory : st.storage);
  const inView = (): string[] => sortIds(Object.keys(src()).filter((id) => (src()[id] ?? 0) > 0 && ITEMS[id] && (storeSide === 'storage' || tradable(st, id))
    && (storeGroupSel === 'all' || storeGroup(id) === storeGroupSel) && (!storeQuery || nm(id).toLowerCase().includes(storeQuery))), storeSort, (id) => src()[id] ?? 0);
  const move = (id: string, qty: number): number => {
    const have = src()[id] ?? 0;
    let q = Math.min(qty, have);
    if (storeSide === 'bag') q = Math.min(q, STORAGE_CAP - storageUsed(st));
    if (q <= 0) return 0;
    if (storeSide === 'bag') { if (!removeItem(st, id, q)) return 0; st.storage[id] = (st.storage[id] ?? 0) + q; }
    else { st.storage[id] = have - q; if (st.storage[id] <= 0) delete st.storage[id]; addItem(st, id, q); }
    return q;
  };
  const refresh = (): void => { saveState(st); soundEngine.playSfx('place'); ui.rerender(); };
  const dest = storeSide === 'bag' ? 'Trunk' : 'Satchel';
  const emptyText = (): string => {
    if (storeGroupSel === 'finishes') return 'Walls and floors are fitted through the Delapore\'s drapery; they are not kept in the trunk.';
    if (storeSide === 'bag' && storeGroupSel === 'tools') return 'Tools stay in your satchel.';
    if (storeSide === 'bag' && storeGroupSel === 'wardrobe') return 'Worn clothes stay on you.';
    return storeSide === 'bag' ? 'Nothing in your satchel matches.' : 'The apothecary drawers hold nothing that matches.';
  };
  const paint = (): void => {
    grid.innerHTML = '';
    const ids = inView();
    if (!ids.length) { const e = document.createElement('p'); e.className = 'dim shop-note storage-empty'; e.textContent = emptyText(); grid.appendChild(e); return; }
    const count = ids.reduce((s, id) => s + (src()[id] ?? 0), 0);
    const all = document.createElement('div'); all.className = 'storage-card storage-move-all';
    all.innerHTML = `<span class="storage-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5 6.5 5h11L20 9.5v9.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19Z"/><path d="M4 9.5h16M12 9.5V20M9.5 13h5"/></svg></span><div class="storage-move-copy"><strong>Move everything in view</strong><span>${ids.length} kind${ids.length > 1 ? 's' : ''} · ${fmtT(count)} items → ${dest}</span></div><div class="storage-actions"></div>`;
    const allBtn = document.createElement('button'); allBtn.className = 'eldritch-btn primary'; allBtn.textContent = `Move all → ${dest}`;
    allBtn.addEventListener('click', () => {
      let moved = 0; for (const id of ids) moved += move(id, src()[id] ?? 0);
      if (!moved && storeSide === 'bag') ui.toast('The trunk is full.');
      refresh();
    });
    (all.querySelector('.storage-actions') as HTMLElement).appendChild(allBtn);
    grid.appendChild(all);
    for (const id of ids) {
      const q = src()[id] ?? 0;
      const c = document.createElement('div'); c.className = 'storage-card'; c.dataset.id = id;
      c.innerHTML = `<span class="storage-icon">${itemIconSvg(id, ITEMS[id], 42)}</span><span class="storage-qty">×${fmtT(q)}</span><div class="storage-name">${nm(id)}</div><div class="storage-val">${fmtT(unitPrice(id))}T each</div><div class="storage-actions"></div>`;
      const acts = c.querySelector('.storage-actions') as HTMLElement;
      const mk = (label: string, fn: () => void, primary = false): void => {
        const b = document.createElement('button'); b.className = `eldritch-btn${primary ? ' primary' : ''}`; b.type = 'button'; b.textContent = label;
        b.setAttribute('aria-label', `${label} ${nm(id)} → ${dest}`); b.addEventListener('click', fn); acts.appendChild(b);
      };
      mk('1', () => { if (!move(id, 1) && storeSide === 'bag') ui.toast('The trunk is full.'); refresh(); });
      if (q > 10) mk('10', () => { move(id, 10); refresh(); });
      if (q > 1) mk('All', () => { if (!move(id, q) && storeSide === 'bag') ui.toast('The trunk is full.'); refresh(); }, true);
      grid.appendChild(c);
    }
  };
  wrap.appendChild(grid);
  paint();
}
