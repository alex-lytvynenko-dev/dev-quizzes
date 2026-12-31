// Remembers a language and a theme that were chosen with the controls, for all pages of
// keeplearning.dev. English is the default. Pages in another language never change by themselves.
// The theme is the device's, until the switch is used.
(() => {
  const root = document.documentElement;
  const device = matchMedia('(prefers-color-scheme: dark)');
  const dark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : device.matches);
  const show = () => document.querySelectorAll('.theme').forEach((b) => b.setAttribute('aria-pressed', dark()));
  const restore = () => {
    try {
      const theme = localStorage.getItem('theme');
      if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
    } catch { /* no storage: the device's theme */ }
    show();
  };
  restore();
  addEventListener('DOMContentLoaded', show);
  addEventListener('pageshow', restore); // a page from the back button may have the old theme
  addEventListener('storage', restore); // chosen in another tab
  device.addEventListener('change', show);
  addEventListener('click', (e) => {
    if (!e.target.closest?.('.theme')) return;
    root.dataset.theme = dark() ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch { /* holds for this page only */ }
    show();
  });
  const chosen = document.cookie.match(/(?:^|; )lang=(\w+)/)?.[1];
  const link = root.lang === 'en' && chosen && chosen !== 'en' && document.querySelector(`link[rel="alternate"][hreflang="${CSS.escape(chosen)}"]`);
  if (link) location.replace(new URL(link.href).pathname + location.search + location.hash);
  const remember = (e) => {
    const a = e.target.closest?.('.lang a');
    if (a) document.cookie = `lang=${a.hreflang}; Path=/; Max-Age=31536000; SameSite=Lax`;
    // A click elsewhere closes the menu.
    document.querySelectorAll('.lang[open], .quizzes[open]').forEach((el) => { if (!el.contains(e.target)) el.open = false; });
  };
  addEventListener('click', remember);
  addEventListener('auxclick', remember);
})();
