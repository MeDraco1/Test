import { request, loadStore, resetStoreCache, escapeHtml } from './store.js';
import { currency, number, formatDate, toast, setButtonBusy } from './ui.js';

let store;
const $ = (id) => document.getElementById(id);

function supplierStats(supplier) {
	const products = store.products.filter((product) => String(product.supplier || '') === String(supplier.id));
	const orders = store.purchaseOrders.filter((order) => String(order.supplierId || '') === String(supplier.id));
	const received = orders.filter((order) => order.status === 'received');
	const spent = received.reduce((sum, order) => sum + (Number(order.total) || 0), 0);
	const latest = received.map((order) => order.receivedAt || order.createdAt).filter(Boolean).sort((a, b) => new Date(b) - new Date(a))[0];
	return { products, orders, spent, latest };
}

function render() {
	const query = $('supplierSearch').value.trim().toLocaleLowerCase();
	const rows = store.suppliers.filter((supplier) => [supplier.id, supplier.name, supplier.email, supplier.phone].some((value) => String(value || '').toLocaleLowerCase().includes(query)))
		.sort((a, b) => String(a.name).localeCompare(String(b.name)));
	$('supplierCount').textContent = number(store.suppliers.length);
	$('supplierOrderCount').textContent = number(store.purchaseOrders.length);
	$('supplierSpend').textContent = currency(store.purchaseOrders.filter((order) => order.status === 'received').reduce((sum, order) => sum + (Number(order.total) || 0), 0));
	const body = $('supplierRows');
	if (!rows.length) {
		body.innerHTML = `<tr><td colspan="7" class="px-5 py-12 text-center"><strong class="block text-xs font-semibold text-ink">${query ? 'No suppliers match' : 'No suppliers added'}</strong><span class="mt-1 block text-[11px] text-muted">${query ? 'Try a different search.' : 'Add a supplier to connect products and purchase orders.'}</span></td></tr>`;
		return;
	}
	body.innerHTML = rows.map((supplier) => {
		const stats = supplierStats(supplier);
		return `<tr class="hover:bg-panel-muted/60"><td class="px-4 py-3.5 sm:px-5"><div class="flex items-center gap-3"><span class="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-[11px] font-semibold text-brand-strong">${escapeHtml(String(supplier.name || '?').trim().slice(0, 1).toUpperCase())}</span><span class="min-w-0"><strong class="block max-w-[220px] truncate text-xs font-semibold text-ink">${escapeHtml(supplier.name)}</strong><span class="mt-0.5 block text-[10px] text-muted">${escapeHtml(supplier.id)}</span></span></div></td><td class="px-3 py-3.5"><span class="block max-w-[220px] truncate text-[11px] text-ink">${escapeHtml(supplier.email || '—')}</span><span class="mt-0.5 block text-[10px] text-muted">${escapeHtml(supplier.phone || 'No phone')}</span></td><td class="px-3 py-3.5 text-right text-ink">${number(stats.products.length)}</td><td class="px-3 py-3.5 text-right text-ink">${number(stats.orders.length)}</td><td class="whitespace-nowrap px-3 py-3.5 text-right font-medium text-ink">${escapeHtml(currency(stats.spent))}</td><td class="whitespace-nowrap px-3 py-3.5 text-muted">${escapeHtml(formatDate(stats.latest))}</td><td class="px-4 py-3.5"><div class="flex justify-end gap-1"><button type="button" class="supplierAction rounded-md px-2.5 py-1.5 text-[10px] font-semibold text-brand hover:bg-brand-soft" data-action="edit" data-id="${escapeHtml(supplier.id)}">Edit</button><button type="button" class="supplierAction rounded-md px-2.5 py-1.5 text-[10px] font-semibold text-danger hover:bg-danger-soft" data-action="delete" data-id="${escapeHtml(supplier.id)}">Delete</button></div></td></tr>`;
	}).join('');
}

function openSupplier(supplier = null) {
	const form = $('supplierForm');
	form.reset();
	form.dataset.editId = '';
	$('supplierError').classList.add('hidden');
	$('supplierDialogTitle').textContent = supplier ? 'Edit supplier' : 'Add supplier';
	$('saveSupplierButton').textContent = supplier ? 'Save changes' : 'Save supplier';
	$('supplierId').value = supplier?.id || `SUP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
	$('supplierId').readOnly = Boolean(supplier);
	$('supplierName').value = supplier?.name || '';
	$('supplierEmail').value = supplier?.email || '';
	$('supplierPhone').value = supplier?.phone || '';
	$('supplierAddress').value = supplier?.address || '';
	form.dataset.editId = supplier ? String(supplier.id) : '';
	$('supplierDialog').showModal();
	$('supplierName').focus();
}

async function saveSupplier(event) {
	event.preventDefault();
	const form = event.currentTarget;
	if (!form.reportValidity()) return;
	const payload = Object.fromEntries(new FormData(form).entries());
	for (const key of Object.keys(payload)) payload[key] = String(payload[key]).trim();
	const error = $('supplierError');
	error.classList.add('hidden');
	const button = $('saveSupplierButton');
	setButtonBusy(button, true, 'Saving…');
	try {
		if (form.dataset.editId) await request(`/suppliers/${encodeURIComponent(form.dataset.editId)}`, { method: 'PUT', body: payload });
		else await request('/suppliers', { method: 'POST', body: payload });
		$('supplierDialog').close();
		toast(form.dataset.editId ? 'Supplier updated' : 'Supplier added', 'success');
		await refresh();
	} catch (e) {
		error.textContent = e.message;
		error.classList.remove('hidden');
		error.focus();
	} finally { setButtonBusy(button, false); button.textContent = form.dataset.editId ? 'Save changes' : 'Save supplier'; }
}

async function deleteSupplier(supplier) {
	if (!window.confirm(`Delete supplier “${supplier.name}”?`)) return;
	try {
		await request(`/suppliers/${encodeURIComponent(supplier.id)}`, { method: 'DELETE' });
		toast('Supplier deleted', 'success');
		await refresh();
	} catch (error) { toast(error.message, 'error'); }
}

async function refresh() {
	resetStoreCache();
	store = await loadStore();
	render();
}

export async function initSuppliers() {
	try {
		store = await loadStore();
		render();
		$('addSupplierButton').addEventListener('click', () => openSupplier());
		$('closeSupplierDialog').addEventListener('click', () => $('supplierDialog').close());
		$('cancelSupplierForm').addEventListener('click', () => $('supplierDialog').close());
		$('supplierForm').addEventListener('submit', saveSupplier);
		$('supplierSearch').addEventListener('input', render);
		$('supplierRows').addEventListener('click', (event) => {
			const button = event.target.closest('.supplierAction');
			if (!button) return;
			const supplier = store.suppliers.find((item) => String(item.id) === button.dataset.id);
			if (!supplier) return;
			if (button.dataset.action === 'edit') openSupplier(supplier);
			if (button.dataset.action === 'delete') void deleteSupplier(supplier);
		});
	} catch (error) { toast(error.message, 'error'); }
}
