import { request, loadStore, resetStoreCache, escapeHtml } from './store.js';
import { currency, formatDate, number, toast, setButtonBusy } from './ui.js';

const $ = (id) => document.getElementById(id);
let transactions = [];

function signed(transaction) {
	const positive = transaction.direction === 'received' || (transaction.type === 'adjustment' && transaction.adjustmentDirection === 'increase');
	return (positive ? 1 : -1) * Number(transaction.amount || 0);
}

function sumMoney(items, value = signed) {
	return items.reduce((sum, item) => sum + Math.round(value(item) * 100), 0) / 100;
}

function dateInputValue(date) {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function currentRange() {
	return { start: $('financeStartDate').value, end: $('financeEndDate').value };
}

function updateSummary() {
	const { start, end } = currentRange();
	const filtered = transactions.filter((item) => item.date >= start && item.date <= end);
	const beforeStart = transactions.filter((item) => item.date < start);
	const allCash = sumMoney(transactions.filter((item) => item.account === 'cash'));
	const allBank = sumMoney(transactions.filter((item) => item.account === 'bank'));
	const received = sumMoney(filtered.filter((item) => item.type === 'received'), (item) => Number(item.amount || 0));
	const paid = sumMoney(filtered.filter((item) => item.type === 'paid'), (item) => Number(item.amount || 0));
	const opening = sumMoney(beforeStart);
	const net = received - paid;
	const closing = opening + sumMoney(filtered);
	const setAmount = (id, amount) => { $(id).textContent = currency(amount); };
	setAmount('financeCash', allCash);
	setAmount('financeBank', allBank);
	setAmount('financeAvailable', allCash + allBank);
	setAmount('financeReceived', received);
	setAmount('financePaid', paid);
	setAmount('financeNet', net);
	setAmount('financeOpening', opening);
	setAmount('financeClosing', closing);
	$('financeNet').classList.remove('text-ink', 'text-danger', 'text-positive');
	$('financeNet').classList.add(net < 0 ? 'text-danger' : net > 0 ? 'text-positive' : 'text-ink');
	$('financeTransactionCount').textContent = `${number(filtered.length)} in period`;
	const rows = $('financeRows');
	const visible = [...filtered].sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)));
	if (!visible.length) {
		rows.innerHTML = '<tr><td colspan="6" class="px-4 py-12 text-center text-xs text-muted">No transactions in this date range. Record a transaction or choose another period.</td></tr>';
		return;
	}
	rows.innerHTML = visible.map((item) => {
		const direction = signed(item);
		const typeLabel = item.type === 'adjustment' ? `Adjustment · ${item.adjustmentDirection}` : item.type === 'received' ? 'Received' : 'Paid';
		const loggedAt = item.createdAt ? formatDate(item.createdAt, { dateStyle: 'short', timeStyle: 'short' }) : '';
		return `<tr class="hover:bg-panel-muted/60"><td title="Record ${escapeHtml(item.id)}" class="whitespace-nowrap px-4 py-3 text-muted"><span class="block">${escapeHtml(formatDate(`${item.date}T12:00:00`))}</span><span class="mt-0.5 block text-[9px] text-subtle">${loggedAt ? `Logged ${escapeHtml(loggedAt)}` : escapeHtml(item.id)}</span></td><td class="max-w-[260px] px-4 py-3 font-medium text-ink">${escapeHtml(item.note || '—')}</td><td class="px-4 py-3 capitalize text-muted">${escapeHtml(item.category)}</td><td class="px-4 py-3 capitalize text-muted">${escapeHtml(item.account)}</td><td class="px-4 py-3 text-muted">${escapeHtml(typeLabel)}</td><td class="whitespace-nowrap px-4 py-3 text-right font-semibold ${direction >= 0 ? 'text-positive' : 'text-ink'}">${direction > 0 ? '+' : direction < 0 ? '−' : ''}${escapeHtml(currency(Math.abs(Number(item.amount || 0))))}</td></tr>`;
	}).join('');
}

function setDefaultDateRange() {
	const end = new Date();
	const start = new Date(end);
	start.setDate(start.getDate() - 29);
	$('financeStartDate').value = dateInputValue(start);
	$('financeEndDate').value = dateInputValue(end);
}

export async function initFinances() {
	try {
		const state = await loadStore();
		transactions = Array.isArray(state.financeTransactions) ? state.financeTransactions : [];
		setDefaultDateRange();
		updateSummary();
		$('financeStartDate').addEventListener('change', updateSummary);
		$('financeEndDate').addEventListener('change', updateSummary);
		$('financeResetDates').addEventListener('click', () => { setDefaultDateRange(); updateSummary(); });
		const dialog = $('financeTransactionDialog');
		const form = $('financeTransactionForm');
		const open = () => {
			$('financeDate').value = dateInputValue(new Date());
			$('financeFormError').classList.add('hidden');
			dialog.showModal();
		};
		$('addFinanceTransaction').addEventListener('click', open);
		$('closeFinanceDialog').addEventListener('click', () => dialog.close());
		$('cancelFinanceDialog').addEventListener('click', () => dialog.close());
		$('financeType').addEventListener('change', () => {
			const adjustment = $('financeType').value === 'adjustment';
			$('financeAdjustmentWrap').classList.toggle('hidden', !adjustment);
			if (adjustment) $('financeCategory').value = 'adjustment';
			else if ($('financeCategory').value === 'adjustment') $('financeCategory').value = $('financeType').value === 'received' ? 'sales' : 'operating';
		});
		form.addEventListener('submit', async (event) => {
			event.preventDefault();
			const button = $('saveFinanceTransaction');
			const error = $('financeFormError');
			error.classList.add('hidden');
			setButtonBusy(button, true, 'Saving…');
			try {
				const payload = {
					type: $('financeType').value,
					account: $('financeAccount').value,
					adjustmentDirection: $('financeAdjustmentDirection').value,
					amount: Number($('financeAmount').value),
					category: $('financeCategory').value,
					date: $('financeDate').value,
					note: $('financeNote').value.trim(),
				};
				const created = await request('/finance-transactions', { method: 'POST', body: payload });
				transactions.unshift(created);
				resetStoreCache();
				form.reset();
				$('financeAdjustmentWrap').classList.add('hidden');
				dialog.close();
				updateSummary();
				toast('Transaction recorded', 'success');
			} catch (cause) {
				error.textContent = cause.message || 'Unable to save this transaction.';
				error.classList.remove('hidden');
			} finally { setButtonBusy(button, false); button.textContent = 'Save transaction'; }
		});
	} catch (cause) {
		$('financeRows').innerHTML = `<tr><td colspan="6" class="px-4 py-12 text-center text-xs text-danger">${escapeHtml(cause.message || 'Could not load financial records.')}</td></tr>`;
		toast(cause.message || 'Could not load financial records.', 'error');
	}
}
