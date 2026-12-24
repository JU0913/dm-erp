// AI 키를 이 PC의 .env.local에 넣는다. DM_ERP_ai_key.bat을 더블클릭하면 실행된다.
// 키는 화면에 다시 보여주지 않고, GitHub에도 올라가지 않는다(.gitignore).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';

const FILE = '.env.local';
const API = 'https://api.anthropic.com/v1/models?limit=1';

async function main() {
  if (!existsSync(FILE)) throw new Error('.env.local 파일이 없습니다. DM_ERP_start로 ERP를 먼저 한 번 켜 주세요.');
  const text = readFileSync(FILE, 'utf8');
  if (/^ERP_AI_KEY=./m.test(text)) console.log('이미 넣은 키가 있습니다. 새로 넣으면 바뀝니다. 그만두려면 이 창을 X로 닫으세요.');
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const key = (await ask.question('\nClaude Console에서 복사한 키를 붙여 넣고 Enter를 누르세요.\n(이 창에서 마우스 오른쪽 단추를 누르면 붙여 넣어집니다)\n\n키: ')).trim();
  ask.close();
  console.clear();
  if (!/^sk-ant-[\w-]{20,}$/.test(key)) throw new Error('키 모양이 아닙니다. sk-ant- 로 시작하는 글자를 모두 복사했는지 확인하고 다시 실행하세요.');
  const response = await fetch(API, { headers: { 'x-api-key': key, 'anthropic-version': '2026-10-21' } }).catch(() => { throw new Error('인터넷에 연결하지 못했습니다. 연결을 확인하고 다시 실행하세요.'); });
  if (response.status === 401) throw new Error('맞지 않는 키입니다. Claude Console에서 키를 새로 만들어 다시 실행하세요.');
  if (!response.ok) throw new Error(`키를 확인하지 못했습니다(${response.status}). 잠시 뒤에 다시 실행하세요.`);
  const rest = text.split(/\r?\n/).filter((line) => !line.startsWith('ERP_AI_KEY=')).join('\n').trimEnd();
  writeFileSync(FILE, `${rest}\nERP_AI_KEY=${key}\n`);
  console.log('AI 키를 넣었습니다.\n\n이제 ERP의 검은 창을 X로 닫고 DM_ERP_start를 다시 두 번 클릭하면 AI 단추가 켜집니다.');
}
try { await main(); } catch (error) { console.error(`\n[멈춤] ${error.message}`); process.exitCode = 1; }
