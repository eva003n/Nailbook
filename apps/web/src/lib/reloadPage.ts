/** Kept in its own module because browsers and jsdom don't allow location.reload to be mocked. */
export function reloadPage() {
  window.location.reload();
}
