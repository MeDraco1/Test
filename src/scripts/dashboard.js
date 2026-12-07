import { loadStore, escapeHtml, cancelledOrderIds, isCancelledSaleMovement } from './store.js';
import { currency, number, formatDate, stockStatus, toast } from './ui.js';

function byDate(movements, range) {
	const end = new Date();
	end.setHours(23, 59, 59, 999);
	const start = new Date(end);
	start.setDate(start.getDate() - range + 1);
	const points = [];
	const indexByKey = new Map();
	for (let day = 0; day < range; day++) {
		const date = new Date(start);
		date.setDate(start.getDate() + day);
		const key = date.toISOString().slice(0, 10);
		indexByKey.set(key, day);
		points.push({ date, received: 0, issued: 0 });
	}
	for (const movement of movements) {
		const when = new Date(movement.createdAt || '');
		if (Number.isNaN(when.getTime())) continue;
		const dayIndex = indexByKey.get(when.toISOString().slice(0, 10));
		if (dayIndex === undefined) continue;
		const quantity = Math.abs(Number(movement.quantity) || 0);
		if (['received', 'return'].includes(movement.type)) points[dayIndex].received += quantity;
		if (['issued', 'sale'].includes(movement.type) || (movement.type === 'adjustment' && Number(movement.quantity) < 0)) points[dayIndex].issued += quantity;
	}
	return points;
}

function renderMovementChart(container, movements, range) {
	const points = byDate(movements, range);
	const total = points.reduce((sum, point) => sum + point.received + point.issued, 0);
	if (!total) {
		container.innerHTML = '<div class="grid min-h-[205px] place-items-center rounded-lg bg-panel-muted px-6 text-center"><div><strong class="block text-xs font-semibold text-ink">No stock movements in this period</strong><span class="mt-1 block text-[11px] text-muted">Receipts, issues, returns, and sales will appear here as they are recorded.</span></div></div>';
		return;
	}
	const width = 720;
	const height = 205;
	const left = 34;
	const right = 8;
	const top = 8;
	const bottom = 32;
	const chartWidth = width - left - right;
	const chartHeight = height - top - bottom;
	const max = Math.max(1, ...points.map((point) => Math.max(point.received, point.issued)));
	const step = chartWidth / points.length;
	const barWidth = Math.max(1, Math.min(10, step * 0.29));
	const grid = [0, .5, 1].map((ratio) => {
		const y = top + chartHeight * ratio;
		const label = number(Math.round(max * (1 - ratio)));
		return `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" stroke="var(--app-line)" stroke-dasharray="3 4"/><text x="${left - 7}" y="${y + 3}" text-anchor="end" fill="var(--app-subtle)" font-size="9">${escapeHtml(label)}</text>`;
	}).join('');
	const bars = points.map((point, index) => {
		const xCenter = left + index * step + step / 2;
		const recHeight = point.received ? Math.max(2, chartHeight * point.received / max) : 0;
		const issueHeight = point.issued ? Math.max(2, chartHeight * point.issued / max) : 0;
		const dateLabel = new Intl.DateTimeFormat(navigator.language || 'en', { month: 'short', day: 'numeric' }).format(point.date);
		const showLabel = index === 0 || index === points.length - 1 || (range <= 7) || (index % Math.max(1, Math.floor(points.length / 5)) === 0);
		const cube = (x, barHeight, fill, kind, quantity) => {
			if (!barHeight) return '';
			const y = top + chartHeight - barHeight;
			const depth = Math.min(3.5, Math.max(1.5, step * 0.17));
			return `<g class="chart-bar-group chart-bar-${kind}"><title>${escapeHtml(dateLabel)}: ${escapeHtml(number(quantity))} ${kind === 'received' ? 'received' : 'issued'}</title><polygon class="chart-bar-face chart-bar-top" points="${x},${y} ${x + depth},${y - depth} ${x + barWidth + depth},${y - depth} ${x + barWidth},${y}" fill="${fill}"/><polygon class="chart-bar-face chart-bar-side" points="${x + barWidth},${y} ${x + barWidth + depth},${y - depth} ${x + barWidth + depth},${y + barHeight - depth} ${x + barWidth},${y + barHeight}" fill="${fill}"/><rect class="chart-bar" x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="1.5" fill="${fill}"/></g>`;
		};
		return `${cube(xCenter - barWidth - 1, recHeight, 'var(--app-brand)', 'received', point.received)}${cube(xCenter + 1, issueHeight, 'var(--app-warning)', 'issued', point.issued)}${showLabel ? `<text x="${xCenter}" y="${height - 8}" text-anchor="middle" fill="var(--app-subtle)" font-size="9">${escapeHtml(dateLabel)}</text>` : ''}`;
	}).join('');
	container.innerHTML = `<div class="movement-chart-stage"><svg class="h-[205px] w-full overflow-visible" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="Stock movement chart with received and issued quantities over ${range} days"><title>Stock movements over ${range} days</title>${grid}${bars}</svg></div>`;
}

