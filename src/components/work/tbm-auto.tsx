'use client';

import { useEffect } from 'react';
import { autoTbm } from '@/app/(app)/work/tbm-actions';

/** 화면을 열면 이번 주와 다음 주의 빈 날에 TBM 주제를 한 번 채운다. 넣은 것이 있으면 화면이 저절로 새로 고쳐진다. */
export function TbmAuto() {
  useEffect(() => { autoTbm().catch(() => undefined); }, []);
  return null;
}
