export type ActionState = { ok: boolean; message: string; confirmReplace?: boolean } | null;
export const fail = (message: string): ActionState => ({ ok: false, message });
export const SAVE_FAILED = '저장하지 못했습니다. 다시 시도해 주세요.';
export const NO_PERMISSION = '권한이 없습니다. 관리자만 바꿀 수 있습니다.';
