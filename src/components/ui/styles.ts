/** 창 높이를 꽉 채우는 화면. 머리글(3.5rem)과 위아래 여백(2.5rem), 탭을 뺀 높이다. 좁은 창에서는 아무 일도 하지 않는다. */
export const fitPage = 'fit:flex fit:h-[calc(100dvh-6rem-var(--tabs,0rem))] fit:flex-col';
export const card = 'rounded-2xl border border-stone-200 bg-white p-5';
export const input = 'min-h-10 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 text-sm';
export const primaryButton =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60';
export const secondaryButton =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 text-sm font-medium hover:bg-stone-50 disabled:opacity-60';