function renderCategories(container, products) {
	const categories = new Map();
	for (const product of products) {
		const category = String(product.category || 'Uncategorized');
		categories.set(category, (categories.get(category) || 0) + (Number(product.quantity) || 0));
	}
	const sorted = [...categories.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
	if (!sorted.length) {
		container.innerHTML = '<p class="rounded-lg bg-panel-muted px-4 py-8 text-center text-xs text-muted">Add products to see your category mix.</p>';
		return;
	}
	const max = Math.max(1, ...sorted.map(([, quantity]) => quantity));
	container.innerHTML = sorted.map(([category, quantity], index) => {
		const barColor = ['var(--app-brand)', 'var(--app-positive)', 'var(--app-warning)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)'][index % 6];
		const width = quantity === 0 ? 0 : Math.max(4, quantity / max * 100);
		return `<div><div class="mb-1.5 flex items-center justify-between gap-3 text-xs"><span class="min-w-0 truncate font-medium text-ink">${escapeHtml(category)}</span><span class="shrink-0 text-[11px] text-muted">${escapeHtml(number(quantity))} units</span></div><div class="h-1.5 overflow-hidden rounded-full bg-panel-muted"><div class="chart-track h-full rounded-full" style="--bar-scale:${width / 100};background-color:${barColor}"></div></div></div>`;
	}).join('');
}

function renderActivity(container, movements, products) {
	const names = new Map(products.map((product) => [product.id, product.name]));
	const sorted = [...movements].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, 6);
	if (!sorted.length) {
		container.innerHTML = '<tr><td colspan="4" class="px-5 py-10 text-center"><strong class="block text-xs font-semibold text-ink">No activity recorded</strong><span class="mt-1 block text-[11px] text-muted">Stock movements and orders will show up here.</span></td></tr>';
		return;
	}
	const tone = { received: 'text-positive', return: 'text-positive', sale: 'text-warning', issued: 'text-warning', adjustment: 'text-muted', transfer: 'text-muted' };
	container.innerHTML = sorted.map((item) => {
		const movementName = item.type === 'sale' ? 'Sale' : item.type === 'received' ? 'Received' : item.type === 'issued' ? 'Issued' : item.type === 'return' ? 'Return' : item.type === 'transfer' ? 'Transfer' : 'Adjustment';
		const delta = Number(item.quantity) || 0;
		const label = item.type === 'transfer' ? `${number(Math.abs(delta))} moved` : `${delta > 0 ? '+' : ''}${number(delta)}`;
		return `<tr class="hover:bg-panel-muted/70"><td class="max-w-[190px] truncate px-4 py-3.5 font-medium text-ink sm:px-5">${escapeHtml(names.get(item.productId) || item.productName || 'Deleted product')}</td><td class="px-4 py-3.5 ${tone[item.type] || 'text-muted'}">${movementName}</td><td class="whitespace-nowrap px-4 py-3.5 font-medium text-ink">${escapeHtml(label)}</td><td class="whitespace-nowrap px-4 py-3.5 text-muted">${escapeHtml(formatDate(item.createdAt, { dateStyle: 'medium' }))}</td></tr>`;
	}).join('');
}

