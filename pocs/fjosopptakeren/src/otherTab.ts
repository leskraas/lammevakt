/** What the camera's page on the receiver does when it is asked from here. It knows these words and no others. */
export type Errand = 'search' | 'address' | 'fixed'

/**
 * Back to the camera's page on the receiver, which opened this page in a tab of its own (ADR 0007). Nothing but one of our own words goes there: that
 * page is without encryption. `isStillHere`: the phone did not close the tab.
 */
export function backToCamera(errand: Errand | undefined, isStillHere: () => void) {
  if (errand) (window.opener as Window | null)?.postMessage(errand, '*')
  window.close()
  setTimeout(isStillHere, 500)
}
