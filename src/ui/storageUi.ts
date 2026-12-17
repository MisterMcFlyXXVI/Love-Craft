import { fmtT, STORAGE_CAP } from '../data/economy';
import { ITEMS } from '../data/catalog';
import { soundEngine } from '../audio/soundEngine';
import { addItem, removeItem, saveState } from '../state/gameState';
import type { SaveState } from '../types';
import type { Ui } from './rosterUi';

/**
 * Pass 11: the ACNH-style Sell Counter (Wilbur & Whate) and the Sanctum Storage chest. Both are filterable item lists
 * that repaint in place, so typing in the search box never loses focus.
 */
type SellGroup = 'all' | 'forage' | 'fish' | 'critters' | 'fruit' | 'other';
type StoreGroup = 'all' | 'furniture' | 'clothing' | 'materials' | 'catch' | 'other';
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
  if (it.wear) return 'clothing';
  if (it.furn || (it.placeable && !it.trophyOf && !it.prop?.tree)) return 'furniture';
  if (it.category === 'material' || it.category === 'forage' && !id.startsWith('fruit_')) return 'materials';
  if (it.category === 'fish' || it.category === 'bug') return 'catch';
  return 'other';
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

// ---------------------------------------------------------------- Storage chest
export const storageUsed = (st: SaveState): number => Object.values(st.storage).reduce((s, n) => s + n, 0);

export function renderStorage(root: HTMLElement, st: SaveState, ui: Ui): void {
  const used = storageUsed(st);
  const meter = document.createElement('div'); meter.className = 'storage-meter';
  meter.innerHTML = `<div class="storage-bar"><i style="width:${Math.min(100, (used / STORAGE_CAP) * 100).toFixed(1)}%"></i></div><span>${fmtT(used)} / ${fmtT(STORAGE_CAP)} stored</span>`;
  root.appendChild(meter);
  chips<'bag' | 'storage'>(root, '', [['bag', 'Bag → Storage'], ['storage', 'Storage → Bag']], storeSide, (v) => { storeSide = v; ui.rerender(); });
  chips<StoreGroup>(root, '', [['all', 'All'], ['furniture', 'Furniture'], ['clothing', 'Clothing'], ['materials', 'Materials'], ['catch', 'Fish & Critters'], ['other', 'Gifts & Other']], storeGroupSel, (v) => { storeGroupSel = v; ui.rerender(); });
  chips<Sort>(root, 'Sort:', [['name', 'Name'], ['value', 'Value'], ['count', 'Count']], storeSort, (v) => { storeSort = v; ui.rerender(); });
  const list = document.createElement('div'); list.className = 'storage-list';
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
  const dest = storeSide === 'bag' ? 'Storage' : 'Bag';
  const paint = (): void => {
    list.innerHTML = '';
    const ids = inView();
    if (!ids.length) { const e = document.createElement('p'); e.className = 'dim shop-note'; e.textContent = storeSide === 'bag' ? 'Nothing in your bag matches.' : 'The chest holds nothing that matches.'; list.appendChild(e); return; }
    const count = ids.reduce((s, id) => s + (src()[id] ?? 0), 0);
    const all = row(list, `<div><strong>Move everything in view</strong><div class="dim">${ids.length} kind${ids.length > 1 ? 's' : ''} · ${fmtT(count)} items → ${dest}</div></div>`);
    rowBtn(all, `Move all → ${dest}`, () => {
      let moved = 0; for (const id of ids) moved += move(id, src()[id] ?? 0);
      if (!moved && storeSide === 'bag') ui.toast('The chest is full.');
      refresh();
    }, true);
    for (const id of ids) {
      const q = src()[id] ?? 0;
      const c = row(list, `<div><span class="swatch" style="background:${ITEMS[id].color}"></span><strong>${nm(id)}</strong> ×${fmtT(q)}<div class="dim">${fmtT(unitPrice(id))}T each</div></div>`);
      rowBtn(c, '1', () => { if (!move(id, 1) && storeSide === 'bag') ui.toast('The chest is full.'); refresh(); });
      if (q > 10) rowBtn(c, '10', () => { move(id, 10); refresh(); });
      if (q > 1) rowBtn(c, 'All', () => { if (!move(id, q) && storeSide === 'bag') ui.toast('The chest is full.'); refresh(); }, true);
    }
  };
  searchBox(root, storeQuery, (v) => { storeQuery = v; paint(); });
  root.appendChild(list);
  paint();
}
