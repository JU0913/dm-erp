import type { CSSProperties } from 'react';
import { fitSize, PER_SHEET, rowText, type Column, type Request, type Vehicle } from '@/lib/parking';

// 스캔한 빈 양식(1648×2338점, A4)에서 잰 칸의 자리. 건물에서 양식을 바꾸면 여기를 고친다.
const [W, H] = [1648, 2338];
const MM = 210 / W;
const COLS: Record<'no' | Column, [number, number]> = { no: [142, 403], driver: [405, 578], shop: [580, 753], unit: [755, 928], model: [929, 1113], phone: [1115, 1299], mobile: [1301, 1566] };
const ROWS: [number, number][] = [[692, 739], [742, 792], [795, 845], [847, 898]];
const place = (x0: number, y0: number, x1: number, y1: number): CSSProperties => ({ position: 'absolute', left: `${(x0 / W) * 100}%`, top: `${(y0 / H) * 100}%`, width: `${((x1 - x0) / W) * 100}%`, height: `${((y1 - y0) / H) * 100}%` });
/** 종이 너비에 맞춘 글자 크기. 미리보기와 인쇄가 같은 모양이 된다. */
const size = (mm: number): CSSProperties => ({ fontSize: `${(mm / 210) * 100}cqw` });

function Text({ at, children, max = 4.6, center = false }: { at: [number, number, number, number]; children: string; max?: number; center?: boolean }) {
  if (!children) return null;
  const width = (at[2] - at[0]) * MM;
  return <span style={{ ...place(...at), ...size(fitSize(children, width, max)) }} className={`flex items-center whitespace-nowrap leading-none ${center ? 'justify-center' : ''}`}>{children}</span>;
}

export function ParkingSheet({ formId, request, vehicles, label }: { formId: string; request: Request; vehicles: Vehicle[]; label: string }) {
  const [y, m, d] = request.date ? request.date.split('-').map(Number) : [];
  return (
    <div role="img" aria-label={label} className="parking-sheet relative aspect-[210/297] w-full overflow-hidden bg-white font-medium text-black" style={{ containerType: 'inline-size' }}>
      {/* 로그인한 사람만 볼 수 있는 주소라 next/image로 다시 만들 수 없다. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/parking-form/${formId}`} alt="" className="absolute inset-0 size-full" />
      {request.kind !== 'none' && <span style={{ ...place(...(request.kind === 'regular' ? [108, 352, 158, 402] : [497, 352, 547, 402]) as [number, number, number, number]), ...size(6.4) }} className="flex items-center justify-center font-bold leading-none">✓</span>}
      <Text at={[418, 578, 1100, 620]}>{request.email}</Text>
      {vehicles.slice(0, PER_SHEET).map((v, i) => Object.entries(rowText(request, v, i)).map(([key, text]) => {
        const [x0, x1] = COLS[key as 'no' | Column];
        return <Text key={`${v.id}-${key}`} center max={key === 'no' ? 5 : 4.4} at={[x0, ROWS[i][0], x1, ROWS[i][1]]}>{text}</Text>;
      }))}
      {request.date && (
        // 양식에 인쇄된 연도가 지난해일 수 있어, 날짜 줄을 하얗게 덮고 다시 적는다.
        <span style={{ ...place(925, 1818, 1300, 1870), ...size(4.4) }} className="flex items-center gap-[2.2cqw] whitespace-nowrap bg-white pl-[0.6cqw] leading-none"><span>{y}.</span><span>{m}.</span><span>{d}.</span></span>
      )}
      <Text at={[1200, 1898, 1560, 1950]} max={5}>{request.belong}</Text>
      <Text at={[1200, 2018, 1460, 2074]} max={6}>{request.applicant}</Text>
    </div>
  );
}
