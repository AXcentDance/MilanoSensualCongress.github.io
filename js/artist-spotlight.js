(() => {
  // The link opens the same film directly if dialog support or scripting is absent.
  const player = document.querySelector('.spotlight-player');
  if (player?.showModal) {
    const trigger = document.querySelector('.spotlight-play');
    const film = player.querySelector('video');
    const status = player.querySelector('[role="status"]');
    film.addEventListener('error', () => { status.hidden = false; });
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      player.showModal();
      if (film.error) {
        status.hidden = true;
        film.load();
      }
      // Native controls remain available if the browser requires a second tap.
      film.play().catch(() => {});
    });
    player.querySelector('button').addEventListener('click', () => player.close());
    player.addEventListener('click', event => {
      if (event.target === player) player.close();
    });
    player.addEventListener('close', () => {
      film.pause();
      film.currentTime = 0;
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) film.pause();
    });
  }

  // Only the decorative spires move. The shared motion controls own the preference.
  const body = document.body;
  const canMove = () => body.classList.contains('e27-motion-on') && !body.classList.contains('e27-motion-paused');
  function illuminate() {
    const stars = document.querySelector('.spotlight-stars');
    if (!canMove() || !stars || stars.getBoundingClientRect().bottom < 0) return;
    const script = document.createElement('script');
    script.src = '/vendor/gsap/gsap.min.js?v=3.13.0';
    script.onload = () => {
      if (!canMove() || !window.gsap) return;
      const preference = new MutationObserver(() => {
        if (!canMove()) wave.progress(1);
      });
      const wave = window.gsap.from(stars.children, {
        y: 22, duration: .6, stagger: { each: .075, from: 'center' }, ease: 'power3.out',
        clearProps: 'transform', onComplete: () => preference.disconnect()
      });
      preference.observe(body, { attributes: true, attributeFilter: ['class'] });
    };
    document.head.append(script);
  }
  window.addEventListener('load', () => {
    if (window.requestIdleCallback) requestIdleCallback(illuminate);
    else setTimeout(illuminate, 100);
  }, { once: true });
})();
