// Runs before first paint so a saved theme does not flash.
(() => {
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch { /* storage is blocked */ }
  if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved;
})();
