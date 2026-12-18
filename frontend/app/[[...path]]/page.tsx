import Workspace from "../../components/workspace";
import { pages } from "../../lib/core";
import { notFound } from "next/navigation";
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const page = (await params).path?.join("/") || "";
  if (!pages.includes(page)) notFound();
  return <Workspace page={page} />;
}
