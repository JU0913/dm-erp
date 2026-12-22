export type FieldDef = {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'email' | 'textarea' | 'select';
  options?: readonly string[];
  required?: boolean;
  max?: number;
  hint?: string;
  /** 비어 있으면 화면에 '입력 필요'로 표시한다. 증명서·공문 발행에 필요한 값이다. */
  essential?: boolean;
};

export type CompanyProfile = {
  id: string; effective_from: string; legal_name: string; trade_name: string; english_name: string; corp_type: string;
  biz_no: string; corp_reg_no: string; ceo_name: string; biz_type: string; biz_item: string; capital: number | null;
  founded_year: number | null; phone: string; fax: string; email: string; hq_address: string;
};
export type BankAccount = {
  id: string; purpose: string; effective_from: string; ended_on: string | null; bank_name: string; account_no: string; holder: string;
};
export type BrandAsset = {
  id: string; effective_from: string; primary_color: string; logo_file_id: string | null; seal_file_id: string | null;
};
export type Site = {
  id: string; name: string; kind: string | null; address: string; address_detail: string; phone: string;
  status: '이전' | '운영' | '예정'; opened_on: string | null; closed_on: string | null; note: string; sort: number;
};

export const COMPANY_FIELDS: FieldDef[] = [
  { key: 'legal_name', label: '법인명', required: true, max: 100, essential: true },
  { key: 'ceo_name', label: '대표자', max: 50, essential: true },
  { key: 'biz_no', label: '사업자등록번호', hint: '숫자 10자리', essential: true },
  { key: 'corp_reg_no', label: '법인등록번호', hint: '숫자 13자리' },
  { key: 'hq_address', label: '본점 주소', max: 200, essential: true },
  { key: 'phone', label: '전화', max: 30, essential: true },
  { key: 'fax', label: '팩스', max: 30 },
  { key: 'email', label: '이메일', type: 'email', max: 100 },
  { key: 'trade_name', label: '상호(법인명과 다를 때)', max: 100 },
  { key: 'english_name', label: '영문명', max: 100 },
  { key: 'corp_type', label: '법인 형태', max: 50 },
  { key: 'biz_type', label: '업태', max: 100 },
  { key: 'biz_item', label: '종목', max: 100 },
  { key: 'capital', label: '자본금(원)', type: 'number' },
  { key: 'founded_year', label: '개업 연도', type: 'number' },
];

export const BANK_FIELDS: FieldDef[] = [
  { key: 'purpose', label: '용도', required: true, max: 50, hint: '예: 대금 수령' },
  { key: 'bank_name', label: '은행', required: true, max: 50 },
  { key: 'account_no', label: '계좌번호', required: true, max: 30, hint: '숫자와 - 만' },
  { key: 'holder', label: '예금주', required: true, max: 100 },
];

export const SITE_FIELDS: FieldDef[] = [
  { key: 'name', label: '이름', required: true, max: 100 },
  { key: 'status', label: '상태', type: 'select', options: ['운영', '예정', '이전'], required: true },
  { key: 'kind', label: '구분', type: 'select', options: ['본점', '사업소', '공장'] },
  { key: 'address', label: '주소', max: 200 },
  { key: 'address_detail', label: '상세주소', max: 200, essential: true },
  { key: 'phone', label: '전화', max: 30 },
  { key: 'opened_on', label: '개설일', type: 'date' },
  { key: 'closed_on', label: '폐쇄일', type: 'date' },
  { key: 'note', label: '메모', type: 'textarea', max: 500 },
];

const digits = (value: string) => value.replace(/\D/g, '');

/** 사업자등록번호 검증 숫자 확인. 한 자리만 틀려도 걸러진다. */
export function isValidBizNo(value: string): boolean {
  const d = digits(value).split('').map(Number);
  if (d.length !== 10) return false;
  const sum = [1, 3, 7, 1, 3, 7, 1, 3, 5].reduce((acc, w, i) => acc + w * d[i], 0) + Math.floor((d[8] * 5) / 10);
  return (10 - (sum % 10)) % 10 === d[9];
}

export const formatBizNo = (v: string) => digits(v).replace(/^(\d{3})(\d{2})(\d{5})$/, '$1-$2-$3');
export const formatCorpNo = (v: string) => digits(v).replace(/^(\d{6})(\d{7})$/, '$1-$2');

export function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

type Values = Record<string, string | number | null>;

/** 폼 값을 필드 정의에 맞춰 읽는다. 문제가 있으면 첫 오류 문구를 돌려준다. */
export function readFields(form: FormData, fields: FieldDef[]): { values: Values; error?: string } {
  const values: Values = {};
  for (const { key, label, type = 'text', options, required, max } of fields) {
    const raw = String(form.get(key) ?? '').trim();
    if (required && !raw) return { values, error: `${label}을(를) 입력해 주세요.` };
    if (max && raw.length > max) return { values, error: `${label}은(는) ${max}자까지 쓸 수 있습니다.` };
    if (type === 'number') {
      const number = raw.replaceAll(',', '');
      if (number && !/^\d{1,15}$/.test(number)) return { values, error: `${label}은(는) 숫자로 입력해 주세요.` };
      values[key] = number ? Number(number) : null;
    } else if (type === 'date') {
      if (raw && !isDate(raw)) return { values, error: `${label} 날짜를 확인해 주세요.` };
      values[key] = raw || null;
    } else if (type === 'select') {
      if (raw && !options?.includes(raw)) return { values, error: `${label}을(를) 다시 선택해 주세요.` };
      values[key] = raw || null;
    } else {
      values[key] = raw;
    }
  }
  return { values };
}

export function readCompany(form: FormData): { values: Values; error?: string } {
  const result = readFields(form, COMPANY_FIELDS);
  if (result.error) return result;
  const { biz_no, corp_reg_no, founded_year } = result.values;
  if (biz_no && !isValidBizNo(String(biz_no))) return { ...result, error: '사업자등록번호가 올바르지 않습니다. 숫자를 다시 확인해 주세요.' };
  if (corp_reg_no && digits(String(corp_reg_no)).length !== 13) return { ...result, error: '법인등록번호는 숫자 13자리입니다.' };
  if (founded_year !== null && (Number(founded_year) < 1900 || Number(founded_year) > 2100)) return { ...result, error: '개업 연도는 네 자리로 입력해 주세요.' };
  return { values: { ...result.values, biz_no: formatBizNo(String(biz_no)), corp_reg_no: formatCorpNo(String(corp_reg_no)) } };
}
