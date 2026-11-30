import { animate } from 'motion';
import { loadStore, escapeHtml } from './store.js';

const SETTINGS_KEY = 'app-settings-v1';
const THEME_KEY = 'inventory-pro-theme-v1';

export function readSettings() {
	try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {}; }
	catch { return {}; }
}

export function saveSettings(settings) {
	localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function currency(amount) {
	const settings = readSettings();
	const currencyCode = /^[A-Z]{3}$/.test(settings.currency || '') ? settings.currency : 'USD';
	return new Intl.NumberFormat(navigator.language || 'en', {
		style: 'currency', currency: currencyCode, maximumFractionDigits: 2,
	}).format(Number.isFinite(Number(amount)) ? Number(amount) : 0);
}

export function number(value, options = {}) {
	return new Intl.NumberFormat(navigator.language || 'en', options).format(Number(value) || 0);
}

export function formatDate(value, options = { dateStyle: 'medium' }) {
	if (!value) return '—';
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return '—';
	return new Intl.DateTimeFormat(navigator.language || 'en', options).format(date);
}

export function initials(value) {
	return String(value || '—').trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() || '').join('');
}

export function toast(message, tone = 'success', detail = '') {
	const region = document.getElementById('toastRegion');
	if (!region) return;
	const styles = {
		success: 'border-positive/25 bg-panel text-ink',
		error: 'border-danger/30 bg-panel text-ink',
		warning: 'border-warning/30 bg-panel text-ink',
	};
	const mark = tone === 'error' ? '!' : tone === 'warning' ? 'i' : '✓';
	const toastElement = document.createElement('div');
	toastElement.className = `pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-popover ${styles[tone] || styles.success}`;
	toastElement.innerHTML = `<span aria-hidden="true" class="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-panel-muted text-[11px] font-bold">${mark}</span><span class="min-w-0 flex-1"><strong class="block text-[13px] font-semibold">${escapeHtml(message)}</strong>${detail ? `<span class="mt-0.5 block break-words text-xs text-muted">${escapeHtml(detail)}</span>` : ''}</span><button type="button" class="ml-1 rounded px-1 text-muted hover:text-ink" aria-label="Dismiss notification">×</button>`;
	const dismiss = () => {
		if (!toastElement.isConnected || toastElement.dataset.removing) return;
		toastElement.dataset.removing = 'true';
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			toastElement.remove();
			return;
		}
		animate(toastElement, { opacity: 0, y: 6 }, { duration: 0.16, ease: 'easeOut' });
		setTimeout(() => toastElement.remove(), 170);
	};
	toastElement.querySelector('button')?.addEventListener('click', dismiss);
	region.append(toastElement);
	if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
		animate(toastElement, { opacity: [0, 1], y: [8, 0] }, { duration: 0.22, ease: 'easeOut' });
	}
	setTimeout(dismiss, 5000);
}

export function setButtonBusy(button, busy, label = 'Saving…') {
	if (!button) return;
	if (busy) {
		button.dataset.originalLabel = button.textContent || '';
		button.disabled = true;
		button.setAttribute('aria-busy', 'true');
		button.textContent = label;
	} else {
		button.disabled = false;
		button.removeAttribute('aria-busy');
		if (button.dataset.originalLabel !== undefined) button.textContent = button.dataset.originalLabel;
		delete button.dataset.originalLabel;
	}
}

export function emptyRow(columns, title = 'No records yet', copy = 'Add an item to get started.') {
	return `<tr><td colspan="${columns}" class="px-5 py-12 text-center"><span class="mx-auto mb-3 grid size-10 place-items-center rounded-full bg-panel-muted text-muted" aria-hidden="true">—</span><strong class="block text-sm font-medium text-ink">${escapeHtml(title)}</strong><span class="mt-1 block text-xs text-muted">${escapeHtml(copy)}</span></td></tr>`;
}

export function stockStatus(product) {
	const quantity = Number(product.quantity) || 0;
	const reorder = Number(product.reorderLevel) || 0;
	if (quantity <= 0) return { label: 'Out of stock', className: 'bg-danger-soft text-danger' };
	if (quantity <= reorder) return { label: 'Low stock', className: 'bg-warning-soft text-warning' };
	return { label: product.status === 'archived' ? 'Archived' : product.status === 'draft' ? 'Draft' : 'In stock', className: product.status === 'archived' ? 'bg-panel-muted text-muted' : 'bg-positive-soft text-positive' };
}

export async function updateHeaderAlerts() {
	try {
		const store = await loadStore();
		const count = store.products.filter((product) => product.status === 'active' && Number(product.quantity) <= (Number(product.reorderLevel) || 0)).length;
		const badge = document.getElementById('headerAlertCount');
		const sidebarBadge = document.getElementById('sidebarLowStock');
		if (badge) {
			badge.textContent = count > 99 ? '99+' : String(count);
			badge.classList.toggle('hidden', count === 0);
			badge.classList.toggle('grid', count > 0);
		}
		if (sidebarBadge) {
			sidebarBadge.textContent = count > 99 ? '99+' : String(count);
			sidebarBadge.classList.toggle('hidden', count === 0);
			sidebarBadge.classList.toggle('inline-block', count > 0);
		}
	} catch (error) {
		toast(error.message, 'error');
	}
}

export { THEME_KEY };
