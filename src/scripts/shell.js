import { updateHeaderAlerts, readSettings } from './ui.js';
import { initThemeControl } from './theme.js';

export function initShell() {
	initThemeControl();
	try {
		const workspaceName = readSettings().workspaceName?.trim();
		const workspaceLabel = document.getElementById('workspaceNameLabel');
		if (workspaceLabel && workspaceName) workspaceLabel.textContent = workspaceName;
	} catch { /* use the default workspace label when browser storage is unavailable */ }

	const sidebar = document.getElementById('appSidebar');
	const scrim = document.getElementById('mobileScrim');
	const menuToggle = document.getElementById('mobileMenuToggle');
	const closeMenu = () => {
		sidebar?.classList.add('-translate-x-full');
		sidebar?.classList.remove('translate-x-0');
		sidebar?.setAttribute('inert', '');
		sidebar?.setAttribute('aria-hidden', 'true');
		scrim?.classList.add('hidden');
		document.documentElement.classList.remove('nav-open');
		menuToggle?.setAttribute('aria-expanded', 'false');
		menuToggle?.setAttribute('aria-label', 'Open navigation');
		if (window.matchMedia('(max-width: 1023px)').matches) menuToggle?.focus();
	};
	menuToggle?.addEventListener('click', () => {
		const opening = menuToggle.getAttribute('aria-expanded') !== 'true';
		menuToggle.setAttribute('aria-expanded', String(opening));
		menuToggle.setAttribute('aria-label', opening ? 'Close navigation' : 'Open navigation');
		if (opening) {
			sidebar?.removeAttribute('inert');
			sidebar?.setAttribute('aria-hidden', 'false');
			sidebar?.classList.remove('-translate-x-full');
			sidebar?.classList.add('translate-x-0');
			scrim?.classList.remove('hidden');
			document.documentElement.classList.add('nav-open');
			sidebar?.querySelector('a[href]')?.focus();
		} else closeMenu();
	});
	scrim?.addEventListener('click', closeMenu);
	document.querySelectorAll('#primaryNav a').forEach((link) => link.addEventListener('click', () => {
		if (window.matchMedia('(max-width: 1023px)').matches) closeMenu();
	}));
	const searchForm = document.getElementById('globalSearchForm');
	const searchInput = document.getElementById('globalSearch');
	if (searchInput) searchInput.value = new URLSearchParams(location.search).get('q') || '';
	searchForm?.addEventListener('submit', (event) => {
		event.preventDefault();
		const query = searchInput?.value.trim() || '';
		location.href = query ? `/inventory/?q=${encodeURIComponent(query)}` : '/inventory/';
	});
	document.addEventListener('keydown', (event) => {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
			event.preventDefault();
			searchInput?.focus();
			searchInput?.select();
		}
		if (event.key === 'Escape' && menuToggle?.getAttribute('aria-expanded') === 'true') closeMenu();
		if (event.key === 'Tab' && menuToggle?.getAttribute('aria-expanded') === 'true') {
			const focusable = [...(sidebar?.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])') || [])];
			const first = focusable[0];
			const last = focusable.at(-1);
			if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
			else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
		}
	});
	const desktopNav = window.matchMedia('(min-width: 1024px)');
	const syncNavForViewport = () => {
		if (desktopNav.matches) {
			sidebar?.removeAttribute('inert');
			sidebar?.removeAttribute('aria-hidden');
			sidebar?.classList.remove('-translate-x-full');
			sidebar?.classList.add('translate-x-0');
			scrim?.classList.add('hidden');
			menuToggle?.setAttribute('aria-expanded', 'false');
			menuToggle?.setAttribute('aria-label', 'Open navigation');
			document.documentElement.classList.remove('nav-open');
		} else if (menuToggle?.getAttribute('aria-expanded') !== 'true') {
			sidebar?.setAttribute('inert', '');
			sidebar?.setAttribute('aria-hidden', 'true');
			sidebar?.classList.add('-translate-x-full');
			sidebar?.classList.remove('translate-x-0');
			document.documentElement.classList.remove('nav-open');
		}
	};
	desktopNav.addEventListener?.('change', syncNavForViewport);
	syncNavForViewport();
	void updateHeaderAlerts();
}
