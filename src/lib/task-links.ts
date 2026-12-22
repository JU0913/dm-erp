// 직접 적은 할 일에 연결할 수 있는 화면. 만들어진 메뉴와 문서 양식만 고를 수 있다.
import { allMenuItems } from '@/config/menu';

export type TaskLink = { href: string; label: string };
const SCREENS: TaskLink[] = allMenuItems.filter((m) => m.status === 'ready' && !['home', 'tasks'].includes(m.id) && !m.href.includes('?')).map(({ href, label }) => ({ href, label }));
const TEMPLATE = '/documents/new?template=';

export const taskLinks = (templates: { key: string; name: string }[]) => ({
  screens: SCREENS, documents: templates.map((t) => ({ href: `${TEMPLATE}${t.key}`, label: `${t.name} 작성` })),
});
export const isTaskLink = (href: string) => SCREENS.some((s) => s.href === href) || (href.startsWith(TEMPLATE) && /^[a-z_0-9]{1,50}$/.test(href.slice(TEMPLATE.length)));
