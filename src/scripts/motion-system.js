import { animate, hover, inView, stagger } from 'motion';

export const motionSettings = Object.freeze({
	duration: { hover: 0.16, reveal: 0.28, page: 0.24, overlay: 0.2, hero: 0.72, copy: 0.54 },
	ease: { editorial: [0.23, 1, 0.32, 1], standard: 'easeOut' },
	stagger: { hero: 0.09, data: 0.045, copy: 0.035 },
	distance: { reveal: 14, hover: -1, hero: 26, copy: 12 },
	viewport: { amount: 0.12, margin: '0px 0px -8% 0px' },
});

const mounted = new WeakSet();
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const canHover = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

function targets(root, selector) {
	return [
		...(root instanceof Element && root.matches(selector) ? [root] : []),
		...root.querySelectorAll(selector),
	];
}

function sequence(elements, duration, delayStep = 0.07, startDelay = 0) {
	if (!elements.length || reduceMotion()) return;
	animate(elements, { opacity: [0, 1], y: [motionSettings.distance.reveal, 0] }, {
		duration,
		ease: motionSettings.ease.editorial,
		delay: stagger(delayStep, { startDelay }),
	});
}

function bindMagnetic(root) {
	const cleanup = [];
	if (!canHover() || reduceMotion()) return cleanup;

	targets(root, '[data-motion-magnetic]').forEach((element) => {
		if (mounted.has(element)) return;
		mounted.add(element);
		const strength = 10;
		const move = (event) => {
			const rect = element.getBoundingClientRect();
			const x = ((event.clientX - rect.left) / rect.width - 0.5) * strength;
			const y = ((event.clientY - rect.top) / rect.height - 0.5) * strength;
			animate(element, { x, y }, { duration: 0.24, ease: motionSettings.ease.standard });
		};
		const leave = () => animate(element, { x: 0, y: 0 }, { duration: 0.36, ease: motionSettings.ease.editorial });
		element.addEventListener('pointermove', move);
		element.addEventListener('pointerleave', leave);
		cleanup.push(() => {
			element.removeEventListener('pointermove', move);
			element.removeEventListener('pointerleave', leave);
		});
	});

	return cleanup;
}

function bindCopyReveals(root) {
	const cleanup = [];
	const copyTargets = targets(root, '[data-motion-copy]');
	if (!copyTargets.length) return cleanup;

	copyTargets.forEach((element) => {
		if (mounted.has(element) || element.children.length) return;
		mounted.add(element);
		const text = element.textContent.trim();
		if (!text) return;
		element.setAttribute('aria-label', text);
		element.innerHTML = text
			.split(/\s+/)
			.map((word) => `<span class="motion-word" aria-hidden="true">${word}</span>`)
			.join(' ');
	});

	const prepared = copyTargets.filter((element) => element.querySelector('.motion-word'));
	if (!prepared.length) return cleanup;
	const reveal = (element) => {
		const words = [...element.querySelectorAll('.motion-word')];
		if (!words.length || reduceMotion()) return;
		animate(words, {
			opacity: [0, 1],
			y: [motionSettings.distance.copy, 0],
		}, {
			duration: motionSettings.duration.copy,
			ease: motionSettings.ease.editorial,
			delay: stagger(motionSettings.stagger.copy),
		});
	};

	cleanup.push(inView(prepared, reveal, { ...motionSettings.viewport, amount: 0.32 }));
	return cleanup;
}

