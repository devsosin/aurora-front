/** An open window or a text in work has the trip as it was: nothing may change under it. */
export const isBusy = () =>
  document.querySelector('dialog[open]') !== null ||
  (document.activeElement?.matches('textarea, input:not([type=search], [type=checkbox])') ?? false);
