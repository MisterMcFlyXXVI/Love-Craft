/** Pass 13: ACNH-style popup radial tool wheel. A small round chip shows the active tool; Q / Tab / tapping it pops the wheel. */
export interface WheelItem { id: string; label: string; tier?: string; key?: string; passive?: boolean; note?: string }
export interface WheelApi { items(): WheelItem[]; active(): string; select(id: string): void; onOpen?(): void }

const ICON: Record<string, string> = {
  hand: 'M8 13V6a1.5 1.5 0 013 0v5M11 11V4.5a1.5 1.5 0 013 0V11M14 11V6a1.5 1.5 0 013 0v7c0 4-2 7-6 7s-5-3-6-5l-1-2a1.5 1.5 0 012-1.5L8 14',
  net: 'M4 9a6 6 0 1012 0A6 6 0 004 9zM10 3v12M4 9h12M5.5 5.5l9 7M14.5 5.5l-9 7M14 14l7 7',
  rod: 'M3 21L17 5M17 5q5 1 4 7M21 12v3M20 15a1 1 0 102 0 1 1 0 10-2 0',
  lantern: 'M9 4h6M12 4V2M8 7h8v10H8zM7 17h10M7 7l1.5-3M17 7l-1.5-3M10.5 10h3v4h-3z',
  shovel: 'M12 2v9M9 2h6M8 11h8l-1 7-3 4-3-4z',
  axe: 'M6 21L16 5M12 4c5-2 9 1 8 5-4 1-7-1-8-5zM15 7l3 2',
  pole: 'M3 21L21 3M16 8l5 1-3 3',
  ladder: 'M7 3v18M17 3v18M7 7h10M7 12h10M7 17h10',
};
export const toolIcon = (id: string, size = 24): string =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[id] ?? ICON.hand}"/></svg>`;

const R_OUT = 96, R_IN = 36, GAP = 1.6;
const pt = (r: number, deg: number): string => `${(Math.cos((deg * Math.PI) / 180) * r).toFixed(2)} ${(Math.sin((deg * Math.PI) / 180) * r).toFixed(2)}`;
function wedgePath(a0: number, a1: number): string {
  const lg = a1 - a0 > 180 ? 1 : 0;
  return `M${pt(R_OUT, a0)}A${R_OUT} ${R_OUT} 0 ${lg} 1 ${pt(R_OUT, a1)}L${pt(R_IN, a1)}A${R_IN} ${R_IN} 0 ${lg} 0 ${pt(R_IN, a0)}Z`;
}

