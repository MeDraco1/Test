import { request, loadStore, resetStoreCache, escapeHtml } from './store.js';
import { currency, number, formatDate, toast, setButtonBusy, updateHeaderAlerts } from './ui.js';

let store;
let salesLines = [];
let purchaseLines = [];
const $ = (id) => document.getElementById(id);

function createId(prefix, existing) {
	const now = new Date();
	const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
	const base = `${prefix}-${date}`;
	let candidate = base;
	let suffix = 1;
	while (existing.some((item) => String(item.id).toLowerCase() === candidate.toLowerCase())) candidate = `${base}-${suffix++}`;
	return candidate;
}

function supplierName(id) {
	return store.suppliers.find((supplier) => String(supplier.id) === String(id))?.name || '—';
}

function renderProductOptions(selectId) {
	const select = $(selectId);
	const current = select.value;
	const products = [...store.products].filter((product) => selectId === 'salesProduct' ? product.status === 'active' : product.status !== 'archived').sort((a, b) => String(a.name).localeCompare(String(b.name)));
	select.innerHTML = '<option value="">Select product</option>' + products.map((product) => `<option value="${escapeHtml(product.id)}">${escapeHtml(product.name)} · ${escapeHtml(product.sku || product.id)}</option>`).join('');
	select.value = products.some((product) => String(product.id) === current) ? current : '';
}

function locations(product) {
	const result = Object.keys(product?.stockByLocation || {});
	if (product?.location && !result.includes(product.location)) result.unshift(product.location);
	return [...new Set(result.length ? result : ['Main warehouse'])];
}

