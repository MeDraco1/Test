const sceneCopy = {
	catalog: { label: 'One catalog', caption: 'A searchable home for every product record.' },
	movement: { label: 'Stock history', caption: 'Receipts, issues, and adjustments stay connected.' },
	orders: { label: 'Order context', caption: 'Sales and purchase records sit beside the stock they affect.' },
};

const initialized = new WeakSet();

function initScene(scene) {
	if (initialized.has(scene)) return;
	initialized.add(scene);

	const stage = scene.querySelector('[data-orbit-stage]');
	const caption = scene.querySelector('[data-orbit-caption]');
	const coreLabel = scene.querySelector('[data-orbit-core-label]');
	const controls = [...scene.querySelectorAll('[data-orbit-mode]')];
	if (!stage || !caption || !coreLabel || !controls.length) return;

	controls.forEach((button) => button.addEventListener('click', () => {
		const mode = button.dataset.orbitMode;
		if (!sceneCopy[mode]) return;
		scene.dataset.mode = mode;
		controls.forEach((control) => control.setAttribute('aria-pressed', String(control === button)));
		coreLabel.textContent = sceneCopy[mode].label;
		caption.textContent = sceneCopy[mode].caption;
	}));

	const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
	const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
	if (!finePointer.matches || reduceMotion.matches) return;

	let frame = 0;
	let rect;
	const reset = () => {
		cancelAnimationFrame(frame);
		stage.style.transform = '';
	};
	stage.addEventListener('pointerenter', () => { rect = stage.getBoundingClientRect(); }, { passive: true });
	stage.addEventListener('pointermove', (event) => {
		if (!rect) rect = stage.getBoundingClientRect();
		const x = (event.clientX - rect.left) / rect.width - 0.5;
		const y = (event.clientY - rect.top) / rect.height - 0.5;
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(() => {
			stage.style.transform = `rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 7).toFixed(2)}deg)`;
		});
	}, { passive: true });
	stage.addEventListener('pointerleave', reset, { passive: true });
	window.addEventListener('blur', reset, { passive: true });
}

export function initLandingScene(root = document) {
	root.querySelectorAll('[data-hero-orbit]').forEach(initScene);
}

if (typeof document !== 'undefined') {
	const start = () => initLandingScene(document);
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
	else start();
	document.addEventListener('astro:page-load', start);
}
