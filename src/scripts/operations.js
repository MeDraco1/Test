import { request, loadStore, resetStoreCache, escapeHtml, csvEscape, downloadBlob, cancelledOrderIds, isCancelledSaleMovement } from './store.js';
import { number, formatDate, toast, setButtonBusy, updateHeaderAlerts } from './ui.js';

const PAGE_SIZE = 30;
let store;
let currentPage = 1;
let movements = [];
const $ = (id) => document.getElementById(id);

function selectedProduct() {
	return store.products.find((product) => String(product.id) === $('movementProduct').value);
}

function locations(product) {
	const values = Object.keys(product?.stockByLocation || {});
	if (product?.location && !values.includes(product.location)) values.unshift(product.location);
	return [...new Set(values.length ? values : ['Main warehouse'])];
}

function refreshLocationControls() {
	const product = selectedProduct();
	const values = locations(product);
	const location = $('movementLocation');
	const oldLocation = location.value;
	$('locationSuggestions').innerHTML = values.map((value) => `<option value="${escapeHtml(value)}"></option>`).join('');
	location.setAttribute('list', 'locationSuggestions');
	location.value = values.includes(oldLocation) ? oldLocation : (product?.location || values[0]);
	const from = $('fromLocation');
	const oldFrom = from.value;
	from.innerHTML = values.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)} · ${number(Number(product?.stockByLocation?.[value]) || 0)} available</option>`).join('');
	from.value = values.includes(oldFrom) ? oldFrom : values[0];
	const toList = $('toLocationSuggestions');
	if (toList) toList.innerHTML = values.map((value) => `<option value="${escapeHtml(value)}"></option>`).join('');
	updateAvailableStock();
}

function updateAvailableStock() {
	const product = selectedProduct();
	const type = $('movementType').value;
	const help = $('quantityHelp');
	const available = $('availableStock');
	const location = $('movementLocation').value || product?.location || 'Main warehouse';
	const availableAt = Number(product?.stockByLocation?.[location]) || 0;
	if (type === 'transfer') {
		help.textContent = 'Enter the number of units to move from the source to the destination.';
		available.textContent = product ? `${number(Number(product.quantity) || 0)} total units · ${number(Number(product.stockByLocation?.[$('fromLocation').value]) || 0)} at source` : '';
	} else if (type === 'adjustment') {
		help.textContent = 'Enter a positive or negative change. Example: 2 adds two; -2 removes two.';
		available.textContent = product ? `${number(availableAt)} ${product.unit || 'units'} at ${location}` : '';
	} else {
		const messages = { received: 'Enter the number of units received.', issued: 'Enter a positive quantity to issue.', return: 'Enter the number of units returned to stock.' };
		help.textContent = messages[type] || 'Enter the quantity.';
		available.textContent = product ? `${number(availableAt)} ${product.unit || 'units'} currently at ${location}` : '';
	}
}

function updateMovementType() {
	const transfer = $('movementType').value === 'transfer';
	$('singleLocationFields').classList.toggle('hidden', transfer);
	$('transferLocationFields').classList.toggle('hidden', !transfer);
	$('transferLocationFields').classList.toggle('grid', transfer);
	$('movementQuantity').value = '';
	updateAvailableStock();
}

function label(type) {
	return ({ received: 'Received', issued: 'Issued', adjustment: 'Adjustment', transfer: 'Transfer', return: 'Return', sale: 'Sale' })[type] || 'Movement';
}

function renderHistory() {
	const filter = $('movementFilter').value;
	const productById = new Map(store.products.map((product) => [String(product.id), product]));
	const sorted = [...store.movements].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
	movements = filter === 'all' ? sorted : sorted.filter((movement) => movement.type === filter);
	const start = (currentPage - 1) * PAGE_SIZE;
	const shown = movements.slice(start, start + PAGE_SIZE);
	const rows = $('movementRows');
	if (!shown.length) {
		rows.innerHTML = '<tr><td colspan="6" class="px-5 py-12 text-center"><strong class="block text-xs font-semibold text-ink">No movements match this filter</strong><span class="mt-1 block text-[11px] text-muted">Record a movement to create an audit history.</span></td></tr>';
	} else {
		rows.innerHTML = shown.map((movement) => {
			const product = productById.get(String(movement.productId));
			const quantity = Number(movement.quantity) || 0;
			const tone = ['received', 'return'].includes(movement.type) ? 'text-positive' : ['issued', 'sale'].includes(movement.type) ? 'text-warning' : 'text-muted';
			const amount = movement.type === 'transfer' ? `${number(Math.abs(quantity))} moved` : `${quantity > 0 ? '+' : ''}${number(quantity)}`;
			const place = movement.type === 'transfer' ? `${movement.fromLocation || '—'} → ${movement.toLocation || '—'}` : `${movement.location || product?.location || 'Main warehouse'}${movement.note ? ` · ${movement.note}` : ''}`;
			return `<tr class="hover:bg-panel-muted/60"><td class="whitespace-nowrap px-4 py-3.5 text-muted sm:px-5">${escapeHtml(formatDate(movement.createdAt, { dateStyle: 'medium', timeStyle: 'short' }))}</td><td class="max-w-[180px] truncate px-3 py-3.5 font-medium text-ink">${escapeHtml(product?.name || movement.productName || 'Deleted product')}</td><td class="px-3 py-3.5 ${tone}">${label(movement.type)}</td><td class="whitespace-nowrap px-3 py-3.5 text-right font-semibold text-ink">${escapeHtml(amount)}</td><td class="whitespace-nowrap px-3 py-3.5 text-right text-muted">${movement.type === 'transfer' ? '—' : escapeHtml(number(movement.after))}</td><td class="max-w-[220px] truncate px-4 py-3.5 text-muted">${escapeHtml(place)}</td></tr>`;
		}).join('');
	}
	const pages = Math.max(1, Math.ceil(movements.length / PAGE_SIZE));
	$('movementRange').textContent = movements.length ? `Showing ${number(start + 1)}–${number(Math.min(start + PAGE_SIZE, movements.length))} of ${number(movements.length)} movements` : '0 movements';
	$('movementPage').textContent = `Page ${number(currentPage)} of ${number(pages)}`;
	$('movementPrev').disabled = currentPage <= 1;
	$('movementNext').disabled = currentPage >= pages;
}

function renderOperationInsights() {
	const month = new Date();
	month.setDate(1); month.setHours(0, 0, 0, 0);
	const currentMonth = store.movements.filter((movement) => new Date(movement.createdAt || 0) >= month);
	$('monthMovementCount').textContent = number(currentMonth.length);
	const receipts = new Map();
	for (const movement of store.movements) if (movement.type === 'received') receipts.set(movement.productId, (receipts.get(movement.productId) || 0) + Math.abs(Number(movement.quantity) || 0));
	const top = [...receipts.entries()].sort((a, b) => b[1] - a[1])[0];
	const topProduct = top && store.products.find((product) => String(product.id) === String(top[0]));
	$('mostReceivedProduct').textContent = topProduct ? `${topProduct.name} · ${number(top[1])} units` : 'No receipts recorded';
	const active = store.products.filter((product) => Number(product.quantity) > 0 && product.status === 'active');
	const cutoff = Date.now() - 30 * 86400000;
	const cancelledIds = cancelledOrderIds(store.orders);
	const outgoingIds = new Set(store.movements.filter((movement) => ['sale', 'issued'].includes(movement.type) && !isCancelledSaleMovement(movement, cancelledIds) && new Date(movement.createdAt || 0).getTime() >= cutoff).map((movement) => String(movement.productId)));
	$('slowMovingCount').textContent = number(active.filter((product) => !outgoingIds.has(String(product.id))).length);
}

function exportHistory() {
	const headers = ['Date', 'Product ID', 'Product', 'Type', 'Quantity Change', 'Stock Before', 'Stock After', 'Location', 'From Location', 'To Location', 'Note'];
	const productById = new Map(store.products.map((product) => [String(product.id), product]));
	const rows = store.movements.map((movement) => {
		const product = productById.get(String(movement.productId));
		return [movement.createdAt, movement.productId, product?.name || movement.productName, label(movement.type), movement.quantity, movement.before, movement.after, movement.location, movement.fromLocation, movement.toLocation, movement.note];
	});
	const content = '\ufeff' + [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
	downloadBlob('stock-movements.csv', content, 'text/csv;charset=utf-8');
	toast('Movement history exported', 'success');
}

async function submitMovement(event) {
	event.preventDefault();
	const form = event.currentTarget;
	if (!form.reportValidity()) return;
	const product = selectedProduct();
	const type = $('movementType').value;
	const rawQuantity = Number($('movementQuantity').value);
	const error = $('movementError');
	error.classList.add('hidden');
	if (!product) { error.textContent = 'Choose a product first.'; error.classList.remove('hidden'); error.focus(); return; }
	if (!Number.isFinite(rawQuantity) || rawQuantity === 0 || (type !== 'adjustment' && rawQuantity < 0)) {
		error.textContent = type === 'adjustment' ? 'Enter a non-zero stock change.' : 'Enter a positive quantity.';
		error.classList.remove('hidden'); error.focus(); return;
	}
	const payload = { productId: product.id, type, quantity: rawQuantity, note: $('movementNote').value.trim() };
	if (type === 'transfer') {
		payload.fromLocation = $('fromLocation').value;
		payload.toLocation = $('toLocation').value.trim();
		if (!payload.toLocation) { error.textContent = 'Enter a destination location.'; error.classList.remove('hidden'); error.focus(); return; }
	} else payload.location = $('movementLocation').value.trim() || product.location || 'Main warehouse';
	const button = $('saveMovementButton');
	setButtonBusy(button, true, 'Recording…');
	try {
		await request('/stock-movements', { method: 'POST', body: payload });
		toast('Stock movement recorded', 'success');
		$('movementQuantity').value = '';
		$('movementNote').value = '';
		await refresh();
	} catch (e) {
		error.textContent = e.message;
		error.classList.remove('hidden');
		error.focus();
	} finally { setButtonBusy(button, false); button.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>Record movement'; }
}

async function refresh() {
	resetStoreCache();
	store = await loadStore();
	renderProductsSelect();
	refreshLocationControls();
	renderHistory();
	renderOperationInsights();
	void updateHeaderAlerts();
}

function renderProductsSelect() {
	const select = $('movementProduct');
	const previous = select.value;
	const products = [...store.products].sort((a, b) => String(a.name).localeCompare(String(b.name)));
	select.innerHTML = '<option value="">Select a product</option>' + products.map((product) => `<option value="${escapeHtml(product.id)}">${escapeHtml(product.name)} · ${escapeHtml(product.sku || product.id)} · ${number(product.quantity)} in stock</option>`).join('');
	select.value = products.some((product) => String(product.id) === previous) ? previous : '';
}

export async function initOperations() {
	try {
		store = await loadStore();
		renderProductsSelect();
		refreshLocationControls();
		renderHistory();
		renderOperationInsights();
		$('movementProduct').addEventListener('change', refreshLocationControls);
		$('movementType').addEventListener('change', updateMovementType);
		$('movementLocation').addEventListener('input', updateAvailableStock);
		$('fromLocation').addEventListener('change', updateAvailableStock);
		$('movementFilter').addEventListener('change', () => { currentPage = 1; renderHistory(); });
		$('movementPrev').addEventListener('click', () => { currentPage--; renderHistory(); });
		$('movementNext').addEventListener('click', () => { currentPage++; renderHistory(); });
		$('movementForm').addEventListener('submit', submitMovement);
		$('exportMovements').addEventListener('click', exportHistory);
	} catch (error) { toast(error.message, 'error'); }
}
