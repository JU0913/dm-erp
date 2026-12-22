import type { Role } from "@/lib/auth";

export interface MenuItem {
  label: string;
  /** 구현된 메뉴만 href 를 가진다. 없으면 '준비중' */
  href?: string;
  /** 이 역할 중 하나가 있어야 보인다 (없으면 모두) */
  roles?: Role[];
  /** 구축 예정 주차 (준비중 안내용) */
  week?: string;
}

export interface MenuGroup {
  no: number;
  label: string;
  icon: string; // lucide 아이콘 이름
  items: MenuItem[];
}

export const TOP_MENU: (MenuItem & { icon: string })[] = [
  { label: "홈", href: "/", icon: "house" },
  { label: "할 일", icon: "list-checks", week: "5주차" },
  { label: "일정", icon: "calendar", week: "8주차" },
  { label: "문서함", href: "/documents", icon: "folder-open" },
];

const soon = (label: string, week: string): MenuItem => ({ label, week });

export const MENU_GROUPS: MenuGroup[] = [
  { no: 1, label: "경영관리", icon: "chart-no-axes-combined", items: ["경영현황", "사업계획", "경영보고", "업무분장"].map((l) => soon(l, "7주차")) },
  {
    no: 2, label: "법인관리", icon: "landmark",
    items: [{ label: "법인정보", href: "/corp/profile" }, ...["주주", "임원", "정관", "등기", "주주총회"].map((l) => soon(l, "9주차 이후"))],
  },
  { no: 3, label: "회계재무", icon: "wallet", items: ["매입", "매출", "지출", "자금", "세금", "결산", "고정비"].map((l) => soon(l, "6주차")) },
  { no: 4, label: "인사급여", icon: "users", items: ["직원", "입퇴사", "근로계약", "근태", "연차", "급여", "퇴직금"].map((l) => soon(l, l === "직원" || l === "근로계약" ? "2주차" : "9주차 이후")) },
  { no: 5, label: "계약법률", icon: "scale", items: ["계약서", "임대차", "분쟁", "소송", "법률자문"].map((l) => soon(l, "9주차 이후")) },
  {
    no: 6, label: "사업관리", icon: "building-2",
    items: [soon("사업자등록", "9주차 이후"), soon("인허가", "9주차 이후"), { label: "사업장 이전", href: "/business/sites" }, soon("신축", "9주차 이후")],
  },
  { no: 7, label: "자동차정비사업", icon: "wrench", items: ["정비업 등록", "정비책임자", "기술인력", "정도검사"].map((l) => soon(l, "5주차")) },
  { no: 8, label: "안전보건관리", icon: "hard-hat", items: ["위험성평가", "TBM", "산업재해", "건강진단", "안전점검"].map((l) => soon(l, "3주차")) },
  { no: 9, label: "교육관리", icon: "graduation-cap", items: ["법정의무교육", "신규교육", "정기교육", "특별교육"].map((l) => soon(l, "4주차")) },
  { no: 10, label: "환경관리", icon: "leaf", items: ["대기배출시설", "자가측정", "환경기술인", "폐기물"].map((l) => soon(l, "5주차")) },
  { no: 11, label: "시설장비관리", icon: "forklift", items: ["리프트", "지게차", "압력용기", "도장부스", "소방", "전기"].map((l) => soon(l, "5주차")) },
  { no: 12, label: "거래처관리", icon: "handshake", items: ["거래업체", "담당자", "명함", "계약", "연락처"].map((l) => soon(l, l === "명함" ? "8주차" : "2주차")) },
  { no: 13, label: "고객관리", icon: "contact", items: ["고객정보", "고객문의", "민원", "재방문관리"].map((l) => soon(l, "7주차")) },
  {
    no: 14, label: "총무관리", icon: "archive",
    items: [...["비품", "소모품", "주차등록", "우편"].map((l) => soon(l, "9주차 이후")), { label: "공문", href: "/general/letters" }],
  },
  { no: 15, label: "회사홍보", icon: "megaphone", items: ["홈페이지", "블로그", "SNS", "브랜드", "광고"].map((l) => soon(l, "9주차 이후")) },
];

export const SETTINGS_MENU: MenuItem = { label: "설정", href: "/settings" };

/** 준비중 메뉴의 주소 */
export function soonHref(group: string, item: string) {
  return `/soon?m=${encodeURIComponent(`${group}/${item}`)}`;
}
