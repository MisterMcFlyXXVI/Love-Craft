import { tutorialView } from '../data/tutorial';
import type { SaveState } from '../types';

export interface TutorialCue {
  /** Direction to the current objective relative to the fixed camera, in degrees clockwise from up. */
  deg: number;
  /** Distance in tiles. */
  dist: number;
  label: string;
}

/**
 * Compact HUD plaque for the First-Tide onboarding arc: slate/brass woodcut panel with a bone title
 * (Fraunces), Nunito goal and checklist, an objective arrow for the meet beat, and a Skip action.
 * Returns false (and hides the element) when the guide is hidden, skipped or complete.
 */
export function renderTutorialPlaque(el: HTMLElement, st: Pick<SaveState, 'tutorial'>, cue: TutorialCue | null = null): boolean {
  const view = tutorialView(st);
  if (!view) {
    el.style.display = 'none';
    el.dataset.sig = '';
    return false;
  }
  const cueSig = cue ? `|${cue.deg}|${Math.round(cue.dist)}|${cue.label}` : '';
  const sig = JSON.stringify(st.tutorial) + cueSig;
  el.dataset.step = String(view.step);
  if (el.dataset.sig !== sig) {
    el.dataset.sig = sig;
    const checks = view.checks
      .map((c) => `<li class="quest-check${c.done ? ' done' : ''}"><span class="quest-tick" aria-hidden="true">${c.done ? '✓' : '○'}</span>${c.label}</li>`)
      .join('');
    const cueHtml = cue
      ? `<div class="quest-cue"><span class="quest-cue-arrow" style="transform:rotate(${cue.deg}deg)" aria-hidden="true">▲</span><span>${cue.label} · ${Math.max(1, Math.round(cue.dist))} tiles</span></div>`
      : '';
    el.innerHTML =
      `<div class="quest-plaque-inner">` +
      `<div class="quest-head"><span class="quest-kicker">✦ ${view.kicker}</span><span class="quest-step">${view.step + 1} / ${view.total}</span>` +
      `<button type="button" class="quest-skip" id="quest-skip">${view.actionLabel}</button></div>` +
      `<div class="quest-title">${view.title}</div>` +
      `<p class="quest-goal">${view.goal}</p>` +
      cueHtml +
      `<ul class="quest-checks">${checks}</ul>` +
      `</div>`;
  }
  el.style.display = 'block';
  return true;
}
