export const embedOrigins = ['https://flearningstudio.com', 'https://www.flearningstudio.com'];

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
  new ResizeObserver(sendHeight).observe(main);
  compact.addEventListener('change', sendHeight);
}
