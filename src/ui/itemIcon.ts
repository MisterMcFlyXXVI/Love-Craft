import type { ItemDef } from '../types';

/** Pass 18: icon-first UI. One crisp inline-SVG glyph per item family, tinted by the item's own colour. */
export type ItemGlyph = 'fish' | 'bug' | 'forage' | 'material' | 'relic' | 'tool' | 'furniture' | 'wardrobe' | 'finish' | 'other';

export function itemGlyph(id: string, it: ItemDef): ItemGlyph {
  if (it.category === 'fish') return 'fish';
  if (it.category === 'bug') return 'bug';
  if (it.category === 'tool' || it.rodTier !== undefined || it.toolKind) return 'tool';
  if (it.wear) return 'wardrobe';
  if (it.furn || (it.placeable && !it.prop?.tree)) return 'furniture';
  if (it.category === 'relic' || id.startsWith('piece_')) return 'relic';
  if (it.category === 'forage' || it.prop?.tree || id.startsWith('fruit_')) return 'forage';
  if (it.category === 'material') return 'material';
  if (/^(wall|floor)_/.test(id)) return 'finish';
  return it.trophyOf ? 'relic' : 'other';
}

const PATHS: Record<ItemGlyph, string> = {
  fish: '<path d="M3 12c3.5-5 10-5 14 0-4 5-10.5 5-14 0Z"/><path d="M17 12l4-4v8l-4-4Z"/><circle cx="8" cy="11" r="1.1" fill="currentColor" stroke="none"/><path d="M11 8.5c1 2.3 1 4.7 0 7"/>',
  bug: '<ellipse cx="12" cy="13.5" rx="4.2" ry="5.8"/><path d="M12 7.7V4M10 5l2 2 2-2M7.8 10.5 4.5 8.5M7.4 13.5H3.5M7.8 16.5l-3.3 2M16.2 10.5l3.3-2M16.6 13.5h3.9M16.2 16.5l3.3 2"/><path d="M12 8.5v9.5"/>',
  forage: '<path d="M4.5 19.5C4.5 10.5 9.5 5 20 4c1 10-4.5 15.5-14 15.5"/><path d="M4.5 19.5 14 10M9 15c.2-3 1.7-5.2 4.5-6.2"/>',
  material: '<path d="M5 8h11a4 4 0 0 1 0 8H5Z"/><ellipse cx="16" cy="12" rx="4" ry="4"/><path d="M15 10.5c1.7 0 2.6 3 0 3M8 10h4M8 14h3"/>',
  relic: '<path d="M12 3.5 20 12l-8 8.5L4 12Z"/><path d="M7.5 12s1.8-3 4.5-3 4.5 3 4.5 3-1.8 3-4.5 3-4.5-3-4.5-3Z"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  tool: '<path d="M5.5 18.5 14.5 9.5"/><path d="M13.5 6.5a3.6 3.6 0 0 0 4.2 4.2l-1.9 1.9-4.2-4.2Z"/><path d="M5.5 18.5a1.8 1.8 0 1 0 2.5 2.5"/><path d="M16.5 5.2 19 7.7"/>',
  furniture: '<path d="M7 11V6.5A1.5 1.5 0 0 1 8.5 5h7A1.5 1.5 0 0 1 17 6.5V11"/><path d="M5 11.5a1.5 1.5 0 0 1 1.5 1.5v4h11v-4A1.5 1.5 0 0 1 19 11.5"/><path d="M6.5 17v2M17.5 17v2M7 14h10"/>',
  wardrobe: '<path d="M12 4.5a2.2 2.2 0 0 1 2.2 2.2c0 1.5-2.2 2.2-2.2 2.2s-2.2-.7-2.2-2.2A2.2 2.2 0 0 1 12 4.5Z"/><path d="M4.5 12.2 12 8.9l7.5 3.3-2.2 2.1v6.2H6.7v-6.2Z"/><path d="M12 9v11"/>',
  finish: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/><path d="M5.5 7.5h4M14.5 7.5h4M5.5 16.5h4M14.5 16.5h4"/>',
  other: '<path d="M8 8.5h8M9.5 8.5V6.2c0-.7.6-1.2 1.2-1.2h2.6c.6 0 1.2.5 1.2 1.2v2.3"/><path d="M7.5 8.5h9l1 10.2c.1.7-.5 1.3-1.2 1.3H7.7c-.7 0-1.3-.6-1.2-1.3Z"/><path d="M10 12.5c1.2 1.2 2.8 1.2 4 0"/>',
};

/** Returns a self-contained icon disc (span + svg) using the item's colour as a wax-tint disc. */
export function itemIconSvg(id: string, it: ItemDef, size = 40): string {
  const g = itemGlyph(id, it);
  return `<span class="item-glyph" style="--item-color:${it.color};--glyph-size:${size}px" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">${PATHS[g]}</svg></span>`;
}
