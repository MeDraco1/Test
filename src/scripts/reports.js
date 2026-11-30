import { loadStore, escapeHtml, csvEscape, downloadBlob } from './store.js';
import { currency, number, stockStatus, toast } from './ui.js';

const $ = (id) => document.getElementById(id);

function labels(report) {
	const config = {
		valuation: { title: 'Inventory valuation', subtitle: 'Current inventory cost basis', description: 'Current quantities valued at each product’s recorded purchase cost.', footnote: 'Valuation uses the recorded cost price and current stock. It excludes tax, discounts, and unreceived purchase orders.', file: 'inventory-valuation.csv' },
		movements: { title: 'Stock movement report', subtitle: 'Recorded changes to inventory by product and location', description: 'Receipts, issues, adjustments, returns, sales, and transfers from the movement audit trail.', footnote: 'Transfers are shown as movements between locations but do not change total inventory quantity.', file: 'stock-movements-report.csv' },
		performance: { title: 'Product performance', subtitle: 'Sales orders not marked cancelled', description: 'Unit sales and recorded sales value from order line items.', footnote: 'Sales value uses the unit price recorded on each sales order. Legacy orders without line items are not included in product-level performance.', file: 'product-performance.csv' },
		suppliers: { title: 'Supplier purchases', subtitle: 'Purchase orders and received stock', description: 'Purchase totals use purchase orders marked received. Drafts are shown separately.', footnote: 'Purchase spend reflects recorded purchase order costs, not invoice reconciliation or payment status.', file: 'supplier-purchases.csv' },
		categories: { title: 'Category summary', subtitle: 'Current stock position grouped by product category', description: 'Product counts, units, and stock value at recorded cost, grouped by category.', footnote: 'Category valuation is quantity multiplied by each product’s recorded cost price.', file: 'category-summary.csv' },
	};
	return config[report] || config.valuation;
}

function buildValuation(store) {
	const products = [...store.products].sort((a, b) => String(a.name).localeCompare(String(b.name)));
	const rows = products.map((product) => {
		const quantity = Number(product.quantity) || 0;
		const cost = Number(product.costPrice) || 0;
		const status = stockStatus(product).label;
		return [product.id, product.sku || product.id, product.name, product.category || 'Uncategorized', product.quantity, product.unit || 'unit', product.costPrice, quantity * cost, product.reorderLevel, status];
	});
	return {
		headers: ['Product ID', 'SKU', 'Product', 'Category', 'Quantity', 'Unit', 'Cost Price', 'Stock Value', 'Reorder Level', 'Stock Status'],
		rows,
		summary: [products.length, number(products.reduce((sum, product) => sum + (Number(product.quantity) || 0), 0)), currency(products.reduce((sum, product) => sum + (Number(product.quantity) || 0) * (Number(product.costPrice) || 0), 0))],
		labels: ['Products', 'Stock units', 'Inventory value'],
	};
}

function buildMovements(store, range) {
	const cutoff = range === 'all' ? 0 : Date.now() - Number(range) * 86400000;
	const productById = new Map(store.products.map((product) => [String(product.id), product]));
	const selected = [...store.movements].filter((movement) => !cutoff || new Date(movement.createdAt || 0).getTime() >= cutoff)
		.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
	const rows = selected.map((movement) => {
		const product = productById.get(String(movement.productId));
		const location = movement.type === 'transfer' ? `${movement.fromLocation || ''} → ${movement.toLocation || ''}` : (movement.location || '');
		return [movement.createdAt, movement.productId, product?.name || movement.productName || 'Deleted product', movement.type, movement.quantity, movement.before, movement.after, location, movement.note || ''];
	});
	const net = selected.filter((movement) => movement.type !== 'transfer').reduce((sum, movement) => sum + (Number(movement.quantity) || 0), 0);
	return { headers: ['Date', 'Product ID', 'Product', 'Movement Type', 'Quantity Change', 'Stock Before', 'Stock After', 'Location', 'Note'], rows, summary: [selected.length, number(selected.reduce((sum, movement) => sum + Math.abs(Number(movement.quantity) || 0), 0)), number(net)], labels: ['Movements', 'Units moved', 'Net stock change'] };
}

