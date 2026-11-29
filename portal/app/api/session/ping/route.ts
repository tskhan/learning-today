/**
 * Called every few minutes by the member area while the member is active (typing, clicking,
 * scrolling), so the 30-minute idle sign-out counts real inactivity. The proxy refreshes the
 * last-seen cookie on this request like any other; there's nothing else to do here.
 */
export function GET() {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
