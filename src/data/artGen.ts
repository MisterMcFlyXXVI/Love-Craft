import type { Piece } from './rosterItems';

/**
 * Pass 7 art catalogue: sixteen more pieces for Quillon and Mordecai's galleries (paintings, carvings, idols), each built from a
 * motif + three marks. Nine are forgeable. A forgery gets at least one mark wrong, and the wrong mark is drawn in the loupe SVG:
 * an inverted sigil, a sixth finger, an eye that has blinked, a miscounted row of lanterns... Mordecai's catalogue lists the real marks.
 * Ids are plain lowercase letters only (the piece_<id>[_fake] item-id regexes depend on it).
 */
type Tell = { key: string; real: string; fake: string; draw?: 'sigil' | 'hand' | 'blink' | 'count' };
const TELLS: Record<string, Tell> = {
  sigil: { key: 'Sigil in the corner', real: 'Points up', fake: 'Points down (inverted)', draw: 'sigil' },
  hand: { key: 'Hands', real: 'Five fingers', fake: 'Six fingers', draw: 'hand' },
  blink: { key: 'The eyes', real: 'Open and steady', fake: 'One has blinked, twice', draw: 'blink' },
  count: { key: 'Count', real: 'Seven', fake: 'Eight', draw: 'count' },
  craquelure: { key: 'Craquelure', real: 'Fine cracks, with the grain', fake: 'A neat grid; varnish still tacky' },
  frame: { key: 'Frame', real: 'Pegged oak, tide-stained', fake: 'Glued pine, stained with tea' },
  pigment: { key: 'Pigment', real: 'Dull, cracked at the edges', fake: 'Bright; smells of fresh paint' },
  weight: { key: 'Weight', real: 'Heavy and cold', fake: 'Light and faintly warm (resin)' },
  patina: { key: 'Patina', real: 'Deep, in the seams', fake: 'Painted on, rubs off' },
  grain: { key: 'Grain', real: 'Runs along the tusk', fake: 'Runs across (plastic)' },
  seam: { key: 'Tool marks', real: 'Chisel scars under the base', fake: 'A smooth mould seam round the middle' },
};
// id, name, kind, price, colour, motif, fakeable, blurb, sig real, sig fake, tell A, tell B
type Row = [string, string, Piece['kind'], number, string, NonNullable<Piece['motif']>, boolean, string, string, string, string, string];
const ROWS: Row[] = [
  ['lighthouse', 'The Keeper\'s Last Light', 'painting', 112, '#c8b05a', 'tower', true, 'A lighthouse at dusk. The beam is pointed, very slightly, at you.', 'A. Prewitt', 'A. Prewitt.', 'sigil', 'craquelure'],
  ['harbourmaster', 'The Harbourmaster\'s Wife', 'painting', 118, '#7a5a60', 'portrait', true, 'Oil on slate. She holds a letter in both hands. The letter is in your handwriting.', 'E. Dray', 'E. Dray,', 'hand', 'frame'],
  ['wreck', 'Wreck at Low Water', 'painting', 100, '#4a6a62', 'wreck', true, 'A brig on the rocks in grey light. The crew is on the shore. They are looking at the painter.', 'J. Sorrel', 'J. Sorrell', 'count', 'pigment'],
  ['orchard', 'Orchard in Salt Wind', 'painting', 88, '#8a9a5a', 'orchard', false, 'A row of bent apple trees leaning at a sea that is not in the frame.', 'N. Cray', 'N. Cray', 'frame', 'craquelure'],
  ['catch', 'The Catch: Still Life with Eels', 'painting', 92, '#6a7a6a', 'still', false, 'Eels, a lemon, and a bell. The lemon is the only thing in the picture that is not afraid.', 'O. Vane', 'O. Vane', 'pigment', 'frame'],
  ['nocturne', 'Nocturne in Brine', 'painting', 130, '#2a3a5a', 'night', false, 'Black on blue on blacker blue. The longer you look, the more of it you can see.', 'V. Hale', 'V. Hale', 'craquelure', 'pigment'],
  ['fog', 'Fog Study No. 9', 'painting', 74, '#aab4b8', 'fog', false, 'Eight were burned. This is the ninth. It is the only one in which the fog has a shape.', 'M. Orrin', 'M. Orrin', 'pigment', 'frame'],
  ['gull', 'Scrimshaw Gull', 'carving', 86, '#e0d4b0', 'bird', true, 'A gull etched on a tooth. It hovers a hair above the ivory when you are not looking.', 'Anon.', 'Anon..', 'blink', 'grain'],
  ['ship', 'The Bottled Brigantine', 'carving', 98, '#9ab0a8', 'ship', true, 'A ship in a bottle, with no way in. The rigging has been, if anything, reknotted.', 'C. Penhallow', 'C. Penhalow', 'count', 'patina'],
  ['kraken', 'Walrus-Ivory Kraken', 'carving', 126, '#d8d0b0', 'kraken', true, 'Every arm ends in a hand. Every hand is the same hand.', 'S. Rook', 'S. Rooke', 'hand', 'grain'],
  ['mask', 'Tide-Priest Mask', 'carving', 124, '#6a5a44', 'mask', true, 'Driftwood, lashed with cord. The wood is wet, always, in a dry room.', 'K. Ashe', 'K. Ash', 'blink', 'weight'],
  ['comb', 'The Siren\'s Comb', 'carving', 80, '#bfa86a', 'comb', false, 'Bone teeth, black with salt. A single long hair is still caught in it.', 'Anon.', 'Anon.', 'patina', 'weight'],
  ['sleeper', 'Idol of the Sleeper', 'idol', 150, '#3a4a58', 'idol', true, 'Smooth basalt, a squat figure curled around itself. Sleeping. For now.', 'Unsigned', 'Unsigned.', 'sigil', 'seam'],
  ['twins', 'The Weeping Twins', 'idol', 116, '#8a8a7a', 'twins', true, 'Two small figures joined at the shoulder. One cries; the other holds still, to be fair.', 'T. & T. Brae', 'T. & T. Bray', 'blink', 'weight'],
  ['lamp', 'Votive Lamp-Bearer', 'idol', 96, '#b09a4a', 'bearer', false, 'A tin figure with a lamp that has never needed oil.', 'Anon.', 'Anon.', 'patina', 'weight'],
  ['crown', 'Crown of Barnacles', 'idol', 138, '#7a8a8a', 'crown', false, 'Twelve barnacles, mortared in a ring. It fits no one. It has been tried on by everyone.', 'Unsigned', 'Unsigned', 'seam', 'weight'],
];