function renderAlerts(container, products) {
	const activeProducts = products.filter((product) => product.status === 'active');
	const atRisk = activeProducts.filter((product) => Number(product.quantity) <= (Number(product.reorderLevel) || 0))
		.sort((a, b) => Number(a.quantity) - Number(b.quantity)).slice(0, 5);
	const count = activeProducts.filter((product) => Number(product.quantity) <= (Number(product.reorderLevel) || 0)).length;
	const badge = document.getElementById('alertSummaryCount');
	if (badge) badge.textContent = `${count} ${count === 1 ? 'product' : 'products'}`;
	if (!atRisk.length) {
		container.innerHTML = '<div class="rounded-lg bg-positive-soft p-4"><strong class="block text-xs font-semibold text-positive">All clear</strong><span class="mt-1 block text-[11px] text-muted">No products are at or below their reorder point.</span></div>';
		return;
	}
	container.innerHTML = atRisk.map((product) => {
		const status = stockStatus(product);
		const suggestion = Math.max(0, Math.ceil((Number(product.reorderLevel) || 0) * 2 - (Number(product.quantity) || 0)));
		return `<a href="/inventory/?q=${encodeURIComponent(product.sku || product.id)}" class="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 transition-colors hover:bg-panel-muted"><span class="grid size-8 shrink-0 place-items-center rounded-lg ${status.className}"><span class="text-[10px] font-bold">${Number(product.quantity) <= 0 ? '0' : '!'}</span></span><span class="min-w-0 flex-1"><strong class="block truncate text-xs font-medium text-ink">${escapeHtml(product.name)}</strong><span class="mt-0.5 block truncate text-[10px] text-muted">${escapeHtml(product.sku || product.id)} · ${escapeHtml(number(product.quantity))} ${escapeHtml(product.unit || 'units')} left</span></span><span class="shrink-0 text-right"><strong class="block text-[10px] font-semibold text-ink">${escapeHtml(status.label)}</strong><span class="mt-0.5 block text-[10px] text-muted">Reorder ${escapeHtml(number(suggestion))}</span></span></a>`;
	}).join('');
}

function renderBestSellers(container, movements, products, orders) {
	const sold = new Map();
	const cancelledIds = cancelledOrderIds(orders);
	for (const movement of movements) {
		if (movement.type === 'sale' && !isCancelledSaleMovement(movement, cancelledIds)) {
			sold.set(movement.productId, (sold.get(movement.productId) || 0) + Math.abs(Number(movement.quantity) || 0));
		}
	}
	const productMap = new Map(products.map((product) => [product.id, product]));
	const best = [...sold.entries()].map(([id, quantity]) => ({ product: productMap.get(id), quantity }))
		.filter((item) => item.product).sort((a, b) => b.quantity - a.quantity).slice(0, 5);
	if (!best.length) {
		container.innerHTML = '<div class="rounded-lg bg-panel-muted px-4 py-7 text-center"><strong class="block text-xs font-semibold text-ink">No sales recorded yet</strong><span class="mt-1 block text-[11px] text-muted">Create an order to start tracking product performance.</span></div>';
		return;
	}
	const max = best[0].quantity;
	container.innerHTML = `<div class="space-y-3">${best.map((item, index) => `<div class="flex items-center gap-3"><span class="grid size-7 shrink-0 place-items-center rounded-md bg-panel-muted text-[10px] font-semibold text-muted">${index + 1}</span><span class="min-w-0 flex-1"><span class="flex items-center justify-between gap-3"><strong class="truncate text-xs font-medium text-ink">${escapeHtml(item.product.name)}</strong><span class="shrink-0 text-[10px] text-muted">${escapeHtml(number(item.quantity))} sold</span></span><span class="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-panel-muted"><span class="block h-full rounded-full bg-brand" style="width:${Math.max(4, item.quantity / max * 100)}%"></span></span></span></div>`).join('')}</div>`;
}

function renderRecentProducts(container, products) {
	const recent = [...products].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, 4);
	if (!recent.length) {
		container.innerHTML = '<div class="rounded-lg bg-panel-muted px-4 py-7 text-center"><strong class="block text-xs font-semibold text-ink">No products added</strong><span class="mt-1 block text-[11px] text-muted">Add a product to start building your catalog.</span></div>';
		return;
	}
	container.innerHTML = `<div class="space-y-2">${recent.map((product) => `<a href="/inventory/?q=${encodeURIComponent(product.sku || product.id)}" class="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-panel-muted"><span class="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-brand-soft text-[11px] font-semibold text-brand-strong">${product.image && /^https?:\/\//i.test(product.image) ? `<img src="${escapeHtml(product.image)}" alt="" width="36" height="36" loading="lazy" class="size-9 object-cover" />` : escapeHtml(String(product.name || '?').slice(0, 1).toUpperCase())}</span><span class="min-w-0 flex-1"><strong class="block truncate text-xs font-medium text-ink">${escapeHtml(product.name)}</strong><span class="mt-0.5 block truncate text-[10px] text-muted">${escapeHtml(product.sku || product.id)} · ${escapeHtml(product.category || 'Uncategorized')}</span></span><span class="text-right"><strong class="block text-[11px] font-semibold text-ink">${escapeHtml(number(product.quantity))}</strong><span class="text-[9px] text-muted">${escapeHtml(product.unit || 'units')}</span></span></a>`).join('')}</div>`;
}

