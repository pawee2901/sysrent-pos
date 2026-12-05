/**
 * แยก "ข้อความรายการราคา" (แบบที่ร้านโพสต์ใน LINE / Facebook) เป็นสินค้า + แพ็กเกจ
 *   ✿ ! 𝗡𝗲𝘁𝗳𝗹𝗶𝘅 𝟰𝗞 ꒰ แอคไทย ꒱       → สินค้า (ตัวอักษรแฟนซีแปลงเป็นปกติ)
 *   🎀 ╺ ไม่รับเคลมกรณีโดนปิด          → คำอธิบายสินค้า
 *   — ❨ มือถือ ไอแพด คอม ❩             → กลุ่มแพ็กเกจ (ใส่หน้าชื่อแพ็กเกจ)
 *   ❨ ดูพร้อมกันได้ 2 อุปกรณ์ ❩         → หมายเหตุ (ลงคำอธิบาย)
 *   ୨୧ 30 days 88฿ ꒰ หาร4 ꒱            → แพ็กเกจ: ชื่อ "มือถือ ไอแพด คอม · 30 วัน · หาร4" ราคา 88 อายุ 30 วัน
 * ใช้ได้ทั้งหน้าเว็บ (ตัวอย่างก่อนสร้าง) · แอดมินแก้ทุกช่องได้ก่อนกดสร้าง
 */
import { TEMPLATES } from '@/lib/templates';

export type ParsedOption = { name: string; price: number; days: number | null };
export type ParsedProduct = { name: string; category: string; description: string; template: string; options: ParsedOption[] };

export const OPTIONS_MAX = 12; // ตามระบบสินค้า (แพ็กเกจต่อสินค้า)

/** ตัวอักษรแฟนซี (𝗡𝗲𝘁 · 𝟰𝗞) → ปกติ · ตัดสัญลักษณ์ตกแต่ง */
const plain = (s: string) => s.normalize('NFKC');
const DECOR = /[✿❀❁✾❃✽✼✻✺✹✸✷✶✵✴❋❊❉❈❇❆❅❄★☆✦✧✩✪✫✬✭✮✯✰♡♥❤💖💗💕🎀🌸🌷🫧✨⭐️•·∙◦‣⁃╺╸━─┈┄┉┅︎️!𓏸𓂃⋆˚｡°୨୧ꕤ❥➳➵➤▸▹►]/gu;
const tidy = (s: string) => s.replace(DECOR, ' ').replace(/[꒰（(]\s*/g, '(').replace(/\s*[꒱）)]/g, ')').replace(/[❨❩]/g, ' ').replace(/^[\s\-–—:|]+|[\s\-–—:|]+$/g, '').replace(/\s{2,}/g, ' ').trim();

const isSep = (l: string) => /^[\s•┈┄─━=~_.·*\-]+$/.test(l) && /[┈┄─━=~_\-]{3,}|•.*•/.test(l);
const isProduct = (l: string) => /^\s*[✿❀❁✾❃★☆✦✧]/u.test(l); // 🎀 = หมายเหตุ ไม่ใช่หัวสินค้า
const isOption = (l: string) => /^\s*(୨୧|[-•·▸▹►➤]\s*)?\s*\d+\s*(days?|d|วัน|เดือน|months?|m|ปี|years?|y)\b/i.test(plain(l).replace(/୨୧/g, ''));
const isSection = (l: string) => /^\s*[—–\-]+\s*❨/.test(l) || /^\s*[—–]\s*\S/.test(l);
const isNote = (l: string) => /^\s*🎀/u.test(l) || /^\s*❨.*❩\s*$/.test(l);

const UNIT_DAYS: [RegExp, number][] = [[/^(days?|d|วัน)$/i, 1], [/^(เดือน|months?|m)$/i, 30], [/^(ปี|years?|y)$/i, 365]];

/** ୨୧ 30 days 88฿ ꒰ หาร4 ꒱ → { days: 30, price: 88, tag: 'หาร4' } */
function readOption(raw: string): { days: number; price: number; tag: string } | null {
  const l = plain(raw).replace(/୨୧/g, ' ');
  const m = l.match(/(\d+)\s*(days?|d|วัน|เดือน|months?|m|ปี|years?|y)\b\s*[:=\-–]?\s*(\d+(?:[.,]\d+)?)\s*(฿|บาท|thb|-|\.-)?/i);
  if (!m) return null;
  const mult = UNIT_DAYS.find(([re]) => re.test(m[2]))?.[1] ?? 1;
  const price = Number(m[3].replace(',', '.'));
  if (!(price > 0)) return null;
  const tag = (l.slice((m.index ?? 0) + m[0].length).match(/[꒰(（]\s*([^꒱)）]+?)\s*[꒱)）]/)?.[1] ?? '').trim();
  return { days: Number(m[1]) * mult, price, tag };
}

