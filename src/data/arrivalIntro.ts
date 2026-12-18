/**
 * Diegetic Arrival Intro (Pass 20): four short opening plaques that play on a new game before free roam.
 * Each plaque states how you arrived, what needs restoring, why trust matters, and the deep door beneath the island.
 * Pure data; the overlay lives in main.ts and is styled in ui/acnhUi.css with Fraunces/Nunito and woodcut plaques.
 */
export interface ArrivalPlaque {
  kicker: string;
  title: string;
  body: string;
  /** Inline woodcut line-art (120x64 viewBox). */
  art: string;
}

const svg = (inner: string): string =>
  `<svg class="intro-art-svg" viewBox="0 0 120 64" role="img" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export const ARRIVAL_PLAQUES: readonly ArrivalPlaque[] = [
  {
    kicker: 'I · The Shore',
    title: 'Washed Ashore',
    body:
      'The skiff broke apart on the shoals, and the tide carried you in. You kept a sunken lantern in one hand and a salt-swollen ledger in the other. Drowned Hollow let you keep both. West of the plaza, the busted lighthouse still watches over your new shore.',
    art: svg(
      '<path d="M4 46c8-5 14 5 22 0s14 5 22 0 14 5 22 0 14 5 22 0 14 5 22 0"/>' +
      '<path d="M14 62c8-4 14 4 22 0s14 4 22 0 14 4 22 0"/>' +
      '<path d="M34 36c8 7 22 7 30 0l-5 9H39Z"/>' +
      '<path d="M52 35V16l14 5-14 5"/>' +
      '<path d="M28 38 46 20"/>' +
      '<circle cx="86" cy="24" r="7"/><path d="M86 12v4M86 32v4M74 24h4M94 24h4M78 16l3 3M91 29l3 3M94 16l-3 3M81 29l-3 3"/>' +
      '<path d="M20 42c4-3 8-3 12 0M96 42c4-3 8-3 12 0"/>'
    ),
  },
  {
    kicker: 'II · The Hollow',
    title: 'A Hollow to Restore',
    body:
      'The shack at the plaza edge barely holds its roof. The Broken Bridge lies in the south river, and the Reliquary, shops and cottages are overgrown ruins. Clear the land, mend what stands, and raise what fell. Every restored plot brings the Hollow back to life.',
    art: svg(
      '<path d="M4 48c10-2 16 0 24-1M92 48c10-2 16 0 24-1"/>' +
      '<path d="M6 54v-8l12-9 12 9v8h-7v-6h-10v6Z"/>' +
      '<path d="M30 44c7 4 15 4 22 0M56 44c6 3 12 3 18 0"/>' +
      '<path d="M34 49l5 4 6-6 5 6 6-6 5 6 6-6 5 5"/>' +
      '<path d="M70 40V22c8-4 16-4 24 0v18"/>' +
      '<path d="M64 22 82 10l18 12"/>' +
      '<path d="M78 30h8v8h-8Z"/>' +
      '<path d="M100 54c8-4 12 2 16-1"/>'
    ),
  },
  {
    kicker: 'III · The People',
    title: 'Trust Takes Root',
    body:
      'Broker Obediah Marsh keeps the island ledger and watches newcomers closely. Gather, craft and trade; donate your finds. Every kindness earns trust, and where trust grows, residents, shops and visitors put down roots.',
    art: svg(
      '<path d="M4 52c18-3 34 1 52-1s36 2 60-1"/>' +
      '<path d="M60 50V26"/><path d="M60 34c-9-1-14-6-15-14 9 0 14 5 15 14Z"/><path d="M60 30c9-1 14-6 15-14-9 0-14 5-15 14Z"/>' +
      '<path d="M60 50c-4 4-9 6-16 7M60 50c4 4 9 6 16 7M60 50v9"/>' +
      '<path d="M22 50V34l10-7 10 7v16h-7v-8h-6v8Z"/>' +
      '<path d="M86 50V38l8-6 8 6v12h-6v-7h-4v7Z"/>' +
      '<circle cx="98" cy="18" r="4"/><path d="M98 13v2M98 21v2M92 18h2M102 18h2"/>'
    ),
  },
  {
    kicker: 'IV · The Deep',
    title: 'The Door Below',
    body:
      'Sailors whisper that the island was built over a sealed Abyssal Grotto. That door waits far beyond the Broken Bridge and the high terraces. For now, a lantern and a shoreline are enough. The Hollow will show you the rest, step by step.',
    art: svg(
      '<path d="M8 56C16 30 34 14 60 12c26 2 44 18 52 44"/>' +
      '<path d="M30 56c4-16 16-26 30-26s26 10 30 26"/>' +
      '<path d="M40 56c6-10 12-16 20-16s14 6 20 16"/>' +
      '<path d="M46 43c5-5 23-5 28 0-5 6-23 6-28 0Z"/><circle cx="60" cy="43" r="3.2" fill="currentColor" stroke="none"/>' +
      '<path d="M24 22v8M32 16v6M88 16v6M96 22v8"/>' +
      '<path d="M18 50c4-3 8-3 12 0M90 50c4-3 8-3 12 0"/>' +
      '<circle cx="58" cy="8" r="2.4" fill="currentColor" stroke="none"/>'
    ),
  },
];
