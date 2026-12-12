// Compact controls for the homepage. Standalone replays keep their own navigation.
(function () {
  if (window.parent === window || !new URLSearchParams(location.search).has('embed')) return;
  const main = document.querySelector('main');
  const flight = document.querySelector('.replay');
  const group = flight || document.querySelector('.dashboard');
  const panes = Array.from(group.querySelectorAll('section'));
  const labels = flight ? ['GPS track','Altitude','Attitude'] : ['Diagram','Pressure','Thrust'];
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
