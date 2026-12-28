import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

/**
 * A minimal .xlsx writer. The builder only needs plain text cells, so this avoids a large dependency.
 * The editable form travels inside the workbook as a custom XML part, which spreadsheet programs ignore.
 */
export interface Sheet {
  name: string;
  /** The first row is the header. */
  rows: string[][];
}

const escapeXml = (s: string) => s
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const column = (index: number): string =>
  (index >= 26 ? column(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + index % 26);

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';
const MODEL_PATH = 'customXml/item1.xml';
const MODEL_NS = 'https://github.com/eljhkrr/cht-gui-form-builder';

const sheetXml = ({ rows }: Sheet) => HEAD
  + `<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0">`
  + '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
  + `<cols><col min="1" max="${Math.max(1, rows[0].length)}" width="24" customWidth="1"/></cols><sheetData>`
  + rows.map((row, r) => `<row r="${r + 1}">` + row.map((value, c) => value === ''
    ? ''
    : `<c r="${column(c)}${r + 1}" t="inlineStr"${r ? '' : ' s="1"'}>`
      + `<is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`).join('') + '</row>').join('')
  + '</sheetData></worksheet>';

const toBase64 = (s: string) => {
  let binary = '';
  for (const byte of strToU8(s)) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
};
const fromBase64 = (s: string) => strFromU8(Uint8Array.from(atob(s), c => c.charCodeAt(0)));

/** A short fingerprint, used only to notice that somebody changed the sheets in Excel. */
const fingerprint = (sheets: string[]) => {
  let h = 5381;
  for (const ch of sheets.join('\n')) {
    h = (h * 33 ^ ch.codePointAt(0)!) >>> 0;
  }
  return h.toString(36);
};

export const writeXlsx = (sheets: Sheet[], model: unknown): Uint8Array => {
  const xml = sheets.map(sheetXml);
  const files: Zippable = {
    '[Content_Types].xml': strToU8(HEAD + `<Types xmlns="${PKG}/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" '
      + 'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/styles.xml" '
      + 'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" `
        + 'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')
      + '</Types>'),
    '_rels/.rels': strToU8(HEAD + `<Relationships xmlns="${PKG}/relationships">`
      + `<Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': strToU8(HEAD + `<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>`
      + sheets.map((s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')
      + '</sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8(HEAD + `<Relationships xmlns="${PKG}/relationships">`
      + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" `
        + `Target="worksheets/sheet${i + 1}.xml"/>`).join('')
      + `<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/>`
      + `<Relationship Id="rId${sheets.length + 2}" Type="${REL}/customXml" Target="../${MODEL_PATH}"/>`
      + '</Relationships>'),
    'xl/styles.xml': strToU8(HEAD + `<styleSheet xmlns="${MAIN}">`
      + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>'
      + '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
      + '<fills count="2"><fill><patternFill patternType="none"/></fill>'
      + '<fill><patternFill patternType="gray125"/></fill></fills>'
      + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
      + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>'
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'),
    [MODEL_PATH]: strToU8(HEAD + `<chtFormBuilder xmlns="${MODEL_NS}" sheets="${fingerprint(xml)}">`
      + `${toBase64(JSON.stringify(model))}</chtFormBuilder>`),
  };
  xml.forEach((x, i) => files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(x));
  return zipSync(files);
};

export type Opened =
  | { status: 'ok'; model: unknown; editedElsewhere: boolean }
  | { status: 'unreadable' | 'not-ours' };

/** Reads the form back out of a file made by this builder: the .xlsx itself or the downloaded .zip. */
export const readBuilderFile = (bytes: Uint8Array): Opened => {
  try {
    let files = unzipSync(bytes);
    if (!files['xl/workbook.xml']) {
      const inner = Object.keys(files).find(f => /^forms\/app\/[^/]+\.xlsx$/.test(f));
      if (!inner) {
        return { status: 'not-ours' };
      }
      files = unzipSync(files[inner]);
    }
    const part = Object.keys(files)
      .filter(f => /^customXml\/item\d+\.xml$/.test(f))
      .map(f => strFromU8(files[f]))
      .find(x => x.includes(MODEL_NS));
    const match = part?.match(/<chtFormBuilder[^>]*\ssheets="([^"]*)"[^>]*>\s*([A-Za-z0-9+/=]+)\s*</);
    if (!match) {
      return { status: 'not-ours' };
    }
    const sheets: string[] = [];
    for (let i = 1; files[`xl/worksheets/sheet${i}.xml`]; i++) {
      sheets.push(strFromU8(files[`xl/worksheets/sheet${i}.xml`]));
    }
    return {
      status: 'ok',
      model: JSON.parse(fromBase64(match[2])),
      editedElsewhere: fingerprint(sheets) !== match[1],
    };
  } catch {
    return { status: 'unreadable' };
  }
};
