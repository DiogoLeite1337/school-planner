/* The switch “Points | %”; how a mark is written is in domain/grading.js */
const markViewSeg = () =>
  `<div class="seg" role="group" aria-label="${t('Show marks as')}">${[
    ['points', t('Points')],
    ['percent', '%'],
  ]
    .map(
      ([k, l]) =>
        `<button type="button" class="${(k === 'percent') === inPercent() ? 'on' : ''}" aria-pressed="${(k === 'percent') === inPercent()}" data-a="markView" data-v="${k}">${l}</button>`,
    )
    .join('')}</div>`;

A.markView = el => {
  S.settings.markView = el.dataset.v;
  commit();
};
