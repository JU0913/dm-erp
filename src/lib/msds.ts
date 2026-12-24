/** 띄어쓰기와 기호를 빼고 견준다. 'N_Autoclear_HyPerform_HS_Fast_MSDS.pdf' → 'nautoclearhyperformhsfastmsds' */
const squash = (text: string) => text.toLowerCase().normalize('NFC').replace(/\.[a-z]{3,4}$/, '').replace(/[^a-z0-9가-힣]/g, '');
/** 파일 이름에 들어 있는 제품을 찾는다. 여러 개면 이름이 가장 긴 것이다. */
export function matchProduct(fileName: string, products: { id: string; title: string }[]): string | undefined {
  const name = squash(fileName);
  return products.map((p) => ({ id: p.id, key: squash(p.title) })).filter((p) => p.key.length >= 3 && name.includes(p.key)).sort((a, b) => b.key.length - a.key.length)[0]?.id;
}
/** 새 제품의 이름. 파일 이름에서 확장자와 'MSDS'를 뺀다. */
export const productName = (fileName: string) => fileName.replace(/\.[a-z]{3,4}$/i, '').replace(/[_]+/g, ' ').replace(/\b(msds|sds)\b/gi, '').replace(/물질안전보건자료/g, '').replace(/\s+/g, ' ').trim().slice(0, 200) || '이름 없는 제품';
