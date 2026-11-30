import {
	addValues,
	deserializeValue,
	formatValue,
	parseExpression,
	serializeValue,
	subtractValues,
	zeroValue,
} from './calculator-engine.js';

const STORAGE_KEY = 'inventory-pro-calculator-v1';
const HISTORY_LIMIT = 8;

export function initCalculator() {
	const expressionInput = document.getElementById('calculatorExpression');
	const resultOutput = document.getElementById('calculatorResult');
	const errorOutput = document.getElementById('calculatorError');
	const accuracyOutput = document.getElementById('calculatorAccuracy');
	const historyList = document.getElementById('calculatorHistory');
	const angleButton = document.getElementById('angleModeToggle');
	const memoryState = document.getElementById('calculatorMemoryState');
	if (!expressionInput || !resultOutput || !errorOutput || !historyList || !angleButton) return;

	let angleMode = 'DEG';
	let answer = zeroValue();
	let memory = null;
	let history = [];
	let lastEvaluated = false;
	let cursorStart = 0;
	let cursorEnd = 0;

	try {
		const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
		angleMode = saved.angleMode === 'RAD' ? 'RAD' : 'DEG';
		answer = deserializeValue(saved.answer) || zeroValue();
		memory = deserializeValue(saved.memory);
		history = Array.isArray(saved.history) ? saved.history.filter((item) => item && typeof item.expression === 'string' && typeof item.result === 'string').slice(0, HISTORY_LIMIT) : [];
	} catch { /* The calculator remains usable when browser storage is unavailable. */ }

	function saveState() {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify({
				angleMode,
				answer: serializeValue(answer),
				memory: serializeValue(memory),
				history,
			}));
		} catch { /* Calculations still work if browser storage is full or disabled. */ }
	}

	function showError(message = '') {
		errorOutput.textContent = message;
		errorOutput.classList.toggle('hidden', !message);
		resultOutput.classList.toggle('text-danger', Boolean(message));
		resultOutput.classList.toggle('text-ink', !message);
	}

	function updateMemoryLabel() {
		memoryState.textContent = memory ? `Memory · ${formatValue(memory)}` : 'Memory empty';
	}

	function updateAngleLabel() {
		angleButton.textContent = angleMode;
		const nextMode = angleMode === 'DEG' ? 'radians' : 'degrees';
		angleButton.setAttribute('aria-label', `Angle mode: ${angleMode === 'DEG' ? 'degrees' : 'radians'}. Activate to switch to ${nextMode}`);
		angleButton.title = `Switch to ${nextMode}`;
	}

	function renderHistory() {
		historyList.replaceChildren();
		if (!history.length) {
			const empty = document.createElement('li');
			empty.className = 'px-5 py-12 text-center text-xs text-muted';
			empty.textContent = 'Your calculations will appear here.';
			historyList.append(empty);
			return;
		}
		history.forEach((item, index) => {
			const row = document.createElement('li');
			const button = document.createElement('button');
			const expression = document.createElement('span');
			const result = document.createElement('strong');
			button.type = 'button';
			button.dataset.historyIndex = String(index);
			button.className = 'block w-full px-4 py-3.5 text-left transition-colors hover:bg-panel-muted focus-visible:bg-panel-muted sm:px-5';
			expression.className = 'block break-all font-mono text-[10px] leading-5 text-muted';
			result.className = 'mt-1 block break-all text-right font-mono text-sm font-semibold text-ink';
			expression.textContent = item.expression;
			result.textContent = `${item.approximate ? '≈ ' : ''}${item.result}`;
			button.append(expression, result);
			row.append(button);
			historyList.append(row);
		});
	}

	function rememberCursor() {
		cursorStart = expressionInput.selectionStart ?? expressionInput.value.length;
		cursorEnd = expressionInput.selectionEnd ?? cursorStart;
	}

	function setExpression(value, caret = value.length, focus = true) {
		expressionInput.value = value.slice(0, 512);
		cursorStart = cursorEnd = Math.min(caret, expressionInput.value.length);
		if (focus) {
			expressionInput.focus({ preventScroll: true });
			expressionInput.setSelectionRange(cursorStart, cursorEnd);
		}
		showError();
	}

	function insertText(text) {
		let current = expressionInput.value;
		let start = document.activeElement === expressionInput ? expressionInput.selectionStart : cursorStart;
		let end = document.activeElement === expressionInput ? expressionInput.selectionEnd : cursorEnd;
		if (start === null || end === null) start = end = current.length;
		if (lastEvaluated) {
			const continuesAnswer = ['+', '-', '*', '/', '^', '!', '%', 'mod', ')'].includes(text) || text.startsWith('^');
			current = continuesAnswer ? 'Ans' : '';
			start = end = current.length;
			lastEvaluated = false;
		}
		const next = current.slice(0, start) + text + current.slice(end);
		if (next.length > 512) {
			showError('Expressions are limited to 512 characters.');
			return;
		}
		setExpression(next, start + text.length);
	}

	function calculate() {
		try {
			const source = expressionInput.value.trim();
			const value = parseExpression(source, { angleMode, answer, memory });
			const formatted = formatValue(value);
			answer = value;
			resultOutput.textContent = formatted;
			accuracyOutput.textContent = value.approximate
				? 'Scientific result · about 15–17 significant digits'
				: 'Exact rational result · rounded display';
			lastEvaluated = true;
			showError();
			history.unshift({
				expression: source,
				result: formatted,
				approximate: Boolean(value.approximate),
				value: serializeValue(value),
			});
			history = history.slice(0, HISTORY_LIMIT);
			renderHistory();
			saveState();
		} catch (error) {
			lastEvaluated = false;
			resultOutput.textContent = 'Error';
			accuracyOutput.textContent = 'Check the expression and try again';
			showError(error instanceof Error ? error.message : 'Unable to calculate that expression.');
		}
	}

	function clearCalculator() {
		setExpression('');
		answer = zeroValue();
		resultOutput.textContent = '0';
		accuracyOutput.textContent = 'Exact rational result · rounded display';
		lastEvaluated = false;
		saveState();
	}

	function deletePrevious() {
		if (lastEvaluated) {
			setExpression('');
			lastEvaluated = false;
			return;
		}
		const current = expressionInput.value;
		const start = document.activeElement === expressionInput ? (expressionInput.selectionStart ?? current.length) : cursorStart;
		const end = document.activeElement === expressionInput ? (expressionInput.selectionEnd ?? start) : cursorEnd;
		if (start !== end) setExpression(current.slice(0, start) + current.slice(end), start);
		else if (start > 0) setExpression(current.slice(0, start - 1) + current.slice(end), start - 1);
	}

	function toggleSign() {
		let current = expressionInput.value.trim();
		if (lastEvaluated) current = 'Ans';
		if (!current) {
			insertText('-');
			return;
		}
		const toggled = current.startsWith('-(') && current.endsWith(')')
			? current.slice(2, -1)
			: `-(${current})`;
		lastEvaluated = false;
		setExpression(toggled);
	}

	function showMemoryMessage(message) {
		memoryState.textContent = message;
		window.setTimeout(updateMemoryLabel, 1800);
	}

	function memoryAction(action) {
		if (action === 'memory-clear') {
			memory = null;
			updateMemoryLabel();
			saveState();
			return;
		}
		if (action === 'memory-recall') {
			if (!memory) {
				showMemoryMessage('Memory is empty');
				return;
			}
			insertText('mem');
			return;
		}
		if (action === 'memory-store') memory = answer;
		else if (action === 'memory-add') memory = memory ? addValues(memory, answer) : answer;
		else if (action === 'memory-subtract') memory = memory ? subtractValues(memory, answer) : subtractValues(zeroValue(), answer);
		updateMemoryLabel();
		saveState();
	}

	async function copyResult() {
		const text = resultOutput.textContent || '0';
		try {
			if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
			else {
				const temporary = document.createElement('textarea');
				temporary.value = text;
				temporary.setAttribute('readonly', '');
				temporary.style.position = 'fixed';
				temporary.style.opacity = '0';
				document.body.append(temporary);
				temporary.select();
				const copied = document.execCommand('copy');
				temporary.remove();
				if (!copied) throw new Error('Copy is unavailable in this browser.');
			}
			showMemoryMessage('Result copied');
		} catch {
			showMemoryMessage('Copy is unavailable');
		}
	}

	function handleAction(action) {
		if (action === 'clear') clearCalculator();
		else if (action === 'evaluate') calculate();
		else if (action === 'backspace') deletePrevious();
		else if (action === 'sign') toggleSign();
		else if (action.startsWith('memory-')) memoryAction(action);
		else if (action === 'history-clear') {
			history = [];
			renderHistory();
			saveState();
		}
	}

	document.querySelectorAll('#mainContent [data-insert], #mainContent [data-action]').forEach((button) => {
		button.addEventListener('mousedown', (event) => event.preventDefault());
		button.addEventListener('click', () => {
			const action = button.dataset.action;
			if (action) handleAction(action);
			else if (button.dataset.insert) insertText(button.dataset.insert);
		});
	});

	expressionInput.addEventListener('input', () => {
		lastEvaluated = false;
		rememberCursor();
		showError();
	});
	expressionInput.addEventListener('click', rememberCursor);
	expressionInput.addEventListener('keyup', rememberCursor);
	expressionInput.addEventListener('select', rememberCursor);
	expressionInput.addEventListener('keydown', (event) => {
		if (event.key === 'Enter') {
			event.preventDefault();
			calculate();
		} else if (event.key === 'Escape') {
			event.preventDefault();
			clearCalculator();
		}
	});

	angleButton.addEventListener('click', () => {
		angleMode = angleMode === 'DEG' ? 'RAD' : 'DEG';
		updateAngleLabel();
		saveState();
	});
	document.getElementById('copyCalculatorResult')?.addEventListener('click', copyResult);
	historyList.addEventListener('click', (event) => {
		const button = event.target.closest('[data-history-index]');
		if (!button) return;
		const item = history[Number(button.dataset.historyIndex)];
		if (!item) return;
		setExpression(item.expression);
		const previousValue = deserializeValue(item.value);
		if (previousValue) {
			answer = previousValue;
			resultOutput.textContent = formatValue(previousValue);
			accuracyOutput.textContent = previousValue.approximate
				? 'Scientific result · about 15–17 significant digits'
				: 'Exact rational result · rounded display';
			lastEvaluated = true;
		}
		saveState();
	});

	window.addEventListener('keydown', (event) => {
		const target = event.target;
		if (target === expressionInput) return;
		if (target instanceof HTMLElement && target.closest('button, a, input, textarea, select, [contenteditable="true"], [role="button"]')) return;
		if (event.key === 'Enter' || event.key === '=') {
			event.preventDefault();
			calculate();
		} else if (event.key === 'Escape' || event.key === 'Delete') {
			event.preventDefault();
			clearCalculator();
		} else if (event.key === 'Backspace') {
			event.preventDefault();
			deletePrevious();
		} else if (/^[0-9.+\-*/^()%!]$/.test(event.key)) {
			event.preventDefault();
			insertText(event.key);
		}
	});

	updateAngleLabel();
	updateMemoryLabel();
	resultOutput.textContent = formatValue(answer);
	accuracyOutput.textContent = answer.approximate
		? 'Scientific result · about 15–17 significant digits'
		: 'Exact rational result · rounded display';
	renderHistory();
}
