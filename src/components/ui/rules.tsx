import { CHECKED_ON, type Rule } from '@/config/rules';

/** 그 화면의 일을 할 때 지켜야 할 법정 기준. 자주 쓰는 화면에서는 접어 두고 눌러서 본다. */
export function Rules({ rules, open = false }: { rules?: Rule[]; open?: boolean }) {
  if (!rules?.length) return null;
  return (
    <details open={open} className="!grow-0 rounded-2xl border border-orange-200 bg-orange-50 px-4 text-sm text-stone-800">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">지켜야 할 점 {rules.length}가지</summary>
      <ul className="list-disc space-y-2 pb-2 pl-5">
        {rules.map((r) => <li key={r.text}>{r.text}{r.law && <span className="block text-xs text-stone-500">{r.law}</span>}</li>)}
      </ul>
      <p className="pb-3 text-xs text-stone-500">{CHECKED_ON} 확인. 법은 바뀔 수 있으니 중요한 결정 전에는 노무사나 담당 기관에 확인하세요.</p>
    </details>
  );
}
