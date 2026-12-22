"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

function safeNext(v: string | null) {
  return v && v.startsWith("/") && !v.startsWith("//") ? v : "/";
}

export function LoginForm({ googleEnabled }: { googleEnabled: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"password" | "link">("password");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "info"; text: string } | null>(
    params.get("error") ? { type: "error", text: "로그인에 실패했습니다. 다시 시도하세요." } : null,
  );

  const callbackUrl = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setMessage(null);
    const supabase = createClient();
    if (mode === "password") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setMessage({ type: "error", text: "이메일 또는 비밀번호가 맞지 않습니다." });
        setPending(false);
        return;
      }
      router.replace(next);
      router.refresh();
    } else {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: callbackUrl(), shouldCreateUser: true },
      });
      setPending(false);
      setMessage(
        error
          ? { type: "error", text: "메일을 보내지 못했습니다. 잠시 후 다시 시도하세요." }
          : { type: "info", text: "로그인 링크를 메일로 보냈습니다. 메일함을 확인하세요." },
      );
    }
  }

  async function google() {
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: callbackUrl() } });
  }

  return (
    <div className="space-y-4">
      {googleEnabled && (
        <>
          <Button type="button" variant="outline" className="w-full" onClick={google}>
            <span className="font-bold text-[#4285F4]">G</span> Google Workspace 계정으로 로그인
          </Button>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> 또는 <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}
      <form onSubmit={onSubmit} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="email">회사 이메일</Label>
          <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        {mode === "password" && (
          <div className="space-y-1.5">
            <Label htmlFor="password">비밀번호</Label>
            <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
        )}
        {message && (
          <p role={message.type === "error" ? "alert" : "status"} className={message.type === "error" ? "text-sm text-destructive" : "text-sm text-emerald-700"}>
            {message.text}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={pending}>
          {mode === "password" ? "로그인" : <><Mail /> 로그인 링크 받기</>}
        </Button>
      </form>
      <button
        type="button"
        className="w-full text-center text-xs text-muted-foreground underline-offset-2 hover:underline"
        onClick={() => { setMode(mode === "password" ? "link" : "password"); setMessage(null); }}
      >
        {mode === "password" ? "비밀번호 없이 메일 링크로 로그인" : "비밀번호로 로그인"}
      </button>
    </div>
  );
}
