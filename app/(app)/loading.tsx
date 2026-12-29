// Shown at once while the next page is being prepared on the server, so a click always gives
// immediate feedback instead of a frozen screen.
export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="space-y-4">
      <span className="sr-only">Loading…</span>
      <div className="h-20 animate-pulse rounded-lg border border-line bg-paper" />
      <div className="h-40 animate-pulse rounded-lg border border-line bg-paper" />
      <div className="h-40 animate-pulse rounded-lg border border-line bg-paper" />
    </div>
  );
}
