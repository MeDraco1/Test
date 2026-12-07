import { request, loadStore, resetStoreCache, escapeHtml, csvRows, csvEscape, downloadBlob } from './store.js';
import { currency, number, stockStatus, toast, setButtonBusy, updateHeaderAlerts } from './ui.js';

const PAGE_SIZE = 25;
let store;
let filtered = [];
let currentPage = 1;
let selected = new Set();
let pendingImport = [];

const $ = (selector) => document.querySelector(selector);
const $id = (id) => document.getElementById(id);

function safeImage(url) {
	return /^https?:\/\//i.test(String(url || '')) ? String(url) : '';
}

function uniqueCategories() {
	return [...new Set(store.products.map((item) => String(item.category || 'Uncategorized').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function syncQueryToUrl() {
	const params = new URLSearchParams(location.search);
	const q = $id('inventorySearch').value.trim();
	const stock = $id('stockFilter').value;
	const category = $id('categoryFilter').value;
	const status = $id('statusFilter').value;
	q ? params.set('q', q) : params.delete('q');
	stock === 'all' ? params.delete('stock') : params.set('stock', stock);
	category === 'all' ? params.delete('category') : params.set('category', category);
	status === 'all' ? params.delete('status') : params.set('status', status);
	const query = params.toString();	history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}`);
}

function applyFilters() {
	const query = $id('inventorySearch').value.trim().toLocaleLowerCase();
	const stock = $id('stockFilter').value;
	const category = $id('categoryFilter').value;
	const status = $id('statusFilter').value;
	const sort = $id('sortFilter').value;
	filtered = store.products.filter((product) => {
		const matchesQuery = !query || [product.id, product.sku, product.barcode, product.name, product.category, product.supplier].some((value) => String(value || '').toLocaleLowerCase().includes(query));
		const quantity = Number(product.quantity) || 0;
		const reorder = Number(product.reorderLevel) || 0;
		const matchesStock = stock === 'all' || (stock === 'low' && quantity > 0 && quantity <= reorder) || (stock === 'out' && quantity <= 0) || (stock === 'healthy' && quantity > reorder);
		return matchesQuery && matchesStock && (category === 'all' || String(product.category || 'Uncategorized') === category) && (status === 'all' || String(product.status || 'active') === status);
	});
	filtered.sort((a, b) => {
		if (sort === 'name') return String(a.name).localeCompare(String(b.name));
		if (sort === 'quantity-asc') return Number(a.quantity) - Number(b.quantity);
		if (sort === 'quantity-desc') return Number(b.quantity) - Number(a.quantity);
		if (sort === 'value-desc') return Number(b.costPrice) * Number(b.quantity) - Number(a.costPrice) * Number(a.quantity);
		return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
	});
	currentPage = Math.min(currentPage, Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)));
	renderTable();
	updateStats();
	syncQueryToUrl();
}

function renderTable() {
	const body = $id('inventoryRows');
	const start = (currentPage - 1) * PAGE_SIZE;
	const visible = filtered.slice(start, start + PAGE_SIZE);
	if (!filtered.length) {
		body.innerHTML = '<tr><td colspan="8" class="px-5 py-14 text-center"><strong class="block text-sm font-semibold text-ink">No matching products</strong><span class="mt-1 block text-xs text-muted">Adjust the filters or add a product to the catalog.</span></td></tr>';
	} else {
		body.innerHTML = visible.map((product) => {
			const id = String(product.id);
			const stock = stockStatus(product);
			const image = safeImage(product.image);
			const selectedChecked = selected.has(id) ? 'checked' : '';
			return `<tr class="transition-colors hover:bg-panel-muted/60">
				<td class="px-4 py-3"><input type="checkbox" class="productCheckbox size-4 rounded border-line accent-brand" data-id="${escapeHtml(id)}" aria-label="Select ${escapeHtml(product.name)}" ${selectedChecked} /></td>
				<td class="px-3 py-3"><div class="flex min-w-0 items-center gap-3"><span class="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-brand-soft text-[11px] font-semibold text-brand-strong">${image ? `<img src="${escapeHtml(image)}" alt="" width="36" height="36" loading="lazy" class="size-9 object-cover" />` : escapeHtml(String(product.name || '?').slice(0, 1).toUpperCase())}</span><span class="min-w-0"><strong class="block max-w-[260px] truncate text-xs font-semibold text-ink">${escapeHtml(product.name)}</strong><span class="mt-0.5 block truncate text-[10px] text-muted">ID ${escapeHtml(id)}${product.variant ? ` · ${escapeHtml(product.variant)}` : ''}</span></span></div></td>
				<td class="px-3 py-3"><strong class="block text-[11px] font-medium text-ink">${escapeHtml(product.sku || id)}</strong><span class="mt-0.5 block text-[10px] text-muted">${escapeHtml(product.category || 'Uncategorized')}</span></td>
				<td class="px-3 py-3 text-right"><strong class="text-xs font-semibold text-ink">${escapeHtml(number(product.quantity))}</strong><span class="ml-1 text-[10px] text-muted">${escapeHtml(product.unit || 'unit')}</span><span class="mt-0.5 block text-[10px] text-muted">Reorder at ${escapeHtml(number(product.reorderLevel))}</span></td>
				<td class="px-3 py-3"><span class="inline-flex rounded-full px-2 py-1 text-[10px] font-semibold ${stock.className}">${escapeHtml(stock.label)}</span></td>
				<td class="whitespace-nowrap px-3 py-3 text-right text-xs text-muted">${escapeHtml(currency(product.costPrice))}</td>
				<td class="whitespace-nowrap px-3 py-3 text-right text-xs font-medium text-ink">${escapeHtml(currency(product.base))}</td>
				<td class="px-4 py-3"><div class="flex justify-end gap-1"><button type="button" class="rowAction grid size-8 place-items-center rounded-md text-muted hover:bg-panel-muted hover:text-ink" data-action="edit" data-id="${escapeHtml(id)}" aria-label="Edit ${escapeHtml(product.name)}" title="Edit"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button><button type="button" class="rowAction grid size-8 place-items-center rounded-md text-muted hover:bg-panel-muted hover:text-ink" data-action="duplicate" data-id="${escapeHtml(id)}" aria-label="Duplicate ${escapeHtml(product.name)}" title="Duplicate"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 8V4h12v12h-4M4 8h12v12H4z"/></svg></button><button type="button" class="rowAction grid size-8 place-items-center rounded-md text-muted hover:bg-danger-soft hover:text-danger" data-action="delete" data-id="${escapeHtml(id)}" aria-label="Delete ${escapeHtml(product.name)}" title="Delete"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3"/></svg></button></div></td>
			</tr>`;
		}).join('');
	}
	const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
	$id('inventoryRange').textContent = filtered.length ? `Showing ${number(start + 1)}–${number(Math.min(start + PAGE_SIZE, filtered.length))} of ${number(filtered.length)} products` : '0 products';
	$id('pageLabel').textContent = `Page ${number(currentPage)} of ${number(totalPages)}`;
	$id('previousPage').disabled = currentPage <= 1;
	$id('nextPage').disabled = currentPage >= totalPages;
	const visibleIds = visible.map((product) => String(product.id));
	const selectVisible = $id('selectVisible');
	selectVisible.checked = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));
	selectVisible.indeterminate = visibleIds.some((id) => selected.has(id)) && !selectVisible.checked;
	updateBulkToolbar();
}

function updateStats() {
	const products = store.products;
	const low = products.filter((product) => Number(product.quantity) <= (Number(product.reorderLevel) || 0)).length;
	const value = products.reduce((sum, product) => sum + (Number(product.costPrice) || 0) * (Number(product.quantity) || 0), 0);
	$id('inventoryTotalCount').textContent = number(products.length);
	$id('inventoryLowCount').textContent = number(low);
	$id('inventoryValue').textContent = currency(value);
}

function updateBulkToolbar() {
	const toolbar = $id('bulkToolbar');
	toolbar.classList.toggle('hidden', selected.size === 0);
	toolbar.classList.toggle('flex', selected.size > 0);
	$id('selectedCount').textContent = `${number(selected.size)} selected`;
}

function populateCategories() {
	const select = $id('categoryFilter');
	const current = select.value;
	select.innerHTML = '<option value="all">All categories</option>' + uniqueCategories().map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join('');
	select.value = [...select.options].some((option) => option.value === current) ? current : 'all';
}

function populateSuppliers(selectedId = '') {
	const select = $id('productSupplier');
	select.innerHTML = '<option value="">No supplier</option>' + store.suppliers.map((supplier) => `<option value="${escapeHtml(supplier.id)}">${escapeHtml(supplier.name)}</option>`).join('');
	select.value = selectedId;
}

function openProductForm(product = null, duplicate = false) {
	const form = $id('productForm');
	const error = $id('productFormError');
	form.reset();
	error.classList.add('hidden');
	form.dataset.editId = '';
	$id('productDialogTitle').textContent = product ? (duplicate ? 'Duplicate product' : 'Edit product') : 'Add product';
	$id('saveProductButton').textContent = product && !duplicate ? 'Save changes' : 'Save product';
	$id('productId').readOnly = Boolean(product && !duplicate);
	$id('initialQuantityWrap').classList.toggle('hidden', Boolean(product && !duplicate));
	$id('productLocation').value = product?.location || 'Main warehouse';
	populateSuppliers(product?.supplier || '');
	if (product) {
		const copy = duplicate;
		const newId = copy ? makeCopyId(product.id) : product.id;
		$id('productId').value = newId;
		$id('productSku').value = copy ? makeCopySku(product.sku || product.id) : (product.sku || '');
		$id('productBarcode').value = copy ? '' : (product.barcode || '');
		$id('productName').value = copy ? `${product.name} copy` : product.name;
		$id('productStatus').value = copy ? 'draft' : (product.status || 'active');
		$id('productCategory').value = product.category || '';
		$id('productSubcategory').value = product.subcategory || '';
		$id('productUnit').value = product.unit || 'unit';
		$id('productReorder').value = product.reorderLevel ?? 5;
		$id('productQuantity').value = copy ? 0 : (product.quantity ?? 0);
		$id('productCost').value = product.costPrice ?? 0;
		$id('productSelling').value = product.base ?? 0;
		$id('productTax').value = (Number(product.tax) || 0) * 100;
		$id('productDiscount').value = (Number(product.discount) || 0) * 100;
		$id('productVariant').value = copy ? (product.variant || '') : (product.variant || '');
		$id('productBatch').value = copy ? '' : (product.batch || '');
		$id('productExpiry').value = copy ? '' : (product.expiryDate || '');
		$id('productImage').value = copy ? (product.image || '') : (product.image || '');
		$id('productDescription').value = copy ? (product.description || '') : (product.description || '');
		form.dataset.editId = copy ? '' : String(product.id);
	}
	$id('productDialog').showModal();
	requestAnimationFrame(() => $id('productName').focus());
}

function makeCopyId(id) {
	const base = `${id}-COPY`.slice(0, 80);
	let candidate = base;
	let index = 2;
	while (store.products.some((product) => String(product.id).toLowerCase() === candidate.toLowerCase())) {
		candidate = `${base.slice(0, 75)}-${index++}`;
	}
	return candidate;
}

function makeCopySku(sku) {
	const base = `${sku}-COPY`.slice(0, 100);
	let candidate = base;
	let index = 2;
	while (store.products.some((product) => String(product.sku || '').toLowerCase() === candidate.toLowerCase())) candidate = `${base.slice(0, 94)}-${index++}`;
	return candidate;
}

async function submitProduct(event) {
	event.preventDefault();
	const form = event.currentTarget;
	if (!form.reportValidity()) return;
	const data = new FormData(form);
	const value = (key) => String(data.get(key) ?? '').trim();
	const product = {
		id: value('id'), sku: value('sku'), barcode: value('barcode'), name: value('name'), status: value('status'),
		category: value('category') || 'Uncategorized', subcategory: value('subcategory'), unit: value('unit') || 'unit',
		location: value('location') || 'Main warehouse', supplier: value('supplier'), reorderLevel: Number(value('reorderLevel') || 0),
		costPrice: Number(value('costPrice') || 0), base: Number(value('base') || 0), tax: Number(value('tax') || 0) / 100,
		discount: Number(value('discount') || 0) / 100, variant: value('variant'), batch: value('batch'), expiryDate: value('expiryDate'),
		image: value('image'), description: value('description'),
	};
	if (!form.dataset.editId) product.quantity = Number(value('quantity') || 0);
	const error = $id('productFormError');
	error.classList.add('hidden');
	const button = $id('saveProductButton');
	setButtonBusy(button, true, 'Saving…');
	try {
		const editId = form.dataset.editId;
		if (editId) await request(`/products/${encodeURIComponent(editId)}`, { method: 'PUT', body: product });
		else await request('/products', { method: 'POST', body: product });
		$id('productDialog').close();
		toast(editId ? 'Product updated' : 'Product added', 'success');
		await refreshStore();
	} catch (e) {
		const details = Array.isArray(e.details) && e.details.length ? ` ${e.details.join(' ')}` : '';
		error.textContent = `${e.message}${details}`;
		error.classList.remove('hidden');
		error.focus();
	} finally {
		setButtonBusy(button, false);
		// The submit label depends on create/edit mode, so restore it after setButtonBusy.
		button.textContent = form.dataset.editId ? 'Save changes' : 'Save product';
	}
}

async function refreshStore() {
	resetStoreCache();
	store = await loadStore();
	selected.clear();
	populateCategories();
	applyFilters();
	void updateHeaderAlerts();
}

async function deleteProduct(id) {
	const product = store.products.find((item) => String(item.id) === id);
	if (!product || !window.confirm(`Delete “${product.name}”? Stock movement history will remain in the audit log.`)) return;
	try {
		await request(`/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
		toast('Product deleted', 'success');
		await refreshStore();
	} catch (e) { toast(e.message, 'error'); }
}

async function bulkStatus(status) {
	const items = store.products.filter((product) => selected.has(String(product.id)));
	if (!items.length) return;
	if (!window.confirm(`Set ${items.length} selected ${items.length === 1 ? 'product' : 'products'} to ${status}?`)) return;
	let updated = 0;
	const failures = [];
	for (const product of items) {
		try {
			await request(`/products/${encodeURIComponent(product.id)}`, { method: 'PUT', body: { ...product, status } });
			updated++;
		} catch (error) { failures.push(`${product.id}: ${error.message}`); }
	}
	await refreshStore();
	if (failures.length) toast(`${updated} updated; ${failures.length} failed`, 'warning', failures.slice(0, 3).join(' · '));
	else toast(`${updated} products updated`, 'success');
}

async function bulkDelete() {
	const items = store.products.filter((product) => selected.has(String(product.id)));
	if (!items.length || !window.confirm(`Permanently delete ${items.length} selected ${items.length === 1 ? 'product' : 'products'}? This cannot be undone.`)) return;
	let removed = 0;
	const failures = [];
	for (const product of items) {
		try { await request(`/products/${encodeURIComponent(product.id)}`, { method: 'DELETE' }); removed++; }
		catch (error) { failures.push(`${product.id}: ${error.message}`); }
	}
	await refreshStore();
	if (failures.length) toast(`${removed} deleted; ${failures.length} failed`, 'warning', failures.slice(0, 3).join(' · '));
	else toast(`${removed} products deleted`, 'success');
}

function exportProducts(format) {
	if (!store.products.length) { toast('There are no products to export.', 'warning'); return; }
	const headers = ['Product ID', 'SKU', 'Barcode', 'Name', 'Category', 'Subcategory', 'Description', 'Quantity', 'Unit', 'Location', 'Cost Price', 'Selling Price', 'Tax Rate', 'Discount', 'Reorder Level', 'Supplier', 'Status', 'Variant', 'Batch', 'Expiry Date'];
	const rows = store.products.map((product) => [product.id, product.sku, product.barcode, product.name, product.category, product.subcategory, product.description, product.quantity, product.unit, product.location, product.costPrice, product.base, Number(product.tax || 0) * 100, Number(product.discount || 0) * 100, product.reorderLevel, product.supplier, product.status, product.variant, product.batch, product.expiryDate]);
	if (format === 'csv') {
		const content = '\ufeff' + [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
		downloadBlob('inventory-products.csv', content, 'text/csv;charset=utf-8');
		toast('CSV export is ready', 'success');
		return;
	}
	void (async () => {
		try {
			const XLSX = await import('xlsx');
			const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
			const workbook = XLSX.utils.book_new();
			XLSX.utils.book_append_sheet(workbook, worksheet, 'Inventory');
			XLSX.writeFile(workbook, 'inventory-products.xlsx');
			toast('Excel export is ready', 'success');
		} catch (error) { toast(`Excel export failed: ${error.message}`, 'error'); }
	})();
}

function downloadTemplate() {
	const headers = ['Product ID', 'SKU', 'Name', 'Category', 'Quantity', 'Unit', 'Cost Price', 'Selling Price', 'Tax Rate', 'Discount', 'Reorder Level', 'Location', 'Status'];
	downloadBlob('inventory-import-template.csv', '\ufeff' + headers.map(csvEscape).join(',') + '\r\n', 'text/csv;charset=utf-8');
}

function headerIndex(headers, aliases) {
	const normalized = headers.map((value) => String(value).trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
	for (const alias of aliases.map((value) => value.toLowerCase())) {
		const index = normalized.findIndex((value) => value === alias || value.startsWith(`${alias} `));
		if (index >= 0) return index;
	}
	return -1;
}

function getCell(row, headers, aliases) {
	const index = headerIndex(headers, aliases);
	return index < 0 ? '' : String(row[index] ?? '').trim();
}

function parsePercent(value, label, errors) {
	if (!value) return 0;
	const isPercent = String(value).includes('%');
	const parsed = Number.parseFloat(String(value).replace('%', '').trim());
	if (!Number.isFinite(parsed) || parsed < 0) { errors.push(`${label} must be 0–100%.`); return 0; }
	const ratio = (isPercent || parsed > 1) ? parsed / 100 : parsed;
	if (ratio > 1) errors.push(`${label} must be 0–100%.`);
	return ratio;
}

function buildImportRows(matrix) {
	const headers = (matrix[0] || []).map((value) => String(value).trim());
	const idIndex = headerIndex(headers, ['product id', 'id']);
	const nameIndex = headerIndex(headers, ['product name', 'name']);
	if (idIndex < 0 || nameIndex < 0) throw new Error('The first row must include Product ID and Name columns. Download the template for the supported column names.');
	const existingIds = new Set(store.products.map((item) => String(item.id).toLocaleLowerCase()));
	const existingSkus = new Set(store.products.map((item) => String(item.sku || item.id).toLocaleLowerCase()));
	const seenIds = new Set();
	const seenSkus = new Set();
	return matrix.slice(1).map((row, index) => {
		const errors = [];
		const id = getCell(row, headers, ['product id', 'id']);
		const name = getCell(row, headers, ['product name', 'name']);
		const sku = getCell(row, headers, ['sku']) || id;
		if (!id) errors.push('Product ID is required.');
		if (!name) errors.push('Name is required.');
		const normalizedId = id.toLocaleLowerCase();
		const normalizedSku = sku.toLocaleLowerCase();
		if (existingIds.has(normalizedId) || seenIds.has(normalizedId)) errors.push(`Duplicate Product ID “${id}”.`);
		if (existingSkus.has(normalizedSku) || seenSkus.has(normalizedSku)) errors.push(`Duplicate SKU “${sku}”.`);
		const numeric = (aliases, label, fallback = 0) => {
			const value = getCell(row, headers, aliases);
			if (value === '') return fallback;
			const result = Number(value);
			if (!Number.isFinite(result) || result < 0) { errors.push(`${label} must be a non-negative number.`); return fallback; }
			return result;
		};
		const base = numeric(['selling price', 'base price', 'price'], 'Selling price', 0);
		const product = {
			id, sku, barcode: getCell(row, headers, ['barcode']), name,
			category: getCell(row, headers, ['category']) || 'Uncategorized',
			subcategory: getCell(row, headers, ['subcategory']), description: getCell(row, headers, ['description']),
			quantity: numeric(['quantity', 'stock', 'stock quantity'], 'Quantity', 0),
			unit: getCell(row, headers, ['unit of measure', 'unit']) || 'unit',
			location: getCell(row, headers, ['location', 'warehouse']) || 'Main warehouse',
			costPrice: numeric(['cost price', 'purchase price', 'unit cost'], 'Cost price', base), base,
			tax: parsePercent(getCell(row, headers, ['tax rate', 'tax']), 'Tax rate', errors),
			discount: parsePercent(getCell(row, headers, ['discount']), 'Discount', errors),
			reorderLevel: numeric(['reorder level', 'reorder point', 'minimum stock'], 'Reorder level', 5),
			supplier: '', status: getCell(row, headers, ['status']) || 'active',
			variant: getCell(row, headers, ['variation', 'variant']), batch: getCell(row, headers, ['batch', 'lot']),
			expiryDate: getCell(row, headers, ['expiry date', 'expiration date']),
		};
		if (id) seenIds.add(normalizedId);
		if (sku) seenSkus.add(normalizedSku);
		return { rowNumber: index + 2, product, errors };
	});
}

function jsonToImportMatrix(data) {
	const records = Array.isArray(data) ? data : Array.isArray(data?.products) ? data.products : null;
	if (!records) throw new Error('JSON must contain an array of product records, either at the root or under "products".');
	if (!records.length) throw new Error('The JSON file does not contain any product records.');
	if (records.some((record) => !record || typeof record !== 'object' || Array.isArray(record))) throw new Error('Each JSON product must be an object with named fields.');
	const keys = [...new Set(records.flatMap((record) => Object.keys(record)))];
	const headers = keys.map((key) => key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim());
	return [headers, ...records.map((record) => keys.map((key) => {
		const value = record[key];
		return value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
	}))];
}

function renderImportPreview(rows) {
	pendingImport = rows.filter((row) => row.errors.length === 0).map((row) => row.product);
	const preview = rows.slice(0, 100);
	$id('importPreviewRows').innerHTML = preview.length ? preview.map((row) => `<tr class="border-t border-line"><td class="px-3 py-2 text-muted">${number(row.rowNumber)}</td><td class="max-w-[230px] truncate px-3 py-2 font-medium text-ink">${escapeHtml(row.product.name || row.product.id || 'Unnamed product')}</td><td class="px-3 py-2 text-muted">${escapeHtml(row.product.sku)}</td><td class="px-3 py-2 text-muted">${escapeHtml(number(row.product.quantity))}</td><td class="max-w-[260px] px-3 py-2 ${row.errors.length ? 'text-danger' : 'text-positive'}">${row.errors.length ? escapeHtml(row.errors.join(' ')) : 'Ready'}</td></tr>`).join('') : '<tr><td colspan="5" class="px-3 py-7 text-center text-muted">No product rows found.</td></tr>';
	const invalid = rows.filter((row) => row.errors.length).length;
	const summary = $id('importSummary');
	summary.textContent = `${number(rows.length)} rows · ${number(pendingImport.length)} valid · ${number(invalid)} need correction${rows.length > 100 ? ' · Preview shows the first 100 rows' : ''}`;
	summary.classList.remove('hidden');
	$id('confirmImportButton').disabled = pendingImport.length === 0;
}

async function readImportFile(file) {
	if (!file) return;
	if (file.size > 10 * 1024 * 1024) { toast('File is larger than 10 MB. Split it into smaller imports.', 'error'); return; }
	$id('importSummary').classList.add('hidden');
	$id('importSummary').classList.remove('text-danger');
	$id('confirmImportButton').disabled = true;
	$id('importPreviewRows').innerHTML = '<tr><td colspan="5" class="px-3 py-7 text-center text-muted">Reading file…</td></tr>';
	try {
		let matrix;
		if (/\.json$/i.test(file.name)) {
			matrix = jsonToImportMatrix(JSON.parse(await file.text()));
		} else if (/\.xlsx?$/i.test(file.name)) {
			const XLSX = await import('xlsx');
			const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
			const sheetName = workbook.SheetNames[0];
			if (!sheetName) throw new Error('The workbook does not contain a worksheet.');
			matrix = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: '', raw: false });
		} else {
			matrix = csvRows(await file.text());
		}
		const rows = buildImportRows(matrix);
		if (rows.length > 5000) throw new Error('This import contains more than 5,000 rows. Split it into smaller files.');
		renderImportPreview(rows);
	} catch (error) {
		pendingImport = [];
		$id('importPreviewRows').innerHTML = `<tr><td colspan="5" class="px-3 py-7 text-center text-danger">${escapeHtml(error.message)}</td></tr>`;
	}
}

async function commitImport() {
	if (!pendingImport.length) return;
	const button = $id('confirmImportButton');
	setButtonBusy(button, true, 'Importing…');
	try {
		const result = await request('/products/import', { method: 'POST', body: { products: pendingImport } });
		$id('importDialog').close();
		$id('importFile').value = '';
		pendingImport = [];
		toast(`${number(result.imported)} products imported`, 'success');
		await refreshStore();
	} catch (error) {
		const summary = $id('importSummary');
		summary.textContent = [error.message, ...(error.details || [])].join(' ');
		summary.classList.remove('hidden');
		summary.classList.add('text-danger');
		toast(error.message, 'error', (error.details || []).slice(0, 3).join(' · '));
	} finally { setButtonBusy(button, false); button.textContent = 'Import valid products'; }
}

function handleFiltersFromUrl() {
	const params = new URLSearchParams(location.search);
	$id('inventorySearch').value = params.get('q') || '';
	const stock = params.get('stock') || 'all';
	$id('stockFilter').value = ['all', 'low', 'out', 'healthy'].includes(stock) ? stock : 'all';
	const status = params.get('status') || 'all';
	$id('statusFilter').value = ['all', 'active', 'draft', 'archived'].includes(status) ? status : 'all';
	const category = params.get('category') || 'all';
	$id('categoryFilter').value = [...$id('categoryFilter').options].some((option) => option.value === category) ? category : 'all';
}

export async function initInventory() {
	try {
		store = await loadStore();
		populateCategories();
		populateSuppliers();
		handleFiltersFromUrl();
		applyFilters();
		$id('addProductButton').addEventListener('click', () => openProductForm());
		$id('productForm').addEventListener('submit', submitProduct);
		$id('closeProductDialog').addEventListener('click', () => $id('productDialog').close());
		$id('cancelProductForm').addEventListener('click', () => $id('productDialog').close());
		$id('inventorySearch').addEventListener('input', () => { currentPage = 1; applyFilters(); });
		for (const id of ['stockFilter', 'categoryFilter', 'statusFilter', 'sortFilter']) $id(id).addEventListener('change', () => { currentPage = 1; applyFilters(); });
		$id('previousPage').addEventListener('click', () => { currentPage--; renderTable(); });
		$id('nextPage').addEventListener('click', () => { currentPage++; renderTable(); });
		$id('selectVisible').addEventListener('change', (event) => {
			const start = (currentPage - 1) * PAGE_SIZE;
			for (const product of filtered.slice(start, start + PAGE_SIZE)) event.target.checked ? selected.add(String(product.id)) : selected.delete(String(product.id));
			renderTable();
		});
		$id('inventoryRows').addEventListener('change', (event) => {
			if (!event.target.matches('.productCheckbox')) return;
			event.target.checked ? selected.add(event.target.dataset.id) : selected.delete(event.target.dataset.id);
			renderTable();
		});
		$id('inventoryRows').addEventListener('click', (event) => {
			const button = event.target.closest('.rowAction');
			if (!button) return;
			const product = store.products.find((item) => String(item.id) === button.dataset.id);
			if (!product) return;
			if (button.dataset.action === 'edit') openProductForm(product);
			if (button.dataset.action === 'duplicate') openProductForm(product, true);
			if (button.dataset.action === 'delete') void deleteProduct(String(product.id));
		});
		$id('bulkActivateButton').addEventListener('click', () => void bulkStatus('active'));
		$id('bulkArchiveButton').addEventListener('click', () => void bulkStatus('archived'));
		$id('bulkDeleteButton').addEventListener('click', () => void bulkDelete());
		$id('importButton').addEventListener('click', () => $id('importDialog').showModal());
		$id('closeImportDialog').addEventListener('click', () => $id('importDialog').close());
		$id('cancelImportButton').addEventListener('click', () => $id('importDialog').close());
		$id('importFile').addEventListener('change', (event) => void readImportFile(event.target.files?.[0]));
		$id('confirmImportButton').addEventListener('click', () => void commitImport());
		$id('exportMenuButton').addEventListener('click', (event) => {
			const menu = $id('exportMenu');
			const opened = menu.classList.toggle('hidden') === false;
			event.currentTarget.setAttribute('aria-expanded', String(opened));
		});
		document.addEventListener('click', (event) => {
			if (!event.target.closest('#exportMenu') && !event.target.closest('#exportMenuButton')) {
				$id('exportMenu').classList.add('hidden');
				$id('exportMenuButton').setAttribute('aria-expanded', 'false');
			}
		});
		$id('exportCsvButton').addEventListener('click', () => exportProducts('csv'));
		$id('exportExcelButton').addEventListener('click', () => exportProducts('xlsx'));
		$id('downloadTemplateButton').addEventListener('click', downloadTemplate);
		if (new URLSearchParams(location.search).get('new') === '1') openProductForm();
	} catch (error) { toast(error.message, 'error'); }
}
