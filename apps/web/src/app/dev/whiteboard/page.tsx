import { notFound } from "next/navigation";

export default async function WhiteboardPlaygroundPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  const { BoardPlayground } = await import("@/features/board/playground");
  return <BoardPlayground />;
}