function renderInsights(container, products, movements, orders) {
	const now = Date.now();
	const recent = movements.filter((movement) => now - new Date(movement.createdAt || 0).getTime() <= 30 * 86400000);
	const outgoing = new Map();
	const receiving = new Map();
	const cancelledIds = cancelledOrderIds(orders);
	for (const movement of recent) {
		if (['sale', 'issued'].includes(movement.type) && !isCancelledSaleMovement(movement, cancelledIds)) outgoing.set(movement.productId, (outgoing.get(movement.productId) || 0) + Math.abs(Number(movement.quantity) || 0));
		if (movement.type === 'received') receiving.set(movement.productId, (receiving.get(movement.productId) || 0) + 1);
	}
	const insights = [];
	const reorder = products.filter((product) => product.status === 'active' && Number(product.quantity) <= (Number(product.reorderLevel) || 0));
	if (reorder.length) insights.push({ tone: 'warning', title: `${reorder.length} reorder ${reorder.length === 1 ? 'suggestion' : 'suggestions'}`, copy: 'Review products at or below their configured reorder level.', href: '/inventory/?stock=low' });
	const restockedOften = [...receiving.entries()].filter(([, count]) => count >= 3).sort((a, b) => b[1] - a[1])[0];
	if (restockedOften) {
		const product = products.find((item) => item.id === restockedOften[0]);
		if (product) insights.push({ tone: 'positive', title: 'Frequently restocked', copy: `${product.name} received ${restockedOften[1]} times in the last 30 days.`, href: `/inventory/?q=${encodeURIComponent(product.sku || product.id)}` });
	}
	const slow = products.filter((product) => Number(product.quantity) > 0 && !outgoing.has(product.id) && product.status === 'active').sort((a, b) => Number(b.quantity) - Number(a.quantity))[0];
	if (slow) insights.push({ tone: 'neutral', title: 'No recent outgoing activity', copy: `${slow.name} has stock but no recorded issue or sale in the last 30 days.`, href: `/inventory/?q=${encodeURIComponent(slow.sku || slow.id)}` });
	const byId = new Map(products.map((product) => [product.id, product]));
	const unusual = recent.find((movement) => {
		const threshold = Math.max(10, (Number(byId.get(movement.productId)?.reorderLevel) || 0) * 2);
		return movement.type !== 'transfer' && Math.abs(Number(movement.quantity) || 0) >= threshold;
	});
	if (unusual) insights.push({ tone: 'neutral', title: 'Large stock movement', copy: `${number(Math.abs(Number(unusual.quantity)))} units moved for ${unusual.productName || 'a product'} on ${formatDate(unusual.createdAt)}.`, href: '/operations/' });
	if (!insights.length) insights.push({ tone: 'positive', title: 'Inventory looks steady', copy: 'No reorder or movement signals need attention right now.', href: '/operations/' });
	const tones = { warning: 'bg-warning-soft text-warning', positive: 'bg-positive-soft text-positive', neutral: 'bg-panel-muted text-muted' };
	container.innerHTML = insights.slice(0, 4).map((item) => `<a href="${item.href}" class="flex gap-3 rounded-lg p-2 transition-colors hover:bg-panel-muted"><span class="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg ${tones[item.tone]}"><span class="text-[10px] font-bold" aria-hidden="true">${item.tone === 'warning' ? '!' : item.tone === 'positive' ? '✓' : 'i'}</span></span><span class="min-w-0"><strong class="block text-xs font-semibold text-ink">${escapeHtml(item.title)}</strong><span class="mt-0.5 block text-[11px] leading-4 text-muted">${escapeHtml(item.copy)}</span></span></a>`).join('');
}

