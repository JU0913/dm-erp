import writeExcelFile from 'write-excel-file/node';
import { requireUser } from '@/lib/auth';
import { SHEET_HEADERS } from '@/lib/employees';

export async function GET() {
  if ((await requireUser()).role !== 'admin') return new Response('권한이 없습니다.', { status: 403 });
  const file = await writeExcelFile([SHEET_HEADERS.map((value) => ({ value, fontWeight: 'bold' as const }))], {
    columns: SHEET_HEADERS.map((h) => ({ width: h === '주소' || h === '비고' ? 40 : 14 })),
    sheet: '직원',
  }).toBuffer();
  return new Response(new Uint8Array(file), {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="employees.xlsx"; filename*=UTF-8''${encodeURIComponent('직원등록양식.xlsx')}`,
    },
  });
}
