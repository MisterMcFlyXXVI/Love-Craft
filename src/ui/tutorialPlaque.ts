import { tutorialView } from '../data/tutorial';
import type { SaveState } from '../types';

/**
 * HUD plaque for the Shoreline & Workbench onboarding guide. A compact slate/brass woodcut panel with a bone title
 * (Fraunces), Nunito body, checklist counts or the Next Horizons pointers, and a Skip / Dismiss button.
 * Returns false (and hides the element) when the guide is hidden or finished.
 */
export function renderTutorialPlaque(el: HTMLElement, st: Pick<SaveState, 'tutorial'>): boolean {
  const view = tutorialView(st);
  if (!view) {
    el.style.display = 'none';
    el.dataset.sig = '';
    return false;
  }
  const sig = JSON.stringify(st.tutorial);
  el.dataset.step = String(view.step);
  if (el.dataset.sig !== sig) {
    el.dataset.sig = sig;
    const checks = view.checks
      .map((c) => `<li class="quest-check${c.done ? ' done' : ''}"><span class="quest-tick" aria-hidden="true">${c.done ? '✓' : '○'}</span>${c.label}</li>`)
      .join('');
    const horizon = view.horizon
      .map((h) => `<li class="quest-horizon-item"><b>${h.title}</b><span>${h.text}</span></li>`)
      .join('');
    el.innerHTML =
      `<div class="quest-plaque-inner">` +
      `<div class="quest-head"><span class="quest-kicker">✦ ${view.kicker}</span><span class="quest-step">${view.step + 1} / ${view.total}</span>` +
      `<button type="button" class="quest-skip" id="quest-skip">${view.actionLabel}</button></div>` +
      `<div class="quest-title">${view.title}</div>` +
      `<p class="quest-goal">${view.goal}</p>` +
      (checks ? `<ul class="quest-checks">${checks}</ul>` : '') +
      (horizon ? `<ul class="quest-horizon">${horizon}</ul>` : '') +
      `</div>`;
  }
  el.style.display = 'block';
  return true;
}
