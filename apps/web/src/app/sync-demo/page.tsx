import Link from "next/link";
import { CircleSyncDemo } from "@/features/sync/circle-demo";

export default function SynchronizationDemoPage() {
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6 md:p-10">
      <Link className="underline" href="/">
        Return to classroom
      </Link>
      <h1 className="text-3xl font-semibold">
        Audio and whiteboard: parts of a circle
      </h1>
      <CircleSyncDemo />
    </main>
  );
}
