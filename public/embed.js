export const embedOrigins = ['https://flearningstudio.com', 'https://www.flearningstudio.com'];

export function popupArea(visible, frameHeight, minimum = 640) {
  const height = Math.min(frameHeight, Math.max(visible.height, minimum));
  const top = Math.max(0, Math.min(visible.top, frameHeight - height));
  return {top: Math.round(top), height: Math.round(height)};
}

function placePopupsInView() {
  const root = document.documentElement;
  let area;
  const place = visible => {
    area = popupArea(visible, window.innerHeight);
    root.style.setProperty('--popup-top', area.top + 'px');
    root.style.setProperty('--popup-height', area.height + 'px');
  };
  const observer = new IntersectionObserver(entries => {
    const entry = entries.at(-1);
    observer.disconnect();
    if (entry.isIntersecting) place(entry.intersectionRect);
  });
  const measure = () => { observer.disconnect(); observer.observe(root); };
  const inDialog = event => event.target.closest?.('dialog');
  for (const type of ['pointerdown', 'keydown', 'focusin'])
    document.addEventListener(type, event => { if (!inDialog(event)) measure(); }, true);
  document.addEventListener('click', event => {
    if (inDialog(event)) return;
    const {top, bottom} = event.target.getBoundingClientRect();
    if (!area || top < area.top || bottom > area.top + area.height)
      place({top: (top + bottom) / 2 - 320, height: 640});
  }, true);
  const opened = new MutationObserver(measure);
  for (const dialog of document.querySelectorAll('dialog')) opened.observe(dialog, {attributeFilter: ['open']});
  measure();
}

export function startEmbed() {
  if (window.parent === window || location.pathname !== '/' ||
      new URLSearchParams(location.search).get('embed') !== '1') return;

  const main = document.querySelector('main');
  // The iframe height changes after each message, so orientation is unstable here.
  const compact = matchMedia('(max-width: 1024px)');
  let origin;
  function sendHeight() {
    if (!origin) return;
    window.parent.postMessage({
      type: 'fle-device-tool:height',
      compact: compact.matches,
      height: Math.ceil(main.getBoundingClientRect().height)
    }, origin);
  }

  window.addEventListener('message', event => {
    if (event.source !== window.parent || !embedOrigins.includes(event.origin) ||
        event.data?.type !== 'fle-device-tool:init') return;
    origin = event.origin;
    sendHeight();
  });

  // Measure content independently of the iframe viewport so it can shrink too.
  document.body.classList.add('mapper-embed');
  placePopupsInView();
  new ResizeObserver(sendHeight).observe(main);
  compact.addEventListener('change', sendHeight);
}