function renderDashboard(store) {
	const { products, movements } = store;
	const active = products.filter((product) => product.status === 'active');
	const units = products.reduce((sum, product) => sum + (Number(product.quantity) || 0), 0);
	const value = products.reduce((sum, product) => sum + (Number(product.quantity) || 0) * (Number(product.costPrice) || 0), 0);
	const low = active.filter((product) => Number(product.quantity) > 0 && Number(product.quantity) <= (Number(product.reorderLevel) || 0)).length;
	const empty = active.filter((product) => Number(product.quantity) <= 0).length;
	const set = (id, text) => { const element = document.getElementById(id); if (element) element.textContent = text; };
	set('metricProducts', number(active.length));
	set('metricProductsHint', `${number(products.length)} total products in catalog`);
	set('metricUnits', number(units, { maximumFractionDigits: 2 }));
	set('metricValue', currency(value));
	set('metricAttention', number(low + empty));
	for (const id of ['metricProducts', 'metricUnits', 'metricValue', 'metricAttention']) document.getElementById(id)?.classList.add('metric-ready');
	set('metricAttentionHint', `${number(low)} low stock · ${number(empty)} out of stock`);
	const setup = document.getElementById('dashboardSetup');
	if (setup) {
		const activeProducts = products.filter((product) => product.status === 'active');
		const steps = {
			product: activeProducts.length > 0,
			reorder: activeProducts.length > 0 && activeProducts.every((product) => product.reorderLevel !== null && product.reorderLevel !== undefined && String(product.reorderLevel).trim() !== '' && Number.isFinite(Number(product.reorderLevel)) && Number(product.reorderLevel) >= 0),
			movement: movements.length > 0,
			order: store.orders.length + store.purchaseOrders.length > 0,
		};
		setup.querySelectorAll('[data-setup-step]').forEach((item) => {
			const complete = steps[item.dataset.setupStep];
			const mark = item.querySelector('[data-setup-mark]');
			if (!complete || !mark) return;
			mark.textContent = '✓';
			mark.className = 'grid size-5 shrink-0 place-items-center rounded-full bg-positive-soft text-[10px] font-bold text-positive';
			item.querySelector('a')?.setAttribute('aria-label', `${item.textContent.trim()}, complete`);
		});
		setup.classList.toggle('hidden', Object.values(steps).every(Boolean));
	}
	const attentionIcon = document.getElementById('attentionIcon');
	if (attentionIcon && low + empty === 0) attentionIcon.className = 'grid size-9 place-items-center rounded-lg bg-positive-soft text-positive';
	renderCategories(document.getElementById('categoryBreakdown'), products);
	renderActivity(document.getElementById('recentActivityRows'), movements, products);
	renderAlerts(document.getElementById('alertList'), products);
	renderBestSellers(document.getElementById('bestSellers'), movements, products, store.orders);
	renderRecentProducts(document.getElementById('recentProducts'), products);
	renderInsights(document.getElementById('smartInsights'), products, movements, store.orders);
	const range = Number(document.getElementById('dashboardRange')?.value) || 30;
	renderMovementChart(document.getElementById('stockMovementChart'), movements, range);
}

export async function initDashboard() {
	try {
		const store = await loadStore();
		renderDashboard(store);
		const depthToggle = document.getElementById('movementDepthToggle');
		const movementChart = document.getElementById('stockMovementChart');
		depthToggle?.addEventListener('click', () => {
			const is3d = depthToggle.getAttribute('aria-pressed') !== 'true';
			depthToggle.setAttribute('aria-pressed', String(is3d));
			depthToggle.textContent = is3d ? '3D bars' : 'Flat bars';
			movementChart?.setAttribute('data-depth', is3d ? '3d' : 'flat');
		});
		document.getElementById('dashboardRange')?.addEventListener('change', (event) => {
			renderMovementChart(document.getElementById('stockMovementChart'), store.movements, Number(event.target.value) || 30);
		});
	} catch (error) {
		toast(error.message, 'error');
		for (const id of ['metricProducts', 'metricUnits', 'metricValue', 'metricAttention']) {
			const element = document.getElementById(id);
			if (element) element.textContent = '—';
		}
	}
}
