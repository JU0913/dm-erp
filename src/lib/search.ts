import type { SearchHit } from '@/config/search';

export const MAX_QUERY = 50;
const squash = (text: string) => text.toLowerCase().replace(/\s+/g, '');
export const searchTokens = (query: string) => query.slice(0, MAX_QUERY).toLowerCase().split(/\s+/).filter(Boolean);

/**
 * 띄어 쓴 낱말이 모두 들어 있는 것만 고른다. '김 연차'면 둘 다 있어야 한다.
 * 이름이 똑같은 것 → 이름이 그 말로 시작 → 이름에 들어 있음 → 관련 낱말에만 있음 순서이고, 같으면 원래 순서를 지킨다.
 */
export function matchHits(hits: SearchHit[], query: string, limit: number): SearchHit[] {
  const tokens = searchTokens(query);
  if (!tokens.length) return [];
  const whole = squash(query);
  return hits.flatMap((hit, index) => {
    const label = squash(hit.label);
    const all = squash(`${hit.label} ${hit.sub ?? ''} ${hit.words ?? ''}`);
    if (!tokens.every((t) => all.includes(t))) return [];
    const rank = label === whole ? 0 : label.startsWith(whole) ? 1 : tokens.every((t) => label.includes(t)) ? 2 : 3;
    return [{ hit, rank, index }];
  }).sort((a, b) => a.rank - b.rank || a.index - b.index).slice(0, limit).map(({ hit }) => hit);
}

/** LIKE에서 특별한 뜻이 있는 글자를 그대로 찾게 한다. */
export const likePattern = (token: string) => `%${token.replace(/[\\%_]/g, '\\$&')}%`;
