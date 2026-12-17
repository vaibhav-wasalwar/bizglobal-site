import { notFound, redirect } from "next/navigation";
import { getSql } from "@/lib/db";
import { openLink } from "@/lib/public-link";
import FeedbackForm from "./FeedbackForm";

export const dynamic = "force-dynamic";

export default async function FeedbackPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const sql = getSql();
  if (!sql) notFound();
  const link = await openLink(slug);
  if (!link) notFound();
  if (link.moved) redirect(`/f/${link.moved}`);
  const [biz] = await sql`SELECT name FROM businesses WHERE id = ${link.bizId}`;
  if (!biz) notFound();
  return (
    <div className="fb-page">
      <div className="fb-card">
        <h1 style={{ fontSize: "1.6rem", margin: "0 0 6px" }}>How was your visit to {String(biz.name)}?</h1>
        <p className="muted" style={{ margin: 0 }}>Tap a star. It takes five seconds.</p>
        <FeedbackForm slug={slug} />
      </div>
    </div>
  );
}
