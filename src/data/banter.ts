/**
 * Pass 9: personality moments. Short idle "barks" villagers and visitors mutter as you walk past, picked from the
 * weather, the tide, the time of day and your Dread, in their archetype's voice. Pure data + a pure picker.
 */
import { TideLevel, TimePhase, WeatherKind } from '../types';
import { tideRemark, weatherRemark } from './weather';
import { festivalBark } from './festival';

type Arch = 'laidback' | 'refined' | 'theatrical' | 'earnest' | 'gruff' | 'stoic' | 'protective';

const PHASE_LINES: Record<Arch, Record<TimePhase, string>> = {
  laidback: { dawn: 'Mm. Morning. I was up already. Probably.', afternoon: 'Nap o\'clock. It is always nap o\'clock somewhere. Here, mostly.', dusk: 'The light goes orange and the shadows get opinions.', witching: 'Still awake? Me too. We should not be.' },
  refined: { dawn: 'Dawn: the only hour the island attempts good manners.', afternoon: 'Tea would be lovely. The kettle, however, has stopped answering.', dusk: 'Blood-coloured light. Terribly on-theme. One almost applauds.', witching: 'At this hour one hears the house composing itself.' },
  theatrical: { dawn: 'A new act begins! The sun takes its mark!', afternoon: 'Matinee light! Everyone looks marvellous, even the haunted ones!', dusk: 'The curtain of dusk! Stand by for the tragic bits!', witching: 'Hush! The orchestra beneath the pier is tuning!' },
  earnest: { dawn: 'Up with the gulls! Well. A little after them. Quite a bit after.', afternoon: 'So much to do, so many hours! Fewer hours than I thought. Oh dear.', dusk: 'Lamps first, supper second. I made a list. It is on fire, but I made it.', witching: 'I am not afraid of the dark! I am simply... thorough about it.' },
  gruff: { dawn: 'Dawn. Good. Nothing took anyone in the night. Count heads.', afternoon: 'Daylight\'s for work. Standing around is for people with something to hide.', dusk: 'Lamps. Now. Not later. NOW.', witching: 'Bar the door. Stay off the strand. Nobody asked me; I\'m telling you anyway.' },
  stoic: { dawn: 'The water is thinking about the day. Let it finish.', afternoon: 'The tide keeps its own hours. So do I.', dusk: 'Evening. Things come up to look at the lamps.', witching: 'Listen. That is not the wind. It is only the sea, being patient.' },
  protective: { dawn: 'The lamps held. Good. They always hold. Until the night they do not.', afternoon: 'I have trimmed every wick. Twice. You never know.', dusk: 'Time to light the way. Stay in the light. That is the whole job.', witching: 'Close to me. Closer than that. The dark is listening.' },
};

const DREAD_LINES: Record<Arch, string> = {
  laidback: 'You look tired. Or the island looks tired on you. Hard to tell.',
  refined: 'You are looking rather... translucent. Do take a biscuit.',
  theatrical: 'Your aura! It is in the wrong key! Delightful! Worrying! Both!',
  earnest: 'Are you all right? You are standing very still. Even for you.',
  gruff: 'You\'ve got the look. The long-stare look. Sit down before you fall.',
  stoic: 'The water has noticed you. It is not unkind. But it has noticed.',
  protective: 'Stay where I can see you. Please. The island has started to lean toward you.',
};

const archOf = (a: string | undefined): Arch => (a && a in PHASE_LINES ? (a as Arch) : 'stoic');

export interface BarkCtx { archetype?: string; weather: WeatherKind; tide: TideLevel; phase: TimePhase; dread: number; n: number; festival?: boolean }

/** Pick a line; `n` is a rolling counter so consecutive barks from one person vary. */
export function barkFor(c: BarkCtx): string {
  const a = archOf(c.archetype);
  // Pass B: while the Drowned Lantern Festival runs, villagers and visitors talk about the lanterns.
  if (c.festival) return festivalBark(c.archetype, c.n);
  const roll = c.n % 5;
  if (c.dread >= 60 && roll === 4) return DREAD_LINES[a];
  const stormy = c.weather !== 'clear';
  if (stormy && roll <= 1) return weatherRemark(a, c.weather);
  if (roll === 2) return tideRemark(c.tide);
  if (roll === 3 || (!stormy && roll <= 1)) return PHASE_LINES[a][c.phase];
  return stormy ? weatherRemark(a, c.weather) : PHASE_LINES[a][c.phase];
}
