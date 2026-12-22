import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import { PageHeader, Streamed } from "@/components/page";
import { Button } from "@/components/ui/button";
import { DocumentList } from "@/components/documents/document-list";

export const metadata = { title: "공문" };

export default function LettersPage({ searchParams }: PageProps<"/general/letters">) {
  return (
    <>
      <PageHeader
        title="공문 대장"
        description="14. 총무관리 › 공문. 공문과 내용증명의 발행 기록입니다."
        actions={<Button asChild><Link href="/documents/new?template=official_letter"><FilePlus2 /> 공문 작성</Link></Button>}
      />
      <Streamed>
        <Body searchParams={searchParams} />
      </Streamed>
    </>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/general/letters">["searchParams"] }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  return <DocumentList templateKey="official_letter" status={one(sp.status)} q={one(sp.q)} />;
}