function bindHeroScene(root) {
	const cleanup = [];
	const scene = root.querySelector('[data-motion-scene]');
	if (!scene || mounted.has(scene)) return cleanup;
	mounted.add(scene);

	const visual = scene.querySelector('[data-motion-tilt]');
	const titleLines = [...scene.querySelectorAll('.brand-title > span')];
	if (titleLines.length && !reduceMotion()) {
		animate(titleLines, {
			opacity: [0, 1],
			y: [motionSettings.distance.hero, 0],
		}, {
			duration: 0.82,
			ease: motionSettings.ease.editorial,
			delay: stagger(0.11, { startDelay: 0.16 }),
		});
	}

	if (!reduceMotion()) {
		[...scene.querySelectorAll('.flow-mark, .flow-ribbon, .flow-connector')].forEach((path, index) => {
			if (typeof path.getTotalLength !== 'function') return;
			const length = path.getTotalLength();
			path.style.strokeDasharray = `${length}`;
			path.style.strokeDashoffset = `${length}`;
			animate(path, { strokeDashoffset: [length, 0] }, {
				duration: index < 2 ? 1.05 : 0.78,
				ease: motionSettings.ease.editorial,
				delay: 0.2 + index * 0.07,
			});
		});
	}

	let frame = 0;
	const updateSceneProgress = () => {
		frame = 0;
		const rect = scene.getBoundingClientRect();
		const progress = Math.min(1, Math.max(0, -rect.top / Math.max(rect.height, 1)));
		scene.style.setProperty('--scene-progress', progress.toFixed(3));
	};
	const requestSceneProgress = () => {
		if (!frame) frame = requestAnimationFrame(updateSceneProgress);
	};
	updateSceneProgress();
	window.addEventListener('scroll', requestSceneProgress, { passive: true });
	window.addEventListener('resize', requestSceneProgress);
	cleanup.push(() => {
		window.removeEventListener('scroll', requestSceneProgress);
		window.removeEventListener('resize', requestSceneProgress);
		if (frame) cancelAnimationFrame(frame);
	});

	if (visual && canHover() && !reduceMotion()) {
		const art = visual.querySelector('.invora-flow-art--wide') || visual;
		const move = (event) => {
			const rect = scene.getBoundingClientRect();
			const x = (event.clientX - rect.left) / rect.width - 0.5;
			const y = (event.clientY - rect.top) / rect.height - 0.5;
			scene.style.setProperty('--pointer-x', `${((x + 0.5) * 100).toFixed(2)}%`);
			scene.style.setProperty('--pointer-y', `${((y + 0.5) * 100).toFixed(2)}%`);
			animate(art, {
				x: x * 16,
				y: y * 12,
				rotateY: x * 5,
				rotateX: y * -4,
			}, {
				duration: 0.45,
				ease: motionSettings.ease.standard,
			});
		};
		const leave = () => {
			scene.style.removeProperty('--pointer-x');
			scene.style.removeProperty('--pointer-y');
			animate(art, { x: 0, y: 0, rotateY: 0, rotateX: 0 }, {
				duration: 0.56,
				ease: motionSettings.ease.editorial,
			});
		};
		scene.addEventListener('pointermove', move);
		scene.addEventListener('pointerleave', leave);
		cleanup.push(() => {
			scene.removeEventListener('pointermove', move);
			scene.removeEventListener('pointerleave', leave);
		});
	}

	return cleanup;
}

function bindInteractions(root) {
	const cleanup = [];
	const hoverTargets = targets(root, '[data-motion-hover], a[href]:not([data-motion-magnetic]), button:not(:disabled):not([data-motion-magnetic]), summary');
	if (hoverTargets.length) {
		cleanup.push(hover(hoverTargets, (element) => {
			animate(element, { y: motionSettings.distance.hover }, { duration: motionSettings.duration.hover, ease: motionSettings.ease.standard });
			return () => animate(element, { y: 0 }, { duration: motionSettings.duration.hover, ease: motionSettings.ease.standard });
		}));
	}

	targets(root, 'details').forEach((details) => {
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
	disposers.push(...bindMagnetic(root));
	disposers.push(...bindCopyReveals(root));
	disposers.push(...bindHeroScene(main));
	animate(main, { opacity: [0.9, 1] }, { duration: motionSettings.duration.page, ease: motionSettings.ease.editorial });

	const hero = main.querySelector('.invora-hero');
	if (hero) {
		const items = [...hero.querySelectorAll('[data-motion-item]')];
		sequence(items, motionSettings.duration.hero, motionSettings.stagger.hero, 0.12);
	} else {
		const heading = main.querySelector('h1');
		if (heading) animate(heading, { opacity: [0.75, 1] }, { duration: motionSettings.duration.page, delay: 0.04, ease: motionSettings.ease.editorial });
	}

	const revealTargets = [...main.querySelectorAll('[data-motion-reveal], [data-reveal]')];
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
