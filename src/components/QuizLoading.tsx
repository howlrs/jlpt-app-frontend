/** The "choosing questions" screen, shared by the quiz client and the route's loading shell. */
export default function QuizLoading() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-2xl flex-col items-center justify-center px-4 text-center">
      <div className="mb-6 flex gap-3" aria-hidden="true">
        <span className="h-5 w-5 animate-hop rounded-full border-2 border-ink bg-mint" />
        <span className="h-5 w-5 animate-hop rounded-full border-2 border-ink bg-sun [animation-delay:0.15s]" />
        <span className="h-5 w-5 animate-hop rounded-full border-2 border-ink bg-berry [animation-delay:0.3s]" />
      </div>
      <p className="font-bold">問題をえらんでいます</p>
    </main>
  );
}
