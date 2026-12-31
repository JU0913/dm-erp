// PDF를 화면에 그리고 사진의 글자를 읽는 데 필요한 파일을 public에 복사한다. npm install 뒤에 자동으로 실행된다.
import { cp, mkdir, readdir, rm } from 'node:fs/promises';

const target = 'public/pdfjs';
await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
for (const part of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) await cp(`node_modules/pdfjs-dist/${part}`, `${target}/${part}`, { recursive: true });
await cp('node_modules/pdfjs-dist/build/pdf.worker.min.mjs', `${target}/pdf.worker.min.mjs`);

// 사진과 스캔에서 글자를 읽는 엔진(한국어). 인터넷에서 받지 않고 이 PC 안에서만 돈다.
const reader = 'public/ocr';
await rm(reader, { recursive: true, force: true });
await mkdir(reader, { recursive: true });
await cp('node_modules/tesseract.js/dist/worker.min.js', `${reader}/worker.min.js`);
await cp('node_modules/@tesseract.js-data/kor/4.0.0_best_int/kor.traineddata.gz', `${reader}/kor.traineddata.gz`);
for (const name of await readdir('node_modules/tesseract.js-core')) if (/-lstm\.wasm\.js$/.test(name)) await cp(`node_modules/tesseract.js-core/${name}`, `${reader}/${name}`);
