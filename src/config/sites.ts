// 그 메뉴의 일을 하러 들어가는 공식 사이트. 2026-12-28 확인. 로그인은 각 사이트에서 직접 한다.
import type { RegisterKey } from '@/config/registers';

export type Site = { href: string; label: string; what: string };
export const law = (name: string, article = '') => `https://www.law.go.kr/법령/${name}${article ? `/${article}` : ''}`;
const HOMETAX: Site = { href: 'https://www.hometax.go.kr', label: '홈택스', what: '부가가치세·원천세·법인세, 세금계산서' };
const LABOR: Site = { href: 'https://labor.moel.go.kr', label: '고용노동부 노동포털', what: '취업규칙 신고, 산업재해조사표 제출' };
const COMWEL: Site = { href: 'https://total.comwel.or.kr', label: '고용·산재보험 토탈서비스', what: '고용·산재보험 신고, 산재 신청 확인' };
const KOSHA: Site = { href: 'https://portal.kosha.or.kr', label: '산업안전포털', what: '안전보건 자료, 위험성평가 도움' };
const CAR: Site = { href: 'https://biz.ecar.go.kr', label: '자동차민원 사업자포털', what: '정비 이력 보내기' };

export const INSURANCE_SITE: Site = { href: 'https://www.4insure.or.kr', label: '4대사회보험 정보연계센터', what: '입사·퇴사 신고, 가입자명부 떼기' };

export const SITES: Partial<Record<RegisterKey | 'accidents' | 'corp-papers', Site[]>> = {
  'corp-papers': [{ href: 'https://www.iros.go.kr', label: '인터넷등기소', what: '법인등기부등본 떼기' }, { ...HOMETAX, what: '사업자등록증명 떼기' }, { href: 'https://www.gov.kr', label: '정부24', what: '각종 증명서 떼기' }],
  'registry-changes': [{ href: 'https://www.iros.go.kr', label: '인터넷등기소', what: '등기 신청과 열람' }],
  insurance: [INSURANCE_SITE, COMWEL, { href: 'https://edi.nhis.or.kr', label: '건강보험 EDI', what: '건강보험 신고' }],
  taxes: [HOMETAX, { href: 'https://etax.seoul.go.kr', label: '서울시 이택스', what: '지방소득세·주민세' }],
  sales: [{ ...HOMETAX, what: '세금계산서 발행과 조회' }],
  accidents: [COMWEL, LABOR],
  'risk-rules': [KOSHA, { href: 'https://www.law.go.kr/행정규칙/사업장위험성평가에관한지침', label: '위험성평가 지침', what: '지침 전문' }],
  'risk-assessments': [KOSHA],
  tbm: [KOSHA],
  msds: [{ href: 'https://msds.kosha.or.kr', label: '화학물질정보(안전보건공단)', what: '성분별 위험 찾기. 제품 MSDS는 제조사에서 받습니다' }],
  greenlink: [{ href: 'https://www.greenlink.or.kr', label: '그린링크', what: 'IoT 측정 자료 보기' }],
  waste: [{ href: 'https://www.allbaro.or.kr', label: '올바로시스템', what: '폐기물 인계서' }],
  'repair-changes': [CAR, { href: 'https://www.gov.kr', label: '정부24', what: '등록·변경 신청' }],
  technicians: [CAR],
};
