import { BackendStatus } from "@/components/backend-status";
import Link from "next/link";
import { TeachingClassroom } from "@/features/session/classroom";

export default function ClassroomPage() {
  return (
    <main className="mx-auto min-h-screen max-w-6xl px-6 py-10 md:px-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-emerald-900/15 pb-6">
        <p className="text-xl font-bold tracking-tight">
          ChalkTalk <span className="font-normal">AI</span>
        </p>
        <span className="rounded-full bg-white px-4 py-2 text-sm">
          Text teaching + voice input
        </span>
      </header>
      <section className="py-10">
        <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-emerald-800">
          Your learning space
        </p>
        <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">
          Welcome to the classroom.
        </h1>
        <p className="mt-4 max-w-xl text-base leading-7 text-slate-600">
          A place to ask, listen, and learn visually. Your interactive board is
          ready for incremental bilingual text teaching. Start a temporary
          session below.
        </p>
      </section>
      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <TeachingClassroom />
        <aside className="space-y-5">
          <BackendStatus />
          <section className="rounded-2xl border border-emerald-900/15 p-5">
            <h2 className="font-semibold">What comes next</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Audio-clock drawing synchronization now has a circle demonstration
              with measured timing and a keyless synthetic fixture.
            </p>
            <Link
              href="/sync-demo"
              className="mt-4 inline-block text-sm font-semibold underline"
            >
              Open circle synchronization demonstration
            </Link>
            {process.env.NODE_ENV === "development" && (
              <Link
                href="/dev/whiteboard"
                className="mt-4 inline-block text-sm font-semibold underline"
              >
                Open whiteboard playground
              </Link>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
