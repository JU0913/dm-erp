"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import type { FormState } from "@/lib/actions/corp";

/** 서버 액션 결과를 알림으로 보여 준다 */
export function useFormToast(state: FormState, onOk?: () => void) {
  useEffect(() => {
    if (!state) return;
    if (state.error) toast.error(state.error);
    else if (state.ok) {
      toast.success(state.message ?? "저장했습니다.");
      onOk?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
}
