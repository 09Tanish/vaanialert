/**
 * True when there is an earlier page *inside this app* to go back to.
 * React Router stores its own history index in history.state.idx; window.history.length also counts
 * pages from before the app was opened (e.g. a blank new tab), so it must not be used for this.
 */
export function canGoBackInApp(): boolean {
  const idx = (window.history.state as { idx?: number } | null)?.idx
  return typeof idx === 'number' && idx > 0
}
