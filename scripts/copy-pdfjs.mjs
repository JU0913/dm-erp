// PDF를 화면에 그리는 데 필요한 글꼴·해독기 파일을 public에 복사한다. npm install 뒤에 자동으로 실행된다.
import { cp, mkdir, rm } from 'node:fs/promises';

const target = 'public/pdfjs';
await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
for (const part of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) await cp(`node_modules/pdfjs-dist/${part}`, `${target}/${part}`, { recursive: true });
await cp('node_modules/pdfjs-dist/build/pdf.worker.min.mjs', `${target}/pdf.worker.min.mjs`);