function buildPerformance(store) {
	const products = new Map(store.products.map((product) => [String(product.id), { product, units: 0, sales: 0, orders: new Set() }]));
	for (const order of store.orders) {
		if (order.status === 'cancelled' || !Array.isArray(order.lines)) continue;
		for (const line of order.lines) {
			const entry = products.get(String(line.productId));
			if (!entry) continue;
			const quantity = Number(line.quantity) || 0;
			const unitPrice = Number(line.unitPrice) || 0;
			entry.units += quantity;
			entry.sales += quantity * unitPrice;
			entry.orders.add(order.id);
		}
	}
	const values = [...products.values()].sort((a, b) => b.units - a.units || b.sales - a.sales);
	const rows = values.map(({ product, units, sales, orders }) => [product.id, product.sku || product.id, product.name, product.category || 'Uncategorized', units, orders.size, sales, product.quantity]);
	const units = values.reduce((sum, row) => sum + row.units, 0);
	const sales = values.reduce((sum, row) => sum + row.sales, 0);
	return { headers: ['Product ID', 'SKU', 'Product', 'Category', 'Units Sold', 'Orders', 'Sales Value', 'Current Stock'], rows, summary: [number(values.filter((row) => row.units > 0).length), number(units), currency(sales)], labels: ['Products sold', 'Units sold', 'Recorded sales value'] };
}

function buildSuppliers(store) {
	const values = store.suppliers.map((supplier) => {
		const orders = store.purchaseOrders.filter((order) => String(order.supplierId || '') === String(supplier.id));
		const received = orders.filter((order) => order.status === 'received');
		const drafts = orders.filter((order) => order.status === 'draft');
		const itemCount = received.reduce((sum, order) => sum + (order.lines || []).reduce((acc, line) => acc + (Number(line.quantity) || 0), 0), 0);
		const spend = received.reduce((sum, order) => sum + (Number(order.total) || 0), 0);
		const latest = received.map((order) => order.receivedAt || order.createdAt).filter(Boolean).sort((a, b) => new Date(b) - new Date(a))[0];
		return { supplier, received: received.length, drafts: drafts.length, itemCount, spend, latest };
	}).sort((a, b) => b.spend - a.spend);
	const rows = values.map(({ supplier, received, drafts, itemCount, spend, latest }) => [supplier.id, supplier.name, supplier.email, received, drafts, itemCount, spend, latest]);
	const orders = values.reduce((sum, item) => sum + item.received, 0);
	return { headers: ['Supplier ID', 'Supplier', 'Email', 'Received Orders', 'Draft Orders', 'Units Received', 'Received Purchase Value', 'Latest Receipt'], rows, summary: [values.length, number(orders), currency(values.reduce((sum, item) => sum + item.spend, 0))], labels: ['Suppliers', 'Received purchase orders', 'Recorded purchase value'] };
}

function buildCategories(store) {
	const groups = new Map();
	for (const product of store.products) {
		const category = product.category || 'Uncategorized';
		const value = groups.get(category) || { products: 0, units: 0, value: 0, low: 0 };
		value.products++;
		value.units += Number(product.quantity) || 0;
		value.value += (Number(product.quantity) || 0) * (Number(product.costPrice) || 0);
		if (Number(product.quantity) <= (Number(product.reorderLevel) || 0)) value.low++;
		groups.set(category, value);
	}
	const entries = [...groups.entries()].sort((a, b) => b[1].value - a[1].value);
	const rows = entries.map(([category, value]) => [category, value.products, value.units, value.low, value.value]);
	return { headers: ['Category', 'Products', 'Units in Stock', 'At Reorder Point', 'Stock Value at Cost'], rows, summary: [entries.length, number(entries.reduce((sum, [, value]) => sum + value.units, 0)), currency(entries.reduce((sum, [, value]) => sum + value.value, 0))], labels: ['Categories', 'Stock units', 'Category stock value'] };
}

