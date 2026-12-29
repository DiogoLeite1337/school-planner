/* Settings · Grading */
SETTINGS.grading = {
  html() {
    return `<div class="card" style="max-width:720px"><div class="card-head"><h3>${t('Grading scale')}</h3></div><div class="card-body form-grid">
    ${setField(
      t('Final grade out of'),
      setCombo(
        'gradeMax',
        [
          [60, '60 (Luxembourg)'],
          [20, '20 (France, Belgium)'],
          [100, '100'],
          [10, '10'],
          [30, '30'],
        ],
        { min: 1, max: 1000, step: 0.5 },
      ),
    )}
    ${setField(
      t('Pass mark'),
      setCombo(
        'passRatio',
        [
          [50, '50 %'],
          [40, '40 %'],
          [60, '60 %'],
        ],
        { min: 1, max: 100, step: 0.5, scale: 100, unit: '%' },
      ),
      t('Pass mark now: {p} / {m}.', { p: G.passMark(G.max()), m: G.max() }) + ' ' + t('Luxembourg: 30 / 60.'),
    )}
    ${setField(
      t('Average'),
      setSel('gradeAverage', [
        ['equal', t('Each test counts equally')],
        ['points', t('Weighted by total points')],
        ['coefficient', t('Weighted by coefficient')],
      ]),
    )}
    ${setField(
      t('Show marks as'),
      setSel('markView', [
        ['points', t('Points')],
        ['percent', '%'],
      ]),
      t('You can also switch in the gradebook, in a test and in the correction. Points are always stored.'),
    )}
    ${setField(
      t('Decimals shown'),
      setSel('gradeDecimals', [
        [0, '0'],
        [1, '1'],
        [2, '2'],
      ]),
    )}
    ${setField(
      t('Bulletin grade'),
      setSel('bulletinRound', [
        ['whole', t('Whole points, .5 rounded up')],
        ['half', t('Half points')],
        ['none', t('Not rounded')],
      ]),
    )}
    ${setField(
      t('Points step when marking'),
      setCombo(
        'pointStep',
        [
          [0.5, numText(0.5)],
          [0.25, numText(0.25)],
          [1, '1'],
        ],
        { min: 0.01, max: 10, step: 0.01 },
      ),
      t('Smallest step for marks and barème points.'),
    )}
    <div class="field span2"><div class="callout">${icon('award', 'sm')}<div>${t('Absent counts as 0, ill / excused is left out.')} ${S.settings.bulletinRound === 'none' ? '' : S.settings.bulletinRound === 'half' ? t('The bulletin column rounds to half points.') : t('The bulletin column rounds .5 up.')}</div></div></div>
  </div></div>`;
  },
};
