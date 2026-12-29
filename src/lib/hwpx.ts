// 한글 파일(HWPX)에서 표를 읽는다. 서버에서만 쓴다.
import { inflateRawSync } from 'node:zlib';
import { GOAL_PLAN } from '@/config/safety';
import { QUARTERS, readPlan, templatePlan, type GoalPlan } from '@/lib/goal-plan';

const LIMIT = 20 * 1024 * 1024;
/** ZIP에서 파일 하나를 꺼낸다. HWPX는 XML을 담은 ZIP이다. */
export function unzipEntry(bytes: Uint8Array, name: string): string | null {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0 || end + 22 > b.length) return null;
  let at = b.readUInt32LE(end + 16);
  for (let n = b.readUInt16LE(end + 10); n > 0 && at + 46 <= b.length && b.readUInt32LE(at) === 0x02014b50; n--) {
    const [method, size, nameLength, extra, comment, start] = [b.readUInt16LE(at + 10), b.readUInt32LE(at + 20), b.readUInt16LE(at + 28), b.readUInt16LE(at + 30), b.readUInt16LE(at + 32), b.readUInt32LE(at + 42)];
    if (b.toString('utf8', at + 46, at + 46 + nameLength) === name) {
      if (start + 30 > b.length) return null;
      const from = start + 30 + b.readUInt16LE(start + 26) + b.readUInt16LE(start + 28);
      const data = b.subarray(from, from + size);
      return method === 0 ? data.toString('utf8') : method === 8 ? inflateRawSync(data, { maxOutputLength: LIMIT }).toString('utf8') : null;
    }
    at += 46 + nameLength + extra + comment;
  }
  return null;
}
const plain = (s: string) => s.replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
type Box = { row: number; col: number; text: string };
function cellsOf(xml: string): Box[] {
  return [...xml.matchAll(/<hp:tc\b[\s\S]*?<\/hp:tc>/g)].flatMap(([tc]) => {
    const [col, row] = ['colAddr', 'rowAddr'].map((k) => tc.match(new RegExp(`<hp:cellAddr\\b[^>]*\\b${k}="(\\d+)"`))?.[1]);
    if (col === undefined || row === undefined) return [];
    const text = tc.split(/<hp:p\b/).slice(1).map((p) => [...p.matchAll(/<hp:t\b[^>/]*>([\s\S]*?)<\/hp:t>/g)].map((m) => plain(m[1])).join('')).map((t) => t.trim()).filter(Boolean).join(' ');
    return [{ row: Number(row), col: Number(col), text }];
  });
}
const key = (s: string) => s.replace(/[^가-힣a-z0-9]/gi, '');
/** [별지 3] 표를 읽는다. 칸 이름으로 자리를 찾아 줄이나 칸이 조금 달라도 읽는다. */
export function planFromHwpx(bytes: Uint8Array): GoalPlan | null {
  let xml: string | null = null;
  try { xml = unzipEntry(bytes, 'Contents/section0.xml'); } catch { return null; }
  if (!xml) return null;
  const boxes = cellsOf(xml);
  const top = boxes.find((c) => key(c.text) === '성과지표');
  const first = boxes.find((c) => key(c.text) === '1분기');
  if (!top || !first) return null;
  const header = (word: string) => boxes.find((c) => c.row === top.row && key(c.text).includes(word))?.col;
  const [title, metric, owner, budget, remark] = [header('세부추진계획'), top.col, header('담당'), header('예산'), header('부진사유')];
  if (title === undefined) return null;
  const at = (row: number, col?: number) => (col === undefined ? '' : boxes.find((c) => c.row === row && c.col === col)?.text ?? '');
  const mark = (s: string) => /^[○●◯Oo0Vv✓√]$/.test(s.trim());
  const rows = boxes.filter((c) => c.row > top.row && c.col === first.col - 1 && key(c.text) === '계획').map(({ row }, i) => {
    const name = at(row, title);
    const known = GOAL_PLAN.find((p) => key(p.title) === key(name));
    return { key: known?.key ?? `own-f${i}`, title: name, plan: QUARTERS.map((q) => mark(at(row, first.col + q))), actual: QUARTERS.map((q) => (mark(at(row + 1, first.col + q)) ? '함' : '')), metric: at(row, metric), owner: at(row, owner), budget: at(row, budget).replace(/[^\d]/g, ''), remark: at(row, remark).replace(/^-$/, '') };
  });
  const aim = boxes.find((c) => c.row === first.row + 1 && c.col === 0)?.text ?? '';
  return readPlan({ aim: aim.replace(/\bor\b/, '또는') || templatePlan().aim, rows });
}