export function createToolWheel(host: HTMLElement, chipHost: HTMLElement, api: WheelApi): { toggle(): void; close(): void; isOpen(): boolean; refresh(): void } {
  const chip = document.createElement('button');
  chip.id = 'tool-chip'; chip.className = 'tool-chip'; chip.type = 'button'; chip.setAttribute('aria-label', 'Tools (Q)');
  chipHost.prepend(chip);
  const layer = document.createElement('div'); layer.className = 'tool-wheel-layer'; layer.id = 'tool-wheel-layer';
  host.appendChild(layer);
  let open = false, hi = 0, items: WheelItem[] = [];

  const label = (it: WheelItem): string => `${it.label}${it.tier ? ` ${it.tier}` : ''}`;
  function refresh(): void {
    const act = api.items().find((i) => i.id === api.active());
    chip.innerHTML = `${toolIcon(act?.id ?? 'hand', 22)}<span class="chip-name">${act ? label(act) : 'Hand'}</span><kbd>Q</kbd>`;
  }
  function render(): void {
    items = api.items();
    const n = items.length, step = 360 / n;
    const act = api.active();
    if (!items[hi]) hi = Math.max(0, items.findIndex((i) => i.id === act));
    let wedges = '';
    items.forEach((it, i) => {
      const mid = -90 + i * step, a0 = mid - step / 2 + GAP / 2, a1 = mid + step / 2 - GAP / 2;
      const [cx, cy] = pt((R_OUT + R_IN) / 2 + 2, mid).split(' ').map(Number);
      const cls = `wedge${it.id === act ? ' active' : ''}${i === hi ? ' hi' : ''}${it.passive ? ' passive' : ''}`;
      wedges += `<g class="${cls}" data-i="${i}"><path d="${wedgePath(a0, a1)}"/><g class="ico" transform="translate(${cx - 12 * 1.35},${cy - 12 * 1.35 - 3}) scale(1.35)" stroke="currentColor" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[it.id] ?? ICON.hand}"/></g><text x="${cx}" y="${cy + 17}" text-anchor="middle">${it.key ?? (it.passive ? 'carried' : '')}</text></g>`;
    });
    // Carved-bone / brass astrolabe rim: outer graduation ring, cardinal studs and a bone hub ring.
    let ticks = '';
    for (let i = 0; i < 24; i++) {
      const a = -90 + i * 15, major = i % 6 === 0, r0 = major ? 97 : 100, r1 = major ? 104 : 103;
      const [x0, y0] = pt(r0, a).split(' ').map(Number), [x1, y1] = pt(r1, a).split(' ').map(Number);
      ticks += `<line class="astro-tick${major ? ' major' : ''}" x1="${x0.toFixed(2)}" y1="${y0.toFixed(2)}" x2="${x1.toFixed(2)}" y2="${y1.toFixed(2)}"/>`;
    }
    let studs = '';
    for (let i = 0; i < 4; i++) {
      const a = -90 + i * 90, [x, y] = pt(106, a).split(' ').map(Number);
      studs += `<circle class="astro-stud" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${i === 0 ? 3.2 : 2.2}"/>`;
    }
    const astro = `<g class="astro" aria-hidden="true">${ticks}${studs}<circle class="astro-ring outer" r="95.5"/><circle class="astro-ring hair" r="106"/><circle class="astro-ring inner" r="34.5"/><path class="astro-vane" d="M0 -96 L4 -104 L0 -101 L-4 -104 Z"/><path class="astro-vane side" d="M96 0 L104 4 L101 0 L104 -4 Z"/><path class="astro-vane side" d="M-96 0 L-104 -4 L-101 0 L-104 4 Z"/></g>`;
    const cur = items[hi];
    layer.innerHTML = `<div class="tool-wheel${open ? ' open' : ''}"><svg viewBox="-110 -110 220 220">${astro}${wedges}<circle class="hub" r="${R_IN - 3}"/><circle class="hub-ring" r="${R_IN - 8}"/><circle class="hub-pin" cx="0" cy="-24" r="1.6"/><circle class="hub-pin" cx="0" cy="24" r="1.6"/></svg><div class="hub-read"><b>${cur ? cur.label : ''}</b><i>${cur?.tier ? `Tier ${cur.tier}` : cur?.passive ? 'Carried' : ''}</i><small>${cur?.note ?? (cur?.id === act ? 'In hand' : 'Tap to equip')}</small></div></div>`;
    layer.querySelectorAll<SVGGElement>('.wedge').forEach((g) => {
      const i = Number(g.dataset.i);
      g.addEventListener('pointerenter', () => { hi = i; paintHi(); });
      g.addEventListener('click', (e) => { e.stopPropagation(); choose(i); });
    });
  }
  function paintHi(): void {
    layer.querySelectorAll<SVGGElement>('.wedge').forEach((g) => g.classList.toggle('hi', Number(g.dataset.i) === hi));
    const cur = items[hi], act = api.active();
    const rd = layer.querySelector('.hub-read');
    if (rd && cur) rd.innerHTML = `<b>${cur.label}</b><i>${cur.tier ? `Tier ${cur.tier}` : cur.passive ? 'Carried' : ''}</i><small>${cur.note ?? (cur.id === act ? 'In hand' : 'Tap to equip')}</small>`;
  }
  function choose(i: number): void {
    const it = items[i]; if (!it) return;
    api.select(it.id); close(); refresh();
  }
  function openWheel(): void {
    if (open) return;
    open = true; hi = Math.max(0, api.items().findIndex((i) => i.id === api.active()));
    api.onOpen?.();
    layer.style.display = 'flex'; render();
    requestAnimationFrame(() => requestAnimationFrame(() => layer.querySelector('.tool-wheel')?.classList.add('open')));
  }
  function close(): void {
    if (!open) return;
    open = false;
    layer.querySelector('.tool-wheel')?.classList.remove('open');
    window.setTimeout(() => { if (!open) layer.style.display = 'none'; }, 180);
  }
  layer.addEventListener('click', () => close());
  chip.addEventListener('click', (e) => { e.stopPropagation(); open ? close() : openWheel(); });
  window.addEventListener('keydown', (e) => {
    if (!open) return;
    const k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'd') hi = (hi + 1) % items.length;
    else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'a') hi = (hi - 1 + items.length) % items.length;
    else if (k === 'Enter' || k === ' ' || k === 'e' || k === 'E') { choose(hi); e.preventDefault(); e.stopPropagation(); return; }
    else return;
    paintHi(); e.preventDefault();
  }, true);
  refresh();
  return { toggle: () => (open ? close() : openWheel()), close, isOpen: () => open, refresh };
}