/** ชื่อสินค้า → แม่แบบโลโก้ (ถ้ามี) + หมวด */
const CAT_WORDS: [RegExp, string][] = [
  [/netflix|youtube|disney|hbo|max\b|viu|iqiyi|wetv|monomax|bilibili|youku|ch\s*3|oned|one\s*d|trueid|true\s*id|prime|apple\s*tv|crunchyroll|bugaboo|mono|doonee|ดูหนัง|ซีรี/i, 'ดูหนัง'],
  [/spotify|joox|apple\s*music|tidal|deezer|เพลง/i, 'เพลง'],
  [/canva|chatgpt|gpt|gemini|claude|office|microsoft|adobe|capcut|grammarly|notion|zoom|picsart|ทำงาน/i, 'ทำงาน'],
  [/game|steam|roblox|valorant|rov|free\s*fire|genshin|เกม/i, 'เกม'],
];
function guess(name: string, cats: string[]) {
  const n = name.toLowerCase();
  const t = TEMPLATES.find((x) => n.includes(x.key) || n.includes(x.name.split(' ')[0].toLowerCase()));
  const g = t?.category ?? CAT_WORDS.find(([re]) => re.test(name))?.[1] ?? '';
  // ใช้หมวดที่ร้านมีอยู่แล้วถ้าชื่อคล้ายกัน
  const has = cats.find((c) => c === g) ?? cats.find((c) => g && (c.includes(g) || g.includes(c)));
  return { template: t?.key ?? '', category: (has ?? g).slice(0, 30) };
}

export function parsePriceList(text: string, cats: string[] = []): ParsedProduct[] {
  const out: ParsedProduct[] = [];
  let cur: (ParsedProduct & { notes: string[] }) | null = null;
  let section = '';
  const push = () => {
    if (!cur || !cur.options.length) return;
    // แพ็กเกจเกิน 12 = แยกเป็นหลายสินค้า (ตามกลุ่มถ้ามี)
    const desc = cur.notes.join('\n').slice(0, 3000);
    for (let i = 0; i < cur.options.length; i += OPTIONS_MAX) {
      const part = cur.options.slice(i, i + OPTIONS_MAX);
      out.push({ name: (cur.options.length > OPTIONS_MAX ? `${cur.name} (${i / OPTIONS_MAX + 1})` : cur.name).slice(0, 80), category: cur.category, description: desc, template: cur.template, options: part });
    }
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || isSep(line)) continue;
    if (isOption(line)) {
      const o = readOption(line);
      if (!o) continue;
      if (!cur) { cur = { name: 'สินค้าใหม่', category: '', description: '', template: '', options: [], notes: [] }; }
      const name = [section, `${o.days} วัน`, o.tag].filter(Boolean).join(' · ');
      cur.options.push({ name: name.slice(0, 60), price: o.price, days: o.days });
      continue;
    }
    if (isProduct(line)) {
      push();
      const name = tidy(plain(line)) || 'สินค้าใหม่';
      cur = { name, ...guess(name, cats), description: '', options: [], notes: [] };
      section = '';
      continue;
    }
    if (!cur) {
      // ไม่มีสัญลักษณ์หัวสินค้า: บรรทัดแรกที่ไม่ใช่ราคา = ชื่อสินค้า
      const name = tidy(plain(line));
      if (name) { cur = { name, ...guess(name, cats), description: '', options: [], notes: [] }; section = ''; }
      continue;
    }
    if (isSection(line) && !isNote(line)) { section = tidy(plain(line)); continue; }
    const note = tidy(plain(line));
    if (!note) continue;
    if (isNote(line) || cur.options.length === 0 || section) cur.notes.push(section && !/^\s*🎀/u.test(line) ? `• ${section}: ${note}` : `• ${note}`);
    else {
      // บรรทัดข้อความหลังราคา ที่ไม่มีสัญลักษณ์ = สินค้าถัดไป
      push();
      cur = { name: note, ...guess(note, cats), description: '', options: [], notes: [] };
      section = '';
    }
  }
  push();
  return out;
}
