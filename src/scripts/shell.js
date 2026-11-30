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
		scrim?.classList.add('hidden');
		menuToggle?.setAttribute('aria-expanded', 'false');
		menuToggle?.focus();
	};
	menuToggle?.addEventListener('click', () => {
		const opening = menuToggle.getAttribute('aria-expanded') !== 'true';
		menuToggle.setAttribute('aria-expanded', String(opening));
		menuToggle.setAttribute('aria-label', opening ? 'Close navigation' : 'Open navigation');
		if (opening) {
			sidebar?.classList.remove('-translate-x-full');
			sidebar?.classList.add('translate-x-0');
			scrim?.classList.remove('hidden');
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
	});
	void updateHeaderAlerts();
}
