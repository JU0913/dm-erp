"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { A4Frame } from "@/components/documents/a4-frame";
import { buildDocumentHtml } from "@/lib/doc-engine/document";
import { CONTEXT_PATHS } from "@/lib/doc-engine/context";
import { publishTemplateVersion, setTemplateStatus } from "@/lib/actions/templates";

export function TemplateEditor({
  templateId, name, status, body, fields, css, sampleCtx,
}: {
  templateId: string; name: string; status: "ready" | "soon"; body: string; fields: string; css: string; sampleCtx: Record<string, unknown>;
}) {
  const router = useRouter();
  const [b, setB] = useState(body);
  const [f, setF] = useState(fields);
  const [c, setC] = useState(css);
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const dirty = b !== body || f !== fields || c !== css;

  const preview = useMemo(() => {
    try {
      return buildDocumentHtml({ body: b, css: c, ctx: { ...sampleCtx, input: {}, doc: { issued_on: sampleCtx.on } }, fontBase: "", preview: true, stamp: "draft" });
    } catch (e) {
      return `<p style="color:#dc2626;padding:20px">양식 오류: ${String(e instanceof Error ? e.message : e).replace(/</g, "&lt;")}</p>`;
    }
  }, [b, c, sampleCtx]);

  const save = () =>
    start(async () => {
      const r = await publishTemplateVersion(templateId, b, f, c);
      if (!r.ok) { setErrors(r.errors); toast.error("저장하지 못했습니다."); return; }
      setErrors([]);
      toast.success(`v${r.version}로 게시했습니다. 이전 버전으로 발행한 문서는 그대로입니다.`);
      router.refresh();
    });

  const toggle = () =>
    start(async () => {
      const r = await setTemplateStatus(templateId, status === "ready" ? "soon" : "ready");
      if (!r.ok) toast.error(r.error);
      else router.refresh();
    });

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button onClick={save} disabled={pending || !dirty}>새 버전으로 게시</Button>
          <Button variant="outline" onClick={toggle} disabled={pending}>
            {status === "ready" ? "준비중으로 숨기기" : "사용 가능으로 열기"}
          </Button>
        </div>
        {errors.length > 0 && (
          <ul className="list-disc rounded-xl border border-destructive/30 bg-red-50 p-3 pl-7 text-sm text-destructive">
            {errors.map((e) => <li key={e}>{e}</li>)}
          </ul>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="t-body">본문 HTML</Label>
          <Textarea id="t-body" value={b} onChange={(e) => setB(e.target.value)} rows={18} className="font-mono text-xs" spellCheck={false} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="t-fields">입력 항목 (JSON)</Label>
          <Textarea id="t-fields" value={f} onChange={(e) => setF(e.target.value)} rows={10} className="font-mono text-xs" spellCheck={false} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="t-css">인쇄 CSS</Label>
          <Textarea id="t-css" value={c} onChange={(e) => setC(e.target.value)} rows={8} className="font-mono text-xs" spellCheck={false} />
        </div>
        <Card>
          <CardHeader><CardTitle>쓸 수 있는 자리표시자</CardTitle></CardHeader>
          <CardContent>
            <ul className="grid gap-1 text-xs sm:grid-cols-2">
              {Object.entries(CONTEXT_PATHS).map(([p, l]) => (
                <li key={p}><code className="rounded bg-muted px-1">{`{{${p}}}`}</code> {l}</li>
              ))}
              <li className="sm:col-span-2"><code className="rounded bg-muted px-1">{"{{input.<key>}}"}</code> 입력 항목 · 필터: date, date_dot, won, number, nl2br · 블록: #if / else / #unless / #each</li>
            </ul>
          </CardContent>
        </Card>
      </div>
      <div className="xl:sticky xl:top-20 xl:self-start">
        <A4Frame html={preview} title={`${name} 양식 미리보기`} />
      </div>
    </div>
  );
}
