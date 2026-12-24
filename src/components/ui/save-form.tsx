'use client';

import { startTransition, useActionState, useRef, type ReactNode } from 'react';
import type { ActionState } from '@/lib/action-state';
import { primaryButton, secondaryButton } from './styles';
import { useDraft } from './use-draft';

type Action = (prev: ActionState, form: FormData) => Promise<ActionState>;

/**
 * 저장 폼. 오류가 나도 입력한 값이 지워지지 않도록 action 대신 onSubmit으로 보낸다.
 * 적다가 다른 화면에 다녀와도 내용이 남는다(use-draft).
 * 같은 시행일 기록이 있으면 서버가 confirmReplace로 되묻고, 사용자가 체크해야 대체한다.
 */
export function SaveForm({ action, submitLabel, sticky = false, clear = false, compact = false, children }: {
  action: Action; submitLabel: string; children: ReactNode;
  /** 긴 폼에서 저장 단추를 화면 아래에 붙여 둔다. card 안에서만 쓴다. */
  sticky?: boolean;
  /** 저장한 뒤 같은 화면에 남아 이어서 적는 폼은 칸을 비운다. */
  clear?: boolean;
  /** 카드에 넣는 짧은 폼. 두 칸씩 놓고 단추도 한 칸을 쓴다. */
  compact?: boolean;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const draft = useDraft(ref, submitLabel);
  const [state, dispatch, pending] = useActionState(async (prev: ActionState, data: FormData) => {
    try {
      const result = await action(prev, data);
      if (result && !result.ok) draft.onFail();
      else if (result && clear) ref.current?.reset();
      return result;
    } catch (error) {
      // 저장한 뒤 다른 화면으로 보내는 것은 오류가 아니다.
      if (!String((error as { digest?: unknown })?.digest ?? '').startsWith('NEXT_REDIRECT')) draft.onFail();
      throw error;
    }
  }, null);
  return (
    <form
      ref={ref}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        draft.onSend();
        startTransition(() => dispatch(data));
      }}
      className={compact ? 'grid grid-cols-2 gap-2' : 'space-y-4'}
    >
      {draft.restored && (
        <p role="status" className="col-span-full flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-1.5 text-sm text-amber-900">
          적다가 만 내용을 불러왔습니다.<button type="button" onClick={draft.discard} className="min-h-9 font-medium underline">지우고 처음부터</button>
        </p>
      )}
      {children}
      <div className={sticky ? 'sticky bottom-14 z-10 -mx-5 -mb-5 space-y-3 rounded-b-2xl border-t border-stone-200 bg-white px-5 py-3 lg:bottom-0 fit:-bottom-5 fit:py-2.5' : compact ? 'contents' : 'space-y-4'}>
        {state && <p role={state.ok ? 'status' : 'alert'} className={`col-span-full whitespace-pre-line text-sm ${state.ok ? 'text-green-700' : 'text-red-700'}`}>{state.message}</p>}
        {state?.confirmReplace && (
          <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
            <input type="checkbox" name="replace" value="yes" className="size-5 accent-orange-600" /> 기존 기록을 취소하고 이 내용으로 대체
          </label>
        )}
        <button disabled={pending} className={primaryButton}>{pending ? '저장 중…' : submitLabel}</button>
      </div>
    </form>
  );
}

const TONE = {
  primary: primaryButton,
  secondary: secondaryButton,
  danger: 'min-h-10 rounded-xl border border-red-200 px-4 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60',
};

export function ConfirmButton({ action, id, label, question, tone = 'danger' }: {
  action: Action; id: string; label: string; question?: string; tone?: keyof typeof TONE;
}) {
  const [state, dispatch, pending] = useActionState(action, null);
  return (
    <form action={dispatch} onSubmit={(e) => { if (question && !confirm(question)) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <button disabled={pending} className={TONE[tone]}>{pending ? '처리 중…' : label}</button>
      {state?.message && <p role={state.ok ? 'status' : 'alert'} className={`mt-2 text-sm ${state.ok ? 'text-green-700' : 'text-red-700'}`}>{state.message}</p>}
    </form>
  );
}
