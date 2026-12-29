/* A table as Excel or CSV */
async function exportRows(rows, name, sheet = 'Sheet1', { forceCsv = false } = {}) {
  if (!forceCsv) {
    try {
      const X = await loadLib('xlsx');
      const ws = X.utils.aoa_to_sheet(rows);
      ws['!cols'] = rows[0].map((_, j) => ({ wch: Math.min(48, Math.max(8, ...rows.map(r => String(r[j] ?? '').length))) }));
      const wb = X.utils.book_new();
      X.utils.book_append_sheet(
        wb,
        ws,
        String(sheet)
          .slice(0, 31)
          .replace(/[\\/?*[\]:]/g, '-')
          .replace(/^'|'$/g, '') || 'Sheet1',
      );
      await downloadBlob(xlsxBlob(X, wb), name + '.xlsx');
      return;
    } catch (e) {
      toast(t('Excel export could not start — saved as CSV instead.'));
    }
  }
  downloadText(csvText(rows), name + '.csv', 'text/csv');
}
