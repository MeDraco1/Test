const INVENTORY_KEY = 'inventory-data-v1';
const ORDERS_KEY = 'pending-orders-v1';
let loadPromise;

export class ApiError extends Error {
	constructor(message, status, details = []) {
		super(message);
		this.name = 'ApiError';
		this.status = status;
		this.details = details;
	}
}

export async function request(path, { method = 'GET', body, headers = {} } = {}) {
	let response;
	const endpoint = `/api${path}`;
	try {
		response = await fetch(endpoint.endsWith('/') ? endpoint : `${endpoint}/`, {
			method,
			headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
			body: body === undefined ? undefined : JSON.stringify(body),
		});
	} catch (error) {
		throw new ApiError('The inventory server could not be reached. Start the app with run.ps1, then retry.', 0);
	}

	const raw = await response.text();
	let data = null;
	try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
	if (!response.ok) {
		throw new ApiError(data?.error || `Request failed (${response.status}).`, response.status, data?.details || []);
	}
	return data;
}

function readLegacy(key) {
	try {
		const value = localStorage.getItem(key);
		const parsed = value ? JSON.parse(value) : [];
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
}

async function loadStoreOnce() {
	let state = await request('/store');
	if (!state.migrationComplete) {
		const products = readLegacy(INVENTORY_KEY);
		const orders = readLegacy(ORDERS_KEY);
		try {
			await request('/legacy/import', { method: 'POST', body: { products, orders } });
		} catch (error) {
			// Another tab may finish the one-time migration first.
			if (error.status !== 409) throw error;
		}
		state = await request('/store');
	}
	return {
		products: Array.isArray(state.products) ? state.products : [],
		orders: Array.isArray(state.orders) ? state.orders : [],
		purchaseOrders: Array.isArray(state.purchaseOrders) ? state.purchaseOrders : [],
		movements: Array.isArray(state.movements) ? state.movements : [],
		suppliers: Array.isArray(state.suppliers) ? state.suppliers : [],
		financeTransactions: Array.isArray(state.financeTransactions) ? state.financeTransactions : [],
	};
}

export function loadStore() {
	if (!loadPromise) loadPromise = loadStoreOnce().catch((error) => {
		loadPromise = undefined;
		throw error;
	});
	return loadPromise;
}

export function resetStoreCache() {
	loadPromise = undefined;
}

export function escapeHtml(value) {
	return String(value ?? '').replace(/[&<>"']/g, (char) => ({
		'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
	})[char]);
}

export function csvRows(text) {
	const rows = [];
	let row = [];
	let cell = '';
	let quoted = false;
	for (let index = 0; index < text.length; index++) {
		const char = text[index];
		if (quoted) {
			if (char === '"' && text[index + 1] === '"') { cell += '"'; index++; }
			else if (char === '"') quoted = false;
			else cell += char;
		} else if (char === '"') quoted = true;
		else if (char === ',') { row.push(cell); cell = ''; }
		else if (char === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
		else cell += char;
	}
	if (cell.length || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
	return rows.filter((cells) => cells.some((value) => value.trim() !== ''));
}

export function csvEscape(value) {
	let text = String(value ?? '');
	// Keep spreadsheet apps from evaluating imported text as a formula.
	if (typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]/.test(text)) text = `'${text}`;
	return `"${text.replace(/"/g, '""')}"`;
}

export function cancelledOrderIds(orders = []) {
	return new Set(orders.filter((order) => order.status === 'cancelled').map((order) => String(order.id)));
}

export function isCancelledSaleMovement(movement, cancelledIds) {
	if (movement.type !== 'sale') return false;
	const note = String(movement.note || '');
	const orderId = movement.orderId ?? (note.startsWith('Order ') ? note.slice(6) : '');
	return cancelledIds.has(String(orderId));
}

export function downloadBlob(filename, content, type = 'text/plain;charset=utf-8') {
	const blob = new Blob([content], { type });
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = filename;
	document.body.append(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
