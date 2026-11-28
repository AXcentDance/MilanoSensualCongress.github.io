// All figures are static HTML. Defer the decorative images until they approach the viewport.
(() => {
  const sources = document.querySelectorAll('#home-nations source[data-nations-defer]');
  if (!('IntersectionObserver' in window)) {
    sources.forEach(source => source.remove());
    return;
  }

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      entry.target.querySelector('[data-nations-defer]').remove();
    }
  }, { rootMargin: '80px 0px' });

  sources.forEach(source => observer.observe(source.parentElement));
})();