function fillLocations(productSelectId, locationSelectId) {
	const product = store.products.find((item) => String(item.id) === $(productSelectId).value);
	const select = $(locationSelectId);
	const values = locations(product);
	select.innerHTML = values.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}${productSelectId === 'salesProduct' ? ` · ${number(Number(product?.stockByLocation?.[value]) || 0)} available` : ''}</option>`).join('');
	if (productSelectId === 'salesProduct') updateSalesAvailability();
}

function updateSalesProductPrice() {
	const product = store.products.find((item) => String(item.id) === $('salesProduct').value);
	if (product) {
		const price = Number(product.base || 0) * (1 - Number(product.discount || 0)) * (1 + Number(product.tax || 0));
		$('salesUnitPrice').value = price.toFixed(2);
		fillLocations('salesProduct', 'salesLocation');
	} else {
		$('salesAvailability').textContent = '';
		$('salesUnitPrice').value = '';
		$('salesLocation').innerHTML = '<option value="Main warehouse">Main warehouse</option>';
	}
}

function updateSalesAvailability() {
	const product = store.products.find((item) => String(item.id) === $('salesProduct').value);
	if (!product) { $('salesAvailability').textContent = ''; return; }
	const location = $('salesLocation').value || product.location || 'Main warehouse';
	const quantity = Number(product.stockByLocation?.[location]) || 0;
	$('salesAvailability').textContent = `${number(quantity)} ${product.unit || 'units'} available at ${location}`;
	$('salesAvailability').className = `mt-2 text-[10px] ${quantity > 0 ? 'text-muted' : 'text-warning'}`;
}

function renderSalesLines() {
	const rows = $('salesLineRows');
	if (!salesLines.length) {
		rows.innerHTML = '<tr><td colspan="6" class="px-3 py-5 text-center text-muted">No items added.</td></tr>';
	} else {
		rows.innerHTML = salesLines.map((line, index) => `<tr class="border-t border-line"><td class="max-w-[180px] truncate px-3 py-2.5 font-medium text-ink">${escapeHtml(line.name)}</td><td class="px-3 py-2.5 text-muted">${escapeHtml(line.location)}</td><td class="px-3 py-2.5 text-right text-ink">${escapeHtml(number(line.quantity))}</td><td class="px-3 py-2.5 text-right text-muted">${escapeHtml(currency(line.unitPrice))}</td><td class="px-3 py-2.5 text-right font-medium text-ink">${escapeHtml(currency(line.quantity * line.unitPrice))}</td><td class="px-3 py-2.5 text-right"><button type="button" class="removeSalesLine rounded px-2 py-1 text-danger hover:bg-danger-soft" data-index="${index}" aria-label="Remove ${escapeHtml(line.name)}">Remove</button></td></tr>`).join('');
	}
	const total = salesLines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
	$('salesOrderTotal').textContent = `Order total: ${currency(total)}`;
}

function addSalesLine() {
	const product = store.products.find((item) => String(item.id) === $('salesProduct').value);
	const quantity = Number($('salesQuantity').value);
	const unitPrice = Number($('salesUnitPrice').value);
	const location = $('salesLocation').value || product?.location || 'Main warehouse';
	if (!product) { toast('Choose a product first.', 'warning'); $('salesProduct').focus(); return; }
	if (!Number.isFinite(quantity) || quantity <= 0) { toast('Enter a quantity greater than zero.', 'warning'); $('salesQuantity').focus(); return; }
	if (!Number.isFinite(unitPrice) || unitPrice < 0) { toast('Enter a valid unit price.', 'warning'); $('salesUnitPrice').focus(); return; }
	const available = Number(product.stockByLocation?.[location]) || 0;
	if (available < quantity) { toast(`Only ${number(available)} ${product.unit || 'units'} are available at ${location}.`, 'error'); return; }
	salesLines.push({ productId: product.id, name: product.name, quantity, location, unitPrice });
	$('salesQuantity').value = '';
	renderSalesLines();
}

function renderPurchaseLines() {
	const rows = $('purchaseLineRows');
	if (!purchaseLines.length) rows.innerHTML = '<tr><td colspan="6" class="px-3 py-5 text-center text-muted">No items added.</td></tr>';
	else rows.innerHTML = purchaseLines.map((line, index) => `<tr class="border-t border-line"><td class="max-w-[180px] truncate px-3 py-2.5 font-medium text-ink">${escapeHtml(line.name)}</td><td class="px-3 py-2.5 text-muted">${escapeHtml(line.location)}</td><td class="px-3 py-2.5 text-right text-ink">${escapeHtml(number(line.quantity))}</td><td class="px-3 py-2.5 text-right text-muted">${escapeHtml(currency(line.costPrice))}</td><td class="px-3 py-2.5 text-right font-medium text-ink">${escapeHtml(currency(line.quantity * line.costPrice))}</td><td class="px-3 py-2.5 text-right"><button type="button" class="removePurchaseLine rounded px-2 py-1 text-danger hover:bg-danger-soft" data-index="${index}" aria-label="Remove ${escapeHtml(line.name)}">Remove</button></td></tr>`).join('');
	const total = purchaseLines.reduce((sum, line) => sum + line.quantity * line.costPrice, 0);
	$('purchaseOrderTotal').textContent = `Purchase total: ${currency(total)}`;
}

function addPurchaseLine() {
	const product = store.products.find((item) => String(item.id) === $('purchaseProduct').value);
	const quantity = Number($('purchaseQuantity').value);
	const costPrice = Number($('purchaseCost').value);
	const location = $('purchaseLocation').value.trim() || product?.location || 'Main warehouse';
	if (!product) { toast('Choose a product first.', 'warning'); $('purchaseProduct').focus(); return; }
	if (!Number.isFinite(quantity) || quantity <= 0) { toast('Enter a quantity greater than zero.', 'warning'); $('purchaseQuantity').focus(); return; }
	if (!Number.isFinite(costPrice) || costPrice < 0) { toast('Enter a valid unit cost.', 'warning'); $('purchaseCost').focus(); return; }
	purchaseLines.push({ productId: product.id, name: product.name, quantity, location, costPrice });
	$('purchaseQuantity').value = '';
	renderPurchaseLines();
}

function statusBadge(status) {
	const label = status || 'pending';
	const classes = label === 'completed' || label === 'received' ? 'bg-positive-soft text-positive' : label === 'cancelled' ? 'bg-panel-muted text-muted' : 'bg-warning-soft text-warning';
	return `<span class="inline-flex rounded-full px-2 py-1 text-[10px] font-semibold ${classes}">${escapeHtml(label.charAt(0).toUpperCase() + label.slice(1))}</span>`;
}

function renderSalesOrders() {
	const rows = $('salesOrderRows');
	const orders = [...store.orders].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
	$('salesOrderCount').textContent = number(orders.length);
	$('processingOrderCount').textContent = number(orders.filter((order) => ['processing', 'pending'].includes(order.status || 'pending')).length);
	if (!orders.length) {
		rows.innerHTML = '<tr><td colspan="7" class="px-5 py-12 text-center"><strong class="block text-xs font-semibold text-ink">No sales orders yet</strong><span class="mt-1 block text-[11px] text-muted">Create an order to issue stock and begin order tracking.</span></td></tr>';
		return;
	}
	rows.innerHTML = orders.map((order) => {
		const lines = Array.isArray(order.lines) ? order.lines : [];
		const total = typeof order.total === 'number' ? currency(order.total) : (Number.isFinite(Number(order.total)) ? currency(Number(order.total)) : String(order.total || '—'));
		const itemCount = lines.length ? `${number(lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0))} units · ${number(lines.length)} lines` : String(order.items || 'Legacy order');
		const status = order.status || 'pending';
		const actions = status === 'cancelled' ? '—' : `<div class="flex justify-end gap-1">${status !== 'completed' ? `<button type="button" class="salesStatus rounded-md px-2 py-1.5 text-[10px] font-semibold text-brand hover:bg-brand-soft" data-id="${escapeHtml(order.id)}" data-status="completed">Complete</button>` : ''}<button type="button" class="salesStatus rounded-md px-2 py-1.5 text-[10px] font-semibold text-danger hover:bg-danger-soft" data-id="${escapeHtml(order.id)}" data-status="cancelled">Cancel</button></div>`;
		return `<tr class="hover:bg-panel-muted/60"><td class="whitespace-nowrap px-4 py-3.5 font-semibold text-ink sm:px-5">${escapeHtml(order.id)}</td><td class="max-w-[180px] truncate px-3 py-3.5 text-ink">${escapeHtml(order.customer || '—')}</td><td class="max-w-[220px] truncate px-3 py-3.5 text-muted">${escapeHtml(itemCount)}</td><td class="whitespace-nowrap px-3 py-3.5 text-right font-medium text-ink">${escapeHtml(total)}</td><td class="px-3 py-3.5">${statusBadge(status)}</td><td class="whitespace-nowrap px-3 py-3.5 text-muted">${escapeHtml(formatDate(order.createdAt))}</td><td class="px-4 py-3.5 text-right">${actions}</td></tr>`;
	}).join('');
}

function renderPurchaseOrders() {
	const rows = $('purchaseOrderRows');
	const orders = [...store.purchaseOrders].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
	$('draftPurchaseCount').textContent = number(orders.filter((order) => order.status === 'draft').length);
	if (!orders.length) {
		rows.innerHTML = '<tr><td colspan="7" class="px-5 py-12 text-center"><strong class="block text-xs font-semibold text-ink">No purchase orders yet</strong><span class="mt-1 block text-[11px] text-muted">Create a supplier order, then confirm its receipt when stock arrives.</span></td></tr>';
		return;
	}
	rows.innerHTML = orders.map((order) => {
		const lines = Array.isArray(order.lines) ? order.lines : [];
		const itemCount = `${number(lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0))} units · ${number(lines.length)} lines`;
		const actions = order.status === 'draft' ? `<div class="flex justify-end gap-1"><button type="button" class="purchaseStatus rounded-md px-2 py-1.5 text-[10px] font-semibold text-brand hover:bg-brand-soft" data-id="${escapeHtml(order.id)}" data-status="received">Mark received</button><button type="button" class="purchaseStatus rounded-md px-2 py-1.5 text-[10px] font-semibold text-danger hover:bg-danger-soft" data-id="${escapeHtml(order.id)}" data-status="cancelled">Cancel</button></div>` : '—';
		return `<tr class="hover:bg-panel-muted/60"><td class="whitespace-nowrap px-4 py-3.5 font-semibold text-ink sm:px-5">${escapeHtml(order.id)}</td><td class="px-3 py-3.5 text-ink">${escapeHtml(supplierName(order.supplierId))}</td><td class="px-3 py-3.5 text-muted">${escapeHtml(itemCount)}</td><td class="whitespace-nowrap px-3 py-3.5 text-right font-medium text-ink">${escapeHtml(currency(order.total))}</td><td class="px-3 py-3.5">${statusBadge(order.status)}</td><td class="whitespace-nowrap px-3 py-3.5 text-muted">${escapeHtml(formatDate(order.createdAt))}</td><td class="px-4 py-3.5 text-right">${actions}</td></tr>`;
	}).join('');
}

function startSalesOrder() {
	salesLines = [];
	$('salesOrderForm').reset();
	$('salesOrderId').value = createId('SO', store.orders);
	$('salesOrderError').classList.add('hidden');
	$('salesProduct').value = '';
	$('salesLocation').innerHTML = '<option value="Main warehouse">Main warehouse</option>';
	$('salesAvailability').textContent = '';
	$('salesUnitPrice').value = '';
	$('salesQuantity').value = '';
	renderSalesLines();
	$('salesOrderDialog').showModal();
	$('salesCustomer').focus();
}

function startPurchaseOrder() {
	purchaseLines = [];
	$('purchaseOrderForm').reset();
	$('purchaseOrderId').value = createId('PO', store.purchaseOrders);
	$('purchaseOrderError').classList.add('hidden');
	$('purchaseLocation').value = 'Main warehouse';
	$('purchaseQuantity').value = '';
	$('purchaseCost').value = '';
	renderPurchaseLines();
	$('purchaseOrderDialog').showModal();
}

async function submitSalesOrder(event) {
	event.preventDefault();
	if (!event.currentTarget.reportValidity()) return;
	const error = $('salesOrderError');
	error.classList.add('hidden');
	if (!salesLines.length) { error.textContent = 'Add at least one product line before creating this order.'; error.classList.remove('hidden'); error.focus(); return; }
	const payload = { id: $('salesOrderId').value.trim(), customer: $('salesCustomer').value.trim(), lines: salesLines };
	const button = $('saveSalesOrder');
	setButtonBusy(button, true, 'Creating…');
	try {
		await request('/orders', { method: 'POST', body: payload });
		$('salesOrderDialog').close();
		toast('Sales order created and stock issued', 'success');
		await refresh();
	} catch (e) {
		error.textContent = e.message;
		error.classList.remove('hidden');
		error.focus();
	} finally { setButtonBusy(button, false); button.textContent = 'Create order'; }
}

async function submitPurchaseOrder(event) {
	event.preventDefault();
	if (!event.currentTarget.reportValidity()) return;
	const error = $('purchaseOrderError');
	error.classList.add('hidden');
	if (!purchaseLines.length) { error.textContent = 'Add at least one purchase line before saving this order.'; error.classList.remove('hidden'); error.focus(); return; }
	const payload = { id: $('purchaseOrderId').value.trim(), supplierId: $('purchaseSupplier').value, lines: purchaseLines };
	const button = $('savePurchaseOrder');
	setButtonBusy(button, true, 'Saving…');
	try {
		await request('/purchase-orders', { method: 'POST', body: payload });
		$('purchaseOrderDialog').close();
		toast('Purchase order saved as a draft', 'success');
		await refresh();
	} catch (e) {
		error.textContent = e.message;
		error.classList.remove('hidden');
		error.focus();
	} finally { setButtonBusy(button, false); button.textContent = 'Save purchase order'; }
}

async function updateOrderStatus(event, purchase = false) {
	const button = event.target.closest(purchase ? '.purchaseStatus' : '.salesStatus');
	if (!button) return;
	const status = button.dataset.status;
	const order = (purchase ? store.purchaseOrders : store.orders).find((item) => String(item.id) === button.dataset.id);
	if (!order) return;
	const message = purchase
		? status === 'received' ? `Receive purchase order ${order.id}? This adds the listed quantities to stock.` : `Cancel purchase order ${order.id}?`
		: status === 'cancelled' ? `Cancel order ${order.id}? Its sold quantities will be returned to stock.` : `Mark order ${order.id} as completed?`;
	if (!window.confirm(message)) return;
	try {
		await request(`${purchase ? '/purchase-orders' : '/orders'}/${encodeURIComponent(order.id)}`, { method: 'PATCH', body: { status } });
		toast(purchase ? (status === 'received' ? 'Purchase received and stock updated' : 'Purchase order cancelled') : (status === 'cancelled' ? 'Order cancelled and stock returned' : 'Order completed'), 'success');
		await refresh();
	} catch (error) { toast(error.message, 'error'); }
}

async function refresh() {
	resetStoreCache();
	store = await loadStore();
	renderSalesOrders();
	renderPurchaseOrders();
	void updateHeaderAlerts();
}

function populateSuppliers() {
	$('purchaseSupplier').innerHTML = '<option value="">Select supplier (optional)</option>' + store.suppliers.map((supplier) => `<option value="${escapeHtml(supplier.id)}">${escapeHtml(supplier.name)}</option>`).join('');
}

export async function initOrders() {
	try {
		store = await loadStore();
		renderSalesOrders();
		renderPurchaseOrders();
		populateSuppliers();
		renderProductOptions('salesProduct');
		renderProductOptions('purchaseProduct');
		$('newSalesOrder').addEventListener('click', startSalesOrder);
		$('newPurchaseOrder').addEventListener('click', startPurchaseOrder);
		$('closeSalesDialog').addEventListener('click', () => $('salesOrderDialog').close());
		$('cancelSalesOrder').addEventListener('click', () => $('salesOrderDialog').close());
		$('closePurchaseDialog').addEventListener('click', () => $('purchaseOrderDialog').close());
		$('cancelPurchaseOrder').addEventListener('click', () => $('purchaseOrderDialog').close());
		$('salesProduct').addEventListener('change', updateSalesProductPrice);
		$('salesLocation').addEventListener('change', updateSalesAvailability);
		$('addSalesLine').addEventListener('click', addSalesLine);
		$('addPurchaseLine').addEventListener('click', addPurchaseLine);
		$('purchaseProduct').addEventListener('change', () => {
			const product = store.products.find((item) => String(item.id) === $('purchaseProduct').value);
			if (product) { $('purchaseCost').value = Number(product.costPrice || 0).toFixed(2); $('purchaseLocation').value = product.location || 'Main warehouse'; }
		});
		$('salesOrderForm').addEventListener('submit', submitSalesOrder);
		$('purchaseOrderForm').addEventListener('submit', submitPurchaseOrder);
		$('salesLineRows').addEventListener('click', (event) => {
			const button = event.target.closest('.removeSalesLine');
			if (button) { salesLines.splice(Number(button.dataset.index), 1); renderSalesLines(); }
		});
		$('purchaseLineRows').addEventListener('click', (event) => {
			const button = event.target.closest('.removePurchaseLine');
			if (button) { purchaseLines.splice(Number(button.dataset.index), 1); renderPurchaseLines(); }
		});
		$('salesOrderRows').addEventListener('click', (event) => void updateOrderStatus(event, false));
		$('purchaseOrderRows').addEventListener('click', (event) => void updateOrderStatus(event, true));
	} catch (error) { toast(error.message, 'error'); }
}
