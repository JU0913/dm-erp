import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import { PageHeader, Streamed } from "@/components/page";
import { Button } from "@/components/ui/button";
import { DocumentList } from "@/components/documents/document-list";

export const metadata = { title: "문서함" };

export default function DocumentsPage({ searchParams }: PageProps<"/documents">) {
  return (
    <>
      <PageHeader
        title="문서함"
        description="발행한 문서와 작성 중인 초안을 모아 봅니다."
        actions={<Button asChild><Link href="/documents/new"><FilePlus2 /> 새 문서</Link></Button>}
      />
      <Streamed>
        <Body searchParams={searchParams} />
      </Streamed>
    </>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/documents">["searchParams"] }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  return <DocumentList templateKey={one(sp.template)} status={one(sp.status)} q={one(sp.q)} />;
}
