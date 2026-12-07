import { animate, hover, inView, stagger } from 'motion';

export const motionSettings = Object.freeze({
	duration: { hover: 0.16, reveal: 0.28, page: 0.24, overlay: 0.2 },
	ease: { editorial: [0.23, 1, 0.32, 1], standard: 'easeOut' },
	stagger: { hero: 0.09, data: 0.045 },
	distance: { reveal: 14, hover: -1 },
	viewport: { amount: 0.12, margin: '0px 0px -8% 0px' },
});

const mounted = new WeakSet();
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function sequence(elements, duration, delayStep = 0.07, startDelay = 0) {
  if (!elements.length || reduceMotion()) return;
  animate(elements, { opacity: [0, 1], y: [motionSettings.distance.reveal, 0] }, {
    duration,
    ease: motionSettings.ease.editorial,
    delay: stagger(delayStep, { startDelay }),
  });
}

function bindInteractions(root) {
  const cleanup = [];
  const findTargets = (selector) => [
    ...(root instanceof Element && root.matches(selector) ? [root] : []),
    ...root.querySelectorAll(selector),
  ];
  const hoverTargets = findTargets('[data-motion-hover], a[href], button:not(:disabled), summary');
  if (hoverTargets.length) {
    cleanup.push(hover(hoverTargets, (element) => {
      animate(element, { y: motionSettings.distance.hover }, { duration: motionSettings.duration.hover, ease: motionSettings.ease.standard });
      return () => animate(element, { y: 0 }, { duration: motionSettings.duration.hover, ease: motionSettings.ease.standard });
    }));
  }

  findTargets('details').forEach((details) => {
    if (mounted.has(details)) return;
    mounted.add(details);
    details.addEventListener('toggle', () => {
      if (!details.open || reduceMotion()) return;
      const content = [...details.children].find((child) => child.tagName !== 'SUMMARY');
      if (content) animate(content, { opacity: [0, 1], y: [-5, 0] }, { duration: motionSettings.duration.overlay, ease: motionSettings.ease.standard });
    });
  });
  return cleanup;
}

export function initMotion(root = document) {
  const main = root.querySelector('main');
  if (!main || mounted.has(main)) return () => {};
  mounted.add(main);

  if (reduceMotion()) return () => {};

  const disposers = bindInteractions(root);
  animate(main, { opacity: [0.9, 1] }, { duration: motionSettings.duration.page, ease: motionSettings.ease.editorial });

  const hero = main.querySelector('.invora-hero');
  if (hero) {
    const items = [...hero.querySelectorAll('[data-motion-item]')];
    sequence(items, 0.72, motionSettings.stagger.hero, 0.12);
  } else {
    const heading = main.querySelector('h1');
    if (heading) animate(heading, { opacity: [0.75, 1] }, { duration: motionSettings.duration.page, delay: 0.04, ease: motionSettings.ease.editorial });
  }

  const revealTargets = [...main.querySelectorAll('[data-motion-reveal]')];
  const reveal = (element) => animate(element, { opacity: [0.82, 1] }, {
    duration: motionSettings.duration.reveal,
    ease: motionSettings.ease.editorial,
  });
  if (revealTargets.length) disposers.push(inView(revealTargets, reveal, motionSettings.viewport));

	const staggerTargets = [...main.querySelectorAll('[data-motion-stagger]')];
	staggerTargets.forEach((container) => {
		const items = [...container.children].filter((item) => item instanceof HTMLElement);
		if (items.length > 1) sequence(items, motionSettings.duration.reveal, motionSettings.stagger.data);
	});

	const sectionTargets = [...main.querySelectorAll(':scope > section:not([data-motion-static])')];
	if (sectionTargets.length) {
		disposers.push(inView(sectionTargets, (element) => animate(element, { opacity: [0.94, 1], y: [6, 0] }, {
			duration: motionSettings.duration.reveal,
			ease: motionSettings.ease.editorial,
		}), motionSettings.viewport));
	}
  const footerTargets = [...root.querySelectorAll('footer[data-motion-reveal]')];
  if (footerTargets.length) disposers.push(inView(footerTargets, reveal, motionSettings.viewport));

  const liveRegions = [...root.querySelectorAll('[data-motion-live]')];
  liveRegions.forEach((region) => {
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof Element) || reduceMotion()) continue;
          disposers.push(...bindInteractions(node));
          const bars = [...node.querySelectorAll('.chart-bar')];
          if (bars.length) {
            bars.forEach((bar) => {
              bar.style.transformBox = 'fill-box';
              bar.style.transformOrigin = 'center bottom';
            });
            animate(bars, { scaleY: [0.02, 1] }, { duration: 0.44, ease: motionSettings.ease.editorial, delay: stagger(0.002) });
          } else {
            animate(node, { opacity: [0, 1], y: [6, 0] }, { duration: motionSettings.duration.overlay, ease: motionSettings.ease.editorial });
          }
        }
      }
    });
    observer.observe(region, { childList: true });
    disposers.push(() => observer.disconnect());
  });

  return () => disposers.forEach((dispose) => dispose?.());
}

if (typeof document !== 'undefined') {
  const start = () => initMotion(document);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
  document.addEventListener('astro:page-load', start);
}
