/**
 * อ่านไฟล์ตาราง (.xlsx / .csv) ในเบราว์เซอร์ → แถวของข้อความ (แถวแรก = หัวคอลัมน์)
 * ไม่ต้องลงไลบรารี: xlsx = zip ของ XML → แกะ zip เอง + คลายด้วย DecompressionStream
 * CSV: เดาตัวคั่น (, ; แท็บ) · ไฟล์ภาษาไทยจาก Excel เก่า (TIS-620) อ่านได้
 */

export type Table = { head: string[]; rows: string[][] };

const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const out = new Response(new Blob([data as BlobPart]).stream().pipeThrough(ds));
  return new Uint8Array(await out.arrayBuffer());
}

/** แกะ zip → ชื่อไฟล์ → เนื้อหา (อ่านจาก central directory) */
async function unzip(buf: ArrayBuffer, want: (name: string) => boolean): Promise<Map<string, string>> {
  const b = new Uint8Array(buf);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('ไฟล์ไม่ใช่ Excel (.xlsx)');
  const n = u16(b, eocd + 10);
  let p = u32(b, eocd + 16);
  const dec = new TextDecoder();
  const files = new Map<string, string>();
  for (let k = 0; k < n; k++) {
    if (u32(b, p) !== 0x02014b50) break;
    const method = u16(b, p + 10), size = u32(b, p + 20), nameLen = u16(b, p + 28), extra = u16(b, p + 30), comment = u16(b, p + 32), local = u32(b, p + 42);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extra + comment;
    if (!want(name)) continue;
    const start = local + 30 + u16(b, local + 26) + u16(b, local + 28);
    const raw = b.subarray(start, start + size);
    files.set(name, dec.decode(method === 0 ? raw : await inflate(raw)));
  }
  return files;
}

const colIdx = (ref: string) => {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};
const textOf = (el: Element | null) => (el ? Array.from(el.getElementsByTagName('t')).map((t) => t.textContent ?? '').join('') : '');

function sheetRows(sheet: Document): string[][] {
  const out: string[][] = [];
  for (const row of Array.from(sheet.getElementsByTagName('row'))) {
    const cells: string[] = [];
    let next = 0;
    for (const c of Array.from(row.getElementsByTagName('c'))) {
      const r = c.getAttribute('r');
      const i = r ? colIdx(r) : next;
      next = i + 1;
      const t = c.getAttribute('t');
      const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
      cells[i] = t === 's' ? shared[Number(v)] ?? '' : t === 'inlineStr' ? textOf(c.getElementsByTagName('is')[0]) : t === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : v;
    }
    out.push(Array.from(cells, (x) => x ?? ''));
  }
  return out;
}
let shared: string[] = [];

/** ทุกชีตในสมุดงาน (ตามลำดับแท็บ) */
async function readXlsx(buf: ArrayBuffer): Promise<{ name: string; grid: string[][] }[]> {
  const files = await unzip(buf, (f) => /^xl\/(sharedStrings\.xml|workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/.test(f));
  const xml = (s: string | undefined) => (s ? new DOMParser().parseFromString(s, 'application/xml') : null);
  shared = Array.from(xml(files.get('xl/sharedStrings.xml'))?.getElementsByTagName('si') ?? []).map((si) => textOf(si));
  const rels = Array.from(xml(files.get('xl/_rels/workbook.xml.rels'))?.getElementsByTagName('Relationship') ?? []);
  const NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const out: { name: string; grid: string[][] }[] = [];
  for (const sh of Array.from(xml(files.get('xl/workbook.xml'))?.getElementsByTagName('sheet') ?? [])) {
    const rid = sh.getAttribute('r:id') ?? sh.getAttributeNS(NS, 'id');
    const t = rels.find((r) => r.getAttribute('Id') === rid)?.getAttribute('Target') ?? '';
    const path = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '');
    const doc = xml(files.get(path));
    if (doc) out.push({ name: sh.getAttribute('name') ?? `ชีต ${out.length + 1}`, grid: sheetRows(doc) });
  }
  if (!out.length) for (const [f, x] of files) if (f.startsWith('xl/worksheets/')) out.push({ name: f.replace(/^.*\/|\.xml$/g, ''), grid: sheetRows(xml(x)!) });
  if (!out.length) throw new Error('ไม่พบชีตในไฟล์');
  return out;
}

function readCsv(text: string): string[][] {
  text = text.replace(/^﻿/, '');
  const line1 = text.slice(0, text.indexOf('\n') + 1 || undefined);
  const sep = [',', ';', '\t'].map((s) => [s, line1.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch;
    } else if (ch === '"' && cell === '') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export type Sheet = { name: string; t: Table };

const toTable = (grid: string[][]): Table => {
  grid = grid.map((r) => r.map((c) => String(c ?? '').trim())).filter((r) => r.some((c) => c !== ''));
  if (!grid.length) return { head: [], rows: [] };
  const width = Math.max(...grid.map((r) => r.length));
  const head = Array.from({ length: width }, (_, i) => grid[0][i] || `คอลัมน์ ${i + 1}`);
  return { head, rows: grid.slice(1).map((r) => Array.from({ length: width }, (_, i) => r[i] ?? '')) };
};

/** อ่านไฟล์ → ทุกชีตที่มีข้อมูล (CSV = ชีตเดียว) · แถวแรกของแต่ละชีต = หัวคอลัมน์ */
export async function readBook(file: File): Promise<Sheet[]> {
  const buf = await file.arrayBuffer();
  const head4 = new Uint8Array(buf.slice(0, 4));
  let sheets: { name: string; grid: string[][] }[];
  if (head4[0] === 0x50 && head4[1] === 0x4b) sheets = await readXlsx(buf);
  else if (head4[0] === 0xd0 && head4[1] === 0xcf) throw new Error('ไฟล์ .xls แบบเก่าอ่านไม่ได้ — เปิดใน Excel แล้วบันทึกเป็น .xlsx หรือ .csv');
  else {
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('�')) { try { text = new TextDecoder('windows-874').decode(buf); } catch { /* ใช้ UTF-8 ต่อ */ } }
    sheets = [{ name: file.name.replace(/\.[^.]+$/, ''), grid: readCsv(text) }];
  }
  const out = sheets.map((x) => ({ name: x.name, t: toTable(x.grid) })).filter((x) => x.t.rows.length);
  if (!out.length) throw new Error('ไฟล์ว่าง ไม่มีข้อมูล');
  return out;
}

/** ไฟล์ตัวอย่าง (CSV มี BOM ให้ Excel เปิดภาษาไทยถูก) */
export function csvBlob(rows: string[][]): Blob {
  const esc = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return new Blob(['﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
}
