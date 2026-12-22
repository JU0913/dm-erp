import { NextResponse, type NextRequest } from "next/server";
import { findCurrentUser } from "@/lib/auth";
import { getDocument, loadPdf, pdfFileName } from "@/lib/documents";

/** 발행 PDF 다운로드. 문서 조회 권한은 사용자 세션(RLS)으로 확인한 뒤 파일을 읽는다. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/documents/[id]/pdf">) {
  const user = await findCurrentUser();
  if (typeof user === "string") return NextResponse.json({ error: "권한이 없습니다." }, { status: 401 });
  const { id } = await ctx.params;
  const doc = await getDocument(id); // RLS: 볼 수 없는 문서는 null
  if (!doc) return NextResponse.json({ error: "문서를 찾을 수 없습니다." }, { status: 404 });
  if (doc.status === "draft") return NextResponse.json({ error: "발행 전 문서는 PDF 가 없습니다." }, { status: 400 });
  const pdf = await loadPdf(doc);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(pdfFileName(doc))}`,
      "Cache-Control": "private, no-store",
    },
  });
}
