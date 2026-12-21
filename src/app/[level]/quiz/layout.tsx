import { notFound } from "next/navigation";
import { levelBySlug } from "@/lib/levels";

// The level is checked here, outside loading.tsx's boundary, so an unknown level is a real
// HTTP 404. Once loading.tsx has started streaming, a notFound() in the page can no longer
// change the status code.
export default async function QuizLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ level: string }>;
}) {
  const { level } = await params;
  if (!levelBySlug(level)) notFound();
  return children;
}