function buildReport(store) {
	const type = $('reportType').value;
	const config = labels(type);
	const data = type === 'movements' ? buildMovements(store, $('reportRange').value)
		: type === 'performance' ? buildPerformance(store)
			: type === 'suppliers' ? buildSuppliers(store)
				: type === 'categories' ? buildCategories(store)
					: buildValuation(store);
		return { ...data, ...config };
}

function visualSeries(report, type) {
	if (type === 'movements') {
		const totals = new Map();
		for (const row of report.rows) totals.set(row[3] || 'Other', (totals.get(row[3] || 'Other') || 0) + Math.abs(Number(row[4]) || 0));
		return { metric: 'units moved', values: [...totals].map(([label, value]) => ({ label, value })) };
	}
	const config = {
		valuation: { metric: 'stock value', label: (row) => row[2], value: (row) => row[7] },
		performance: { metric: 'units sold', label: (row) => row[2], value: (row) => row[4] },
		suppliers: { metric: 'received purchase value', label: (row) => row[1], value: (row) => row[6] },
		categories: { metric: 'stock value', label: (row) => row[0], value: (row) => row[4] },
	}[type] || { metric: 'stock value', label: (row) => row[2], value: (row) => row[7] };
	return { metric: config.metric, values: report.rows.map((row) => ({ label: config.label(row), value: Number(config.value(row)) || 0 })) };
}

function renderVisualization(report, type) {
	const host = $('reportVisualization');
	const { metric, values } = visualSeries(report, type);
	const sorted = values.filter((item) => item.value > 0).sort((a, b) => b.value - a.value).slice(0, 6);
	$('reportVisualSubtitle').textContent = `Top ${sorted.length} ${type === 'movements' ? 'movement types' : type === 'categories' ? 'categories' : type === 'suppliers' ? 'suppliers' : 'products'} by ${metric}`;
	if (!sorted.length) {
		host.innerHTML = '<div class="grid min-h-[180px] place-items-center rounded-lg bg-panel-muted px-6 text-center"><div><strong class="block text-xs font-semibold text-ink">Nothing to chart yet</strong><span class="mt-1 block text-[11px] text-muted">This view will fill in as matching records are added.</span></div></div>';
		return;
	}
	const width = 820, height = 235, left = 38, right = 10, top = 14, bottom = 48;
	const plotWidth = width - left - right, plotHeight = height - top - bottom;
	const max = Math.max(1, ...sorted.map((item) => item.value));
	const step = plotWidth / sorted.length, barWidth = Math.min(62, step * .52), depth = Math.min(8, Math.max(4, barWidth * .14));
	const grid = [0, .5, 1].map((ratio) => {
		const y = top + plotHeight * ratio;
		return `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" stroke="var(--app-line)" stroke-dasharray="3 4"/><text x="${left - 7}" y="${y + 3}" text-anchor="end" fill="var(--app-subtle)" font-size="9">${escapeHtml(number(Math.round(max * (1 - ratio))))}</text>`;
	}).join('');
	const colors = ['var(--app-brand)', 'var(--app-positive)', 'var(--app-warning)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)'];
	const bars = sorted.map((item, index) => {
		const x = left + index * step + (step - barWidth) / 2;
		const barHeight = Math.max(3, plotHeight * item.value / max), y = top + plotHeight - barHeight;
		const fill = colors[index % colors.length], label = String(item.label || 'Unlabeled');
		const short = label.length > 13 ? `${label.slice(0, 12)}…` : label;
		return `<g class="report-column"><title>${escapeHtml(label)}: ${escapeHtml(number(item.value))} ${escapeHtml(metric)}</title><polygon class="report-column-face report-column-top" points="${x},${y} ${x + depth},${y - depth} ${x + barWidth + depth},${y - depth} ${x + barWidth},${y}" fill="${fill}"/><polygon class="report-column-face report-column-side" points="${x + barWidth},${y} ${x + barWidth + depth},${y - depth} ${x + barWidth + depth},${y + barHeight - depth} ${x + barWidth},${y + barHeight}" fill="${fill}"/><rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="3" fill="${fill}"/><text x="${x + barWidth / 2}" y="${height - 24}" text-anchor="middle" fill="var(--app-muted)" font-size="10">${escapeHtml(short)}</text></g>`;
	}).join('');
	host.setAttribute('aria-label', `${report.title}: ${metric} for ${sorted.map((item) => item.label).join(', ')}`);
	host.innerHTML = `<div class="report-3d-canvas"><svg class="report-3d-svg" viewBox="0 0 ${width} ${height}" role="presentation" aria-hidden="true"><title>${escapeHtml(report.title)} by ${escapeHtml(metric)}</title>${grid}${bars}</svg></div>`;
}

