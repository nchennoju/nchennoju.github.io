// Compact controls for the homepage. Standalone replays keep their own navigation.
(function () {
  const embedded = window.parent !== window && new URLSearchParams(location.search).has('embed');
  const system = matchMedia('(prefers-color-scheme: light)');
  function syncTheme() {
    let theme;
    try {
      theme = embedded ? parent.document.documentElement.dataset.theme : localStorage.getItem('nc-theme');
    } catch (_) { /* Storage or parent access may be unavailable. */ }
    theme = theme || (system.matches ? 'light' : 'dark');
    if (document.documentElement.dataset.theme === theme) return;
    document.documentElement.dataset.theme = theme;
    refreshPalette();
    render();
  }
  if (embedded && window.frameElement) {
    new MutationObserver(syncTheme).observe(parent.document.documentElement, {
      attributes:true, attributeFilter:['data-theme']
    });
  } else {
    system.addEventListener('change', syncTheme);
    window.addEventListener('storage', syncTheme);
  }
  syncTheme();
  if (!embedded) return;
  const main = document.querySelector('main');
  const flight = document.querySelector('.replay');
  const group = flight || document.querySelector('.dashboard');
  const panes = Array.from(group.querySelectorAll('section'));
  const labels = flight ? ['GPS track','Altitude','Attitude'] : ['Test view','Pressure','Thrust'];
  const switcher = document.createElement('div');
  switcher.className = 'view-switch';
  switcher.setAttribute('role','group');
  switcher.setAttribute('aria-label','Replay view');
  group.before(switcher);
  function select(i) {
    panes.forEach((pane,k) => {
      pane.classList.toggle('selected', i === k);
      switcher.children[k].setAttribute('aria-pressed', String(i === k));
    });
    requestAnimationFrame(render);
  }
  labels.forEach((label,i) => {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = () => select(i);
    switcher.append(button);
  });
  main.classList.add('compact');
  select(0);
  // Changing a tab should pause the previous replay without losing its cursor.
  window.addEventListener('message', event => {
    if (event.source !== parent || event.data !== 'portfolio:pause') return;
    pause();
    if (!flight) expandDiagram(false);
  });
  new ResizeObserver(() => {
    if (main.clientWidth) render();
  }).observe(main);
})();
