import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card, PageTitle, PublicPage } from "@/components/public-page";
import { getPageBody } from "@/lib/site/pages";

async function Body({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await getPageBody(slug);
  if (!page) notFound();
  return (
    <>
      <PageTitle>{page.title}</PageTitle>
      <Card>
        <div className="whitespace-pre-line text-[17px] leading-8 text-[#2B2A25]">{page.body}</div>
      </Card>
    </>
  );
}

export default function CustomPublicPage({ params }: PageProps<"/p/[slug]">) {
  return (
    <PublicPage>
      <Suspense>
        <Body params={params} />
      </Suspense>
    </PublicPage>
  );
}
