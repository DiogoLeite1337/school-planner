/* Excel files with a look: fonts, borders, fills, formulas, frozen panes, print setup (SheetJS writes only the values)

   buildXlsx([{ name, cols: [widths], rows, freeze?: 'E4', landscape?, repeat?: [first, last row], merges?: ['A1:D1'] }], title)
     row:   { cells: [cell…], h?: height in points }  or just the array of cells
     cell:  null | text | number | { v, f?, s? }      f = formula without “=”, v = its result
     style: { b, i, size, color, fill, align, valign, wrap, border } */
const xlCol = i => (i >= 26 ? xlCol(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

function xlStyles() {
  const fonts = ['<font><sz val="10"/><name val="Arial"/><family val="2"/></font>'],
    fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'],
    xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  const put = (list, x) => (list.includes(x) ? list.indexOf(x) : list.push(x) - 1);
  const line = n => `<${n} style="thin"><color rgb="FF999999"/></${n}>`;
  return {
    id(s) {
      if (!s) return 0;
      const font = put(
        fonts,
        `<font>${s.b ? '<b/>' : ''}${s.i ? '<i/>' : ''}<sz val="${s.size || 10}"/>${s.color ? `<color rgb="FF${s.color}"/>` : ''}<name val="Arial"/><family val="2"/></font>`,
      );
      const fill = s.fill
        ? put(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`)
        : 0;
      const align = `<alignment${s.align ? ` horizontal="${s.align}"` : ''} vertical="${s.valign || 'center'}"${s.wrap ? ' wrapText="1"' : ''}/>`;
      return put(
        xfs,
        `<xf numFmtId="0" fontId="${font}" fillId="${fill}" borderId="${s.border ? 1 : 0}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${align}</xf>`,
      );
    },
    xml: () =>
      `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(line).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  };
}

function xlSheet(sh, styles) {
  const cell = (c, ref) => {
    if (c == null) return '';
    const o = typeof c === 'object' ? c : { v: c };
    const s = styles.id(o.s) ? ` s="${styles.id(o.s)}"` : '';
    const f = o.f ? `<f>${xe(o.f)}</f>` : '';
    if (typeof o.v === 'number') return `<c r="${ref}"${s}>${f}<v>${o.v}</v></c>`;
    if (o.v == null || o.v === '') return `<c r="${ref}"${s}>${f}</c>`;
    return f
      ? `<c r="${ref}"${s} t="str">${f}<v>${xe(o.v)}</v></c>`
      : `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xe(o.v)}</t></is></c>`;
  };
  const rows = sh.rows.map((r, i) => {
    const cells = Array.isArray(r) ? r : r?.cells || [];
    const h = r?.h ? ` ht="${r.h}" customHeight="1"` : '';
    return `<row r="${i + 1}"${h}>${cells.map((c, j) => cell(c, xlCol(j) + (i + 1))).join('')}</row>`;
  });
  const m = sh.freeze?.match(/^([A-Z]+)(\d+)$/);
  let pane = '';
  if (m) {
    const x = [...m[1]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1,
      y = m[2] - 1;
    const where = x && y ? 'bottomRight' : y ? 'bottomLeft' : 'topRight';
    pane = `<pane${x ? ` xSplit="${x}"` : ''}${y ? ` ySplit="${y}"` : ''} topLeftCell="${sh.freeze}" activePane="${where}" state="frozen"/><selection pane="${where}" activeCell="${sh.freeze}" sqref="${sh.freeze}"/>`;
  }
  return `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="14"/><cols>${sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData>${sh.merges?.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(x => `<mergeCell ref="${x}"/>`).join('')}</mergeCells>` : ''}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${sh.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

function buildXlsx(sheets, title = '') {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const styles = xlStyles();
  const pages = sheets.map(sh => X + xlSheet(sh, styles)); // first the sheets: they collect the styles
  const names = sheets.map(sh => sh.name.replace(/[\\/?*[\]:']/g, ' ').slice(0, 31));
  const repeat = sheets.flatMap((sh, i) =>
    sh.repeat
      ? [`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${xe(names[i])}'!$${sh.repeat[0]}:$${sh.repeat[1]}</definedName>`]
      : [],
  );
  const author = xe(S.settings.teacherName || ''),
    now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  return zipStore(
    [
      {
        name: '[Content_Types].xml',
        data: `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/>${pages.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
      },
      {
        name: '_rels/.rels',
        data: `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
      },
      {
        name: 'docProps/core.xml',
        data: `${X}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe(title)}</dc:title><dc:creator>${author}</dc:creator><cp:lastModifiedBy>${author}</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`,
      },
      {
        name: 'xl/workbook.xml',
        data: `${X}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${names.map((n, i) => `<sheet name="${xe(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${repeat.length ? `<definedNames>${repeat.join('')}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        data: `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${pages.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${pages.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
      },
      { name: 'xl/styles.xml', data: X + styles.xml() },
      ...pages.map((data, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data })),
    ],
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
}
