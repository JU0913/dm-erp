import { notFound } from "next/navigation";
import { PageHeader, Streamed } from "@/components/page";
import { TemplateEditor } from "@/components/settings/template-editor";
import { requireAdmin } from "@/lib/auth";
import { getContext, getTemplate, withAssetUrls } from "@/lib/documents";
import { getSelectedSite } from "@/lib/sites";
import { todaySeoul } from "@/lib/utils";

export const metadata = { title: "양식 편집" };

export default function TemplatePage({ params }: PageProps<"/settings/templates/[key]">) {
  return <Streamed><Body params={params} /></Streamed>;
}

async function Body({ params }: { params: PageProps<"/settings/templates/[key]">["params"] }) {
  await requireAdmin();
  const { key } = await params;
  const tpl = await getTemplate({ key });
  if (!tpl) notFound();
  const site = await getSelectedSite();
  const ctx = site ? await withAssetUrls(await getContext(site.id, todaySeoul()), "signed") : { company: {}, brand: {}, bank: {}, site: {}, on: todaySeoul() };
  return (
    <>
      <PageHeader
        title={`${tpl.name} 양식`}
        description={`현재 v${tpl.version.version}. 미리보기는 오늘 기준 회사정보와 상단에서 고른 사업장으로 보여 줍니다.`}
      />
      <TemplateEditor
        templateId={tpl.id}
        name={tpl.name}
        status={tpl.status}
        body={tpl.version.body_html}
        fields={JSON.stringify(tpl.version.fields, null, 2)}
        css={tpl.version.print_css}
        sampleCtx={ctx as unknown as Record<string, unknown>}
      />
    </>
  );
}
