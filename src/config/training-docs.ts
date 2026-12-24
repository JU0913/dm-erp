// 교육마다 필요한 서류와 증빙. 2026-12-24 사용자가 정한 방식이다.
export const FILE_KINDS = ['교육자료', '사진', '서명본', '수료증', '발송내역', '실시확인서', '기타'] as const;
export type FileKind = (typeof FILE_KINDS)[number];
/** 한 번의 교육에 붙이는 증빙. 교육자료만 교육 종류에 붙는다. */
export type ProofKind = Exclude<FileKind, '교육자료'>;
export const FORMS = { log: '교육일지·서명부', poster: '게시할 교육자료', request: '위탁교육 요청서', confirm: '교육 실시확인서', photo: '사진첨부' } as const;
export type FormKey = keyof typeof FORMS;
export const isForm = (v: string): v is FormKey => Object.hasOwn(FORMS, v);

export type CourseDocs = {
  /** 한꺼번에 인쇄할 서류. 적힌 순서대로 나온다. */
  forms: FormKey[];
  /** 있어야 끝난 것으로 보는 증빙. */
  proofs: ProofKind[];
  /** 자료를 나눠 주거나 게시하는 것으로 정한 교육. 기록할 칸이 줄어든다. */
  handout?: { day: string; place: string; people: string };
  steps: string[];
  note?: { text: string; href?: string; label?: string };
};
const USUAL: CourseDocs = { forms: ['log', 'photo'], proofs: ['사진', '서명본'], steps: ['서류를 한번에 인쇄합니다.', '교육하고 서명을 받습니다.', '실시함으로 기록하고 사진과 서명본을 올립니다.'] };
const OUTSIDE: CourseDocs = { forms: ['log', 'photo'], proofs: ['수료증'], steps: ['교육 기관에 신청합니다.', '교육을 받습니다.', '실시함으로 기록하고 수료증을 올립니다.'] };
const SPECIAL: Record<string, CourseDocs> = {
  supervisor: OUTSIDE,
  env: OUTSIDE,
  disability: {
    forms: ['poster', 'photo'], proofs: ['사진'], handout: { day: '게시한 날', place: '게시한 곳', people: '교육 대상' },
    steps: ['게시할 자료 2장을 인쇄해 게시판에 붙입니다.', '붙인 모습을 사진으로 찍어 올립니다.', '사진첨부 양식을 인쇄해 보관합니다. 일지와 서명은 필요 없습니다.'],
    note: { text: '게시로 인정되는 것은 고용노동부가 보급한 자료입니다(시행령 제5조의2 제6항). 여기서 만드는 자료는 직접 쓴 것이라, 장애인고용공단의 자료를 받아 함께 게시해야 안전합니다.', href: 'https://edu.kead.or.kr', label: '공단 자료 받으러 가기' },
  },
  pension: {
    forms: ['request', 'confirm'], proofs: ['발송내역', '실시확인서'], handout: { day: '자료를 보낸 날', place: '보낸 방법', people: '받은 사람' },
    steps: ['위탁교육 요청서를 인쇄해 연금사업자에게 보냅니다.', '연금사업자가 가입자에게 자료를 보냅니다.', '발송내역과 실시확인서를 받아 올립니다.'],
  },
};
export const docsOf = (code: string): CourseDocs => SPECIAL[code] ?? USUAL;
export const PROOF_KINDS = FILE_KINDS.filter((k): k is ProofKind => k !== '교육자료');
export const isProof = (v: unknown): v is ProofKind => (PROOF_KINDS as unknown[]).includes(v);
/** 아직 올리지 않은 증빙. */
export const missingProofs = (code: string, files: { kind: FileKind }[]) => docsOf(code).proofs.filter((k) => !files.some((f) => f.kind === k));