function renderReport(store) {
	const report = buildReport(store);
	const type = $('reportType').value;
	$('reportTableTitle').textContent = report.title;
	$('reportTableSubtitle').textContent = report.subtitle;
	$('reportDescription').textContent = report.description;
	$('reportFootnote').textContent = report.footnote;
	$('rangeWrap').classList.toggle('hidden', $('reportType').value !== 'movements');
	$('reportRecordCount').textContent = `${number(report.rows.length)} records`;
	for (let index = 0; index < 3; index++) {
		$(`summaryLabel${['One', 'Two', 'Three'][index]}`).textContent = report.labels[index];
		$(`summaryValue${['One', 'Two', 'Three'][index]}`).textContent = report.summary[index];
	}
	renderVisualization(report, type);
	$('reportTableHead').innerHTML = `<tr>${report.headers.map((header) => `<th class="whitespace-nowrap px-3 py-3 font-semibold first:pl-4 last:pr-4 sm:first:pl-5">${escapeHtml(header)}</th>`).join('')}</tr>`;
	const body = $('reportTableRows');
	if (!report.rows.length) {
		const copy = $('reportType').value === 'performance' ? 'Create a sales order to record product performance.' : 'There is no data for this report yet.';
		body.innerHTML = `<tr><td colspan="${report.headers.length}" class="px-5 py-12 text-center"><strong class="block text-xs font-semibold text-ink">No report records</strong><span class="mt-1 block text-[11px] text-muted">${escapeHtml(copy)}</span></td></tr>`;
	} else {
		body.innerHTML = report.rows.map((row) => `<tr class="hover:bg-panel-muted/60">${row.map((value, index) => `<td class="max-w-[260px] truncate whitespace-nowrap px-3 py-3 ${index === 0 ? 'font-medium text-ink' : 'text-muted'} first:pl-4 last:pr-4 sm:first:pl-5">${escapeHtml(value === null || value === undefined || value === '' ? '—' : value)}</td>`).join('')}</tr>`).join('');
	}
	return report;
}

function exportReport(store) {
	const report = buildReport(store);
	const content = '\ufeff' + [report.headers, ...report.rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
	downloadBlob(report.file, content, 'text/csv;charset=utf-8');
	toast(`${report.title} exported`, 'success');
}

export async function initReports() {
	try {
		const store = await loadStore();
		const params = new URLSearchParams(location.search);
		if (['valuation', 'movements', 'performance', 'suppliers', 'categories'].includes(params.get('type'))) $('reportType').value = params.get('type');
		if (['30', '90', '365', 'all'].includes(params.get('range'))) $('reportRange').value = params.get('range');
		renderReport(store);
		const depthToggle = $('reportDepthToggle');
		depthToggle.addEventListener('click', () => {
			const is3d = depthToggle.getAttribute('aria-pressed') !== 'true';
			depthToggle.setAttribute('aria-pressed', String(is3d));
			depthToggle.textContent = is3d ? '3D view' : 'Flat view';
			$('reportVisualization').dataset.depth = is3d ? '3d' : 'flat';
		});
		const update = () => {
			renderReport(store);
			const url = new URL(location.href);
			url.searchParams.set('type', $('reportType').value);
			if ($('reportType').value === 'movements') url.searchParams.set('range', $('reportRange').value);
			else url.searchParams.delete('range');
			history.replaceState(null, '', url);
		};
		$('reportType').addEventListener('change', update);
		$('reportRange').addEventListener('change', update);
		$('exportReport').addEventListener('click', () => exportReport(store));
		$('printReport').addEventListener('click', () => window.print());
	} catch (error) { toast(error.message, 'error'); }
}
