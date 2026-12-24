// 개선의견에 넣는 흑백 그림과 사진 위의 부담 부위 표시. 모두 SVG 글자라 어떤 크기로 인쇄해도 선명하다.
import { FIGURES, PARTS, type FigureKey } from '@/config/msk';
import { escapeHtml as e } from '@/lib/doc-engine/render';
import type { Drawing, Photo } from '@/lib/msk';

type P = [number, number];
const line = (points: P[], width: number, color: string) => `<polyline points="${points.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** 테두리만 있는 팔다리: 검은 선 위에 조금 가는 흰 선을 겹친다. */
const limb = (points: P[], width = 15) => line(points, width, '#000') + line(points, width - 5, '#fff');
type Pose = { head: P; neck: P; hip: P; back?: [P, P]; front: [P, P]; legBack: [P, P]; legFront: [P, P]; cap?: 1 | -1 };
/** 관절 자리만 정하면 사람을 그린다. 뒤쪽 팔다리, 몸통, 머리, 앞쪽 팔다리 순서로 겹친다. */
function person({ head, neck, hip, back, front, legBack, legFront, cap = 1 }: Pose): string {
  const foot = ([x, y]: P) => limb([[x, y], [x + 11 * cap, y + 2]], 12);
  const [hx, hy] = head;
  return [back && limb([neck, ...back], 13), limb([hip, ...legBack], 17), foot(legBack[1]), limb([neck, hip], 26), limb([hip, ...legFront], 17), foot(legFront[1]),
    `<circle cx="${hx}" cy="${hy}" r="15" fill="#fff" stroke="#000" stroke-width="2.5"/><path d="M${hx - 15},${hy - 3} A15,15 0 0 1 ${hx + 15},${hy - 3} Z" fill="#000"/><path d="M${hx + 10 * cap},${hy - 4} h${15 * cap}" stroke="#000" stroke-width="4" stroke-linecap="round"/>`,
    limb([neck, ...front], 13)].filter(Boolean).join('');
}
const wrap = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 220"><rect width="320" height="220" fill="#fff"/><g stroke-linejoin="round">${body}</g></svg>`;
const S = 'fill="#fff" stroke="#000" stroke-width="2.5"';
const FLOOR = '<path d="M10,206 H310" stroke="#000" stroke-width="2.5"/>';
const wheel = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="#000" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="${r * 0.45}" fill="none" stroke="#000" stroke-width="2"/>`;
const arrow = (from: P, to: P) => {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const at = (turn: number): P => [Math.round(to[0] - 11 * Math.cos(angle + turn)), Math.round(to[1] - 11 * Math.sin(angle + turn))];
  return line([from, to], 3.5, '#000') + line([at(0.5), to, at(-0.5)], 3.5, '#000');
};
const door = (x: number, y: number) => `<path d="M${x},${y + 40} L${x + 18},${y + 6} H${x + 76} V${y + 82} H${x + 6} Q${x},${y + 60} ${x},${y + 40} Z" ${S}/><path d="M${x + 10},${y + 38} L${x + 24},${y + 14} H${x + 67} V${y + 38} Z" ${S}/><path d="M${x + 54},${y + 50} h13" stroke="#000" stroke-width="4" stroke-linecap="round"/>`;

const DRAW: Record<FigureKey, string> = {
  table: FLOOR + `<path d="M176,112 H296 V124 H176 Z" ${S}/><path d="M196,124 L276,200 M276,124 L196,200" stroke="#000" stroke-width="5"/><path d="M184,204 H288" stroke="#000" stroke-width="6" stroke-linecap="round"/><path d="M190,112 q6,-24 40,-24 h50 v24 Z" ${S}/>`
    + arrow([306, 196], [306, 122]) + person({ head: [108, 40], neck: [108, 68], hip: [106, 128], back: [[132, 98], [184, 96]], front: [[124, 104], [178, 102]], legBack: [[98, 164], [92, 198]], legFront: [[114, 164], [116, 198]] }),
  stool: FLOOR + `<path d="M214,206 V116 q4,-40 48,-46 H312" fill="none" stroke="#000" stroke-width="2.5"/>${wheel(258, 164, 40)}<path d="M66,152 H122 V162 H66 Z" ${S}/><path d="M94,162 V188 M74,192 H114" stroke="#000" stroke-width="5" stroke-linecap="round"/>${wheel(76, 199, 6)}${wheel(112, 199, 6)}`
    + person({ head: [104, 52], neck: [102, 80], hip: [94, 140], back: [[136, 112], [192, 122]], front: [[128, 118], [186, 140]], legBack: [[142, 142], [146, 196]], legFront: [[136, 148], [134, 196]] }),
  step: FLOOR + `<path d="M58,172 H168 V206 H58 Z" ${S}/><path d="M58,184 H168" stroke="#000" stroke-width="2"/><path d="M200,206 V84 q2,-28 28,-28 H312" fill="none" stroke="#000" stroke-width="2.5"/><path d="M212,96 h58 v36 h-58 Z" ${S}/>`
    + arrow([34, 200], [34, 150]) + person({ head: [110, 22], neck: [110, 48], hip: [108, 104], back: [[136, 74], [190, 80]], front: [[128, 84], [184, 92]], legBack: [[100, 136], [96, 164]], legFront: [[116, 136], [118, 164]] }),
  two: FLOOR + door(122, 84) + person({ head: [74, 42], neck: [76, 70], hip: [72, 130], front: [[88, 106], [126, 126]], legBack: [[62, 166], [56, 198]], legFront: [[82, 164], [82, 198]] })
    + person({ head: [246, 42], neck: [244, 70], hip: [248, 130], front: [[232, 106], [196, 126]], legBack: [[258, 166], [264, 198]], legFront: [[238, 164], [238, 198]], cap: -1 }),
  cart: FLOOR + `<path d="M156,164 H296 V174 H156 Z" ${S}/><path d="M160,164 V92 H146" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>${wheel(178, 190, 14)}${wheel(278, 190, 14)}<path d="M176,122 h50 v42 h-50 Z M230,104 h54 v60 h-54 Z M176,136 h50 M230,122 h54" ${S}/>`
    + person({ head: [84, 44], neck: [86, 72], hip: [74, 130], back: [[114, 100], [146, 92]], front: [[108, 106], [144, 96]], legBack: [[52, 162], [34, 194]], legFront: [[90, 164], [92, 198]] }),
  tool: FLOOR + `<path d="M150,12 H300 M212,12 V34" stroke="#000" stroke-width="4"/><circle cx="212" cy="46" r="12" ${S}/><path d="M212,58 q-9,7 0,14 q9,7 0,14" fill="none" stroke="#000" stroke-width="2.5"/><path d="M186,86 h56 v20 h-34 v22 h-16 v-22 h-6 Z M242,91 h20 v10 h-20 Z" ${S}/><path d="M284,206 V70 h26" fill="none" stroke="#000" stroke-width="2.5"/>`
    + person({ head: [104, 42], neck: [104, 70], hip: [102, 130], back: [[130, 104], [188, 104]], front: [[128, 112], [196, 118]], legBack: [[94, 166], [88, 198]], legFront: [[110, 166], [112, 198]] }),
  gloves: `<path d="M44,190 V126 q-26,-20 -28,-36 q8,-12 20,2 l12,14 V42 q9,-14 18,0 V84 V32 q9,-14 18,0 V84 V38 q9,-14 18,0 V88 V54 q9,-14 18,0 V136 L108,190 Z" ${S}/><path d="M44,168 H112 M52,112 h50 M52,126 h50 M52,140 h50" stroke="#000" stroke-width="2.5"/>`
    + limb([[214, 26], [220, 112], [208, 204]], 46) + `<path d="M190,82 q30,-16 60,0 l2,54 q-32,18 -64,0 Z" ${S}/><path d="M202,94 q18,-10 36,0 l1,28 q-19,10 -38,0 Z" fill="#000"/><path d="M190,88 h-10 M250,88 h12 M188,130 h-10 M252,130 h10" stroke="#000" stroke-width="6"/>`,
  rotate: FLOOR + person({ head: [54, 56], neck: [54, 84], hip: [52, 138], front: [[74, 116], [98, 124]], legBack: [[46, 170], [42, 198]], legFront: [[60, 170], [62, 198]] })
    + person({ head: [266, 56], neck: [266, 84], hip: [268, 138], front: [[246, 116], [222, 124]], legBack: [[274, 170], [278, 198]], legFront: [[260, 170], [258, 198]], cap: -1 })
    + `<circle cx="160" cy="112" r="34" ${S}/><path d="M160,112 V90 M160,112 L174,120" stroke="#000" stroke-width="4" stroke-linecap="round"/><path d="M160,82 v5 M160,137 v5 M130,112 h5 M185,112 h5" stroke="#000" stroke-width="2.5"/>` + line([[96, 44], [128, 26], [186, 24]], 3.5, '#000') + arrow([186, 24], [222, 42]) + line([[222, 178], [190, 190], [134, 190]], 3.5, '#000') + arrow([134, 190], [100, 176]),
  stretch: FLOOR + person({ head: [62, 42], neck: [62, 70], hip: [60, 130], back: [[44, 40], [62, 12]], front: [[84, 42], [64, 12]], legBack: [[50, 166], [44, 198]], legFront: [[70, 166], [74, 198]] })
    + person({ head: [152, 48], neck: [158, 74], hip: [170, 130], front: [[140, 104], [168, 128]], legBack: [[164, 166], [158, 198]], legFront: [[178, 166], [180, 198]], cap: -1 })
    + `<path d="M300,206 V30" stroke="#000" stroke-width="4"/>` + person({ head: [252, 52], neck: [248, 78], hip: [232, 132], back: [[274, 84], [296, 74]], front: [[272, 94], [296, 88]], legBack: [[214, 166], [200, 198]], legFront: [[252, 162], [250, 198]] }),
};
export const FIGURE_SVG = Object.fromEntries((Object.keys(FIGURES) as FigureKey[]).map((k) => [k, wrap(DRAW[k])])) as Record<FigureKey, string>;
export const svgOf = (d: Drawing) => (d.figure ? FIGURE_SVG[d.figure] : d.svg ?? '');
export const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export const photoUrl = (file: string) => `/api/msk-files/${file}`;
/** 사진 한 장과 그 위의 표시. 사진 파일은 그대로 두고 동그라미와 이름만 겹쳐 그린다. */
export function photoSvg(photo: Pick<Photo, 'file' | 'w' | 'h' | 'marks'>): string {
  const { w, h } = photo;
  const unit = Math.min(w, h * 1.3) / 100;
  const [r, font] = [7 * unit, 5 * unit];
  const [tall, used] = [font * 1.5, [] as { left: number; top: number; width: number }[]];
  const circles = photo.marks.map(({ x, y }) => `<circle cx="${x * w}" cy="${y * h}" r="${r}" fill="#e11d1d" fill-opacity="0.22" stroke="#fff" stroke-width="${1.6 * unit}"/><circle cx="${x * w}" cy="${y * h}" r="${r}" fill="none" stroke="#e11d1d" stroke-width="${0.9 * unit}"/>`);
  // 이름표는 동그라미 옆에 붙이고, 앞의 이름표와 겹치면 아래로 내린다.
  const labels = photo.marks.map((m, i) => {
    const [x, y] = [m.x * w, m.y * h];
    const text = `${i + 1} ${PARTS[m.part]}`;
    const width = [...text].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.6), 0) * font + font * 0.9;
    const left = Math.min(w - width - unit, Math.max(unit, x + r * 1.15 + width > w ? x - r * 1.15 - width : x + r * 1.15));
    let top = Math.min(h - tall - unit, Math.max(unit, y - tall / 2));
    for (const o of used) if (left < o.left + o.width && o.left < left + width && Math.abs(top - o.top) < tall * 1.1) top = o.top + tall * 1.15;
    used.push({ left, top, width });
    return `<rect x="${left}" y="${top}" width="${width}" height="${tall}" rx="${unit}" fill="#e11d1d" stroke="#fff" stroke-width="${0.4 * unit}"/><text x="${left + width / 2}" y="${top + font * 1.12}" font-size="${font}" font-weight="700" text-anchor="middle" fill="#fff" font-family="Pretendard, 'Malgun Gothic', sans-serif">${e(text)}</text>`;
  });
  const marks = [...circles, ...labels].join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="작업 사진" preserveAspectRatio="xMidYMid meet"><image href="${photoUrl(photo.file)}" width="${w}" height="${h}"/>${marks}</svg>`;
}
