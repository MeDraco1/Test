import { formatValue, parseExpression, serializeValue, deserializeValue, zeroValue } from './calculator-engine.js';

const STORAGE_KEY = 'invora-floating-calculator-v1';
const HISTORY_LIMIT = 8;

export function initFloatingCalculator() {
	const root = document.querySelector('[data-floating-calculator]');
	if (!root) return;
	const panel = document.getElementById('floatingCalculatorPanel');
	const toggle = document.getElementById('floatingCalculatorToggle');
	const close = document.getElementById('floatingCalculatorClose');
	const form = document.getElementById('floatingCalculatorForm');
	const input = document.getElementById('floatingCalculatorExpression');
	const result = document.getElementById('floatingCalculatorResult');
	const error = document.getElementById('floatingCalculatorError');
	const copyButton = document.getElementById('floatingCalculatorCopy');
	const historyList = document.getElementById('floatingCalculatorHistory');
	let answer = zeroValue();
	let history = [];
	let previousExpression = '';
	let previousValue = null;
	let cursor = 0;

	try {
		const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
		answer = deserializeValue(saved.answer) || zeroValue();
		history = Array.isArray(saved.history) ? saved.history.filter((item) => typeof item?.expression === 'string' && typeof item?.result === 'string').slice(0, HISTORY_LIMIT) : [];
	} catch { /* Keep the calculator usable when storage is unavailable. */ }

	const save = () => {
		try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ answer: serializeValue(answer), history })); } catch { /* Calculations remain available for this page. */ }
	};
	const showError = (message = '') => {
		error.textContent = message;
		error.classList.toggle('hidden', !message);
	};
	const renderHistory = () => {
		historyList.replaceChildren();
		if (!history.length) {
			const empty = document.createElement('li');
			empty.className = 'px-1 py-2 text-[10px] text-muted';
			empty.textContent = 'Your recent calculations will appear here.';
			historyList.append(empty);
			return;
		}
		history.forEach((item) => {
			const row = document.createElement('li');
			const button = document.createElement('button');
			button.type = 'button';
			button.className = 'flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left hover:bg-panel-muted focus-visible:outline-2 focus-visible:outline-brand';
			const expression = document.createElement('span');
			expression.className = 'min-w-0 truncate font-mono text-[9px] text-muted';
			expression.textContent = item.expression;
			const value = document.createElement('span');
			value.className = 'shrink-0 font-mono text-[10px] font-semibold text-ink';
			value.textContent = item.result;
			button.append(expression, value);
			button.addEventListener('click', () => {
				input.value = item.expression;
				previousExpression = item.expression;
				previousValue = deserializeValue(item.value);
				if (previousValue) { answer = previousValue; result.textContent = item.result; save(); }
				input.focus();
			});
			row.append(button);
			historyList.append(row);
		});
	};
	const calculate = () => {
		const expression = input.value.trim();
		if (!expression) return;
		try {
			const value = parseExpression(expression, { angleMode: 'DEG', answer });
			const formatted = formatValue(value);
			answer = value;
			previousExpression = expression;
			previousValue = value;
			result.textContent = formatted;
			showError();
			history.unshift({ expression, result: formatted, value: serializeValue(value), approximate: Boolean(value.approximate) });
			history = history.slice(0, HISTORY_LIMIT);
			renderHistory();
			save();
		} catch (cause) {
			previousExpression = '';
			previousValue = null;
			result.textContent = 'Error';
			showError(cause instanceof Error ? cause.message : 'Check the expression and try again.');
		}
	};
	const setOpen = (open) => {
		toggle.setAttribute('aria-expanded', String(open));
		toggle.setAttribute('aria-label', `${open ? 'Close' : 'Open'} quick calculator`);
		if (open) {
			panel.hidden = false;
			panel.classList.add('calculator-panel--closed');
			requestAnimationFrame(() => {
				if (toggle.getAttribute('aria-expanded') === 'true') {
					panel.classList.remove('calculator-panel--closed');
					panel.classList.add('calculator-panel--open');
				}
			});
			input.focus({ preventScroll: true });
		} else {
			panel.classList.remove('calculator-panel--open');
			panel.classList.add('calculator-panel--closed');
			window.setTimeout(() => { if (toggle.getAttribute('aria-expanded') !== 'true') panel.hidden = true; }, 180);
			toggle.focus();
		}
	};

	toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
	close.addEventListener('click', () => setOpen(false));
	form.addEventListener('submit', (event) => { event.preventDefault(); calculate(); });
	input.addEventListener('input', () => {
		cursor = input.selectionStart ?? input.value.length;
		if (input.value.trim() !== previousExpression) { previousExpression = ''; previousValue = null; }
		showError();
	});
	input.addEventListener('keydown', (event) => {
		if (event.key === 'Escape') { event.preventDefault(); setOpen(false); }
		if (event.key === 'ArrowUp' && history.length) {
			event.preventDefault();
			input.value = history[0].expression;
			input.setSelectionRange(input.value.length, input.value.length);
		}
	});
	root.querySelectorAll('[data-mini-insert]').forEach((button) => {
		button.addEventListener('mousedown', (event) => event.preventDefault());
		button.addEventListener('click', () => {
			const token = button.dataset.miniInsert;
			let start = input.selectionStart ?? cursor;
			let end = input.selectionEnd ?? start;
			if (previousValue && input.value.trim() === previousExpression) {
				const operator = ['+', '-', '*', '/', '^', '%', 'mod', ')'].includes(token);
				input.value = operator ? 'Ans' : '';
				start = end = input.value.length;
				previousExpression = '';
				previousValue = null;
			}
			input.value = input.value.slice(0, start) + token + input.value.slice(end);
			cursor = start + token.length;
			input.focus();
			input.setSelectionRange(cursor, cursor);
			showError();
		});
	});
	root.querySelector('[data-mini-action="clear"]').addEventListener('click', () => {
		input.value = '';
		answer = zeroValue();
		previousExpression = '';
		previousValue = null;
		result.textContent = '0';
		showError();
		save();
		input.focus();
	});
	document.getElementById('floatingCalculatorClearHistory').addEventListener('click', () => {
		history = [];
		renderHistory();
		save();
	});
	copyButton.addEventListener('click', async () => {
		try {
			const value = result.textContent || '0';
			if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
			else {
				const temp = document.createElement('textarea');
				temp.value = value;
				temp.setAttribute('readonly', '');
				temp.style.position = 'fixed';
				document.body.append(temp);
				temp.select();
				if (!document.execCommand('copy')) throw new Error('Copy is unavailable in this browser.');
				temp.remove();
			}
			copyButton.setAttribute('aria-label', 'Result copied');
			copyButton.lastChild.textContent = 'Copied';
			window.setTimeout(() => {
				copyButton.setAttribute('aria-label', 'Copy result');
				copyButton.lastChild.textContent = 'Copy result';
			}, 1400);
		} catch { showError('Copy is unavailable in this browser.'); }
	});
	document.addEventListener('keydown', (event) => {
		if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') setOpen(false);
	});

	result.textContent = formatValue(answer);
	renderHistory();
}