export const EXTRA_PIECES: Piece[] = ROWS.map(([id, name, kind, price, color, motif, fakeable, blurb, sr, sf, ta, tb]) => ({
  id, name, kind, price, color, blurb, motif, fakeable, tells: [ta, tb] as [string, string],
  marks: [{ key: 'Signature', real: sr, fake: sf }, ...[ta, tb].map((t) => ({ key: TELLS[t].key, real: TELLS[t].real, fake: TELLS[t].fake }))],
}));

const dr = (t: string): Tell['draw'] => TELLS[t]?.draw;

/** Loupe SVG for any motif-based piece. `differs[i]` says whether mark i shows its forged variant. */
export function genericPieceSvg(p: Piece, differs: boolean[], size: number): string {
  const col = p.color;
  const [ta, tb] = p.tells ?? ['', ''];
  const wrong = (i: number): boolean => !!differs[i];
  let art = '';
  const ground = p.kind === 'painting' ? `<rect x="2" y="2" width="124" height="116" fill="${differs[2] && tb === 'frame' ? '#a07a4a' : '#6b4528'}"/><rect x="12" y="12" width="104" height="96" fill="${col}"/><rect x="12" y="76" width="104" height="32" fill="#00000022"/>` : `<rect x="2" y="104" width="124" height="10" fill="#5a4a3a"/>`;
  switch (p.motif) {
    case 'tower': art = `<rect x="56" y="34" width="16" height="58" fill="#e8e0cc"/><rect x="52" y="26" width="24" height="10" fill="#222"/><rect x="58" y="16" width="12" height="10" fill="#ffd877"/><path d="M70 21L112 14V28Z" fill="#ffd87799"/>`; break;
    case 'portrait': art = `<ellipse cx="64" cy="48" rx="16" ry="20" fill="#e8d4b8"/><rect x="42" y="68" width="44" height="40" fill="#2a2a38"/><rect x="48" y="80" width="32" height="18" fill="#efe4c4"/>`; break;
    case 'wreck': art = `<path d="M30 80L98 80L88 62H44Z" fill="#3a2a22"/><rect x="62" y="30" width="3" height="34" fill="#3a2a22"/><path d="M65 32L86 54H65Z" fill="#d8cfb8"/>`; break;
    case 'orchard': art = [0, 1, 2].map((i) => `<rect x="${28 + i * 30}" y="52" width="5" height="40" fill="#3a2a22" transform="rotate(14 ${30 + i * 30} 92)"/><circle cx="${40 + i * 30}" cy="48" r="13" fill="#5a7a3a"/>`).join(''); break;
    case 'still': art = `<ellipse cx="50" cy="84" rx="24" ry="5" fill="#2a4a4a"/><ellipse cx="82" cy="84" rx="16" ry="12" fill="#e8d44a"/><rect x="56" y="48" width="12" height="26" fill="#b8a050"/>`; break;
    case 'night': art = Array.from({ length: 6 }, (_, i) => `<circle cx="${24 + i * 16}" cy="${24 + (i % 3) * 8}" r="1.5" fill="#d8e0ff"/>`).join('') + `<path d="M12 80q26-20 52 0t52 0V108H12Z" fill="#101830"/>`; break;
    case 'fog': art = `<ellipse cx="46" cy="60" rx="30" ry="12" fill="#ffffff55"/><ellipse cx="78" cy="78" rx="34" ry="10" fill="#ffffff44"/><path d="M60 40q8 14 -2 28" stroke="#00000044" fill="none"/>`; break;
    case 'bird': art = `<path d="M30 72Q64 20 98 72Q64 56 30 72Z" fill="${col}" stroke="#2a2018"/><circle cx="64" cy="52" r="3" fill="#2a2018"/>`; break;
    case 'ship': art = `<rect x="22" y="48" width="84" height="40" rx="10" fill="#9ad0c866" stroke="#cfe"/><path d="M36 72H92L86 62H42Z" fill="#4a3022"/><rect x="62" y="40" width="2" height="24" fill="#4a3022"/><path d="M64 42L82 58H64Z" fill="#efe4c4"/>`; break;
    case 'kraken': art = `<ellipse cx="64" cy="52" rx="22" ry="20" fill="${col}"/>` + Array.from({ length: 8 }, (_, i) => `<path d="M${40 + i * 6} 66q${i % 2 ? 10 : -10} 22 ${i % 2 ? -4 : 4} 36" stroke="${col}" stroke-width="5" fill="none"/>`).join(''); break;
    case 'mask': art = `<path d="M38 24H90V84Q64 104 38 84Z" fill="${col}"/><rect x="48" y="44" width="10" height="5" fill="#111"/><rect x="70" y="44" width="10" height="5" fill="#111"/><path d="M52 72Q64 80 76 72" stroke="#111" fill="none" stroke-width="2"/>`; break;
    case 'comb': art = `<rect x="22" y="36" width="84" height="12" fill="${col}"/>` + Array.from({ length: 11 }, (_, i) => `<rect x="${24 + i * 7.4}" y="48" width="3.4" height="34" fill="${col}"/>`).join('') + `<path d="M50 48q-8 40 6 54" stroke="#222" fill="none"/>`; break;
    case 'idol': art = `<ellipse cx="64" cy="76" rx="30" ry="28" fill="${col}"/><circle cx="64" cy="42" r="14" fill="${col}"/>`; break;
    case 'twins': art = `<ellipse cx="46" cy="70" rx="16" ry="30" fill="${col}"/><ellipse cx="82" cy="70" rx="16" ry="30" fill="${col}"/><circle cx="46" cy="34" r="10" fill="${col}"/><circle cx="82" cy="34" r="10" fill="${col}"/>`; break;
    case 'bearer': art = `<rect x="54" y="40" width="20" height="56" fill="${col}"/><circle cx="64" cy="32" r="10" fill="${col}"/><rect x="78" y="46" width="12" height="14" fill="#ffd877"/>`; break;
    case 'crown': art = Array.from({ length: 12 }, (_, i) => `<circle cx="${64 + Math.cos((i / 12) * Math.PI * 2) * 30}" cy="${64 + Math.sin((i / 12) * Math.PI * 2) * 12}" r="6" fill="${i % 2 ? col : '#c8c4b4'}"/>`).join(''); break;
    default: break;
  }
  // Tells: the three marks are visible in the loupe, not only in the text.
  let tell = '';
  for (const [slot, t] of [[1, ta], [2, tb]] as Array<[number, string]>) {
    const bad = wrong(slot);
    const d = dr(t);
    if (d === 'sigil') tell += `<g transform="translate(104 98)${bad ? ' rotate(180)' : ''}"><path d="M0 -8L7 5H-7Z" fill="none" stroke="#ffd877" stroke-width="1.5"/><circle cx="0" cy="1" r="1.8" fill="#ffd877"/></g>`;
    if (d === 'hand') { const n = bad ? 6 : 5; tell += `<g transform="translate(20 96)"><rect x="0" y="6" width="${n * 4 + 2}" height="8" fill="#e8d4b8"/>${Array.from({ length: n }, (_, i) => `<rect x="${i * 4 + 1}" y="-4" width="2.6" height="12" fill="#e8d4b8"/>`).join('')}</g>`; }
    if (d === 'blink') tell += `<g transform="translate(78 ${p.kind === 'painting' ? 38 : 56})"><ellipse cx="0" cy="0" rx="6" ry="${bad ? 2 : 4}" fill="#fff"/><circle cx="${bad ? 1 : 0}" cy="0" r="1.8" fill="#222"/>${bad ? '<path d="M-6 -2Q0 -7 6 -2" stroke="#222" fill="none"/><circle cx="3" cy="0" r="1.2" fill="#222"/>' : ''}</g>`;
    if (d === 'count') { const n = bad ? 8 : 7; tell += Array.from({ length: n }, (_, i) => `<rect x="${18 + i * 6}" y="22" width="3.4" height="5" fill="#ffd877"/>`).join(''); }
  }
  return `<svg viewBox="0 0 128 120" width="${size}" height="${Math.round(size * 0.94)}" role="img" aria-label="${p.name}">${ground}${art}${tell}</svg>`;
}
