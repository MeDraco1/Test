import { request } from './store.js';

const $ = (id) => document.getElementById(id);
const HISTORY_KEY = 'inventory-pro-assistant-history-v1';
const PENDING_KEY = 'inventory-pro-assistant-pending-v1';
const history = [];
const pendingActions = [];
let activeController;

function saveHistory() {
	try { sessionStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-24))); } catch { /* Chat remains available for the current page. */ }
}
function savePending() { try { sessionStorage.setItem(PENDING_KEY, JSON.stringify(pendingActions)); } catch { /* Confirmation remains usable until this page closes. */ } }

function appendMessage(role, content) {
	$('assistantWelcome')?.remove();
	const wrapper = document.createElement('div');
	wrapper.className = role === 'user'
		? 'max-w-[88%] self-end rounded-xl rounded-tr-sm bg-brand px-4 py-3 text-[13px] leading-6 text-white whitespace-pre-wrap break-words'
		: 'max-w-[88%] self-start rounded-xl rounded-tl-sm bg-panel-muted px-4 py-3 text-[13px] leading-6 text-ink whitespace-pre-wrap break-words';
	wrapper.textContent = content;
	$('assistantMessages').append(wrapper);
	$('assistantMessages').scrollTop = $('assistantMessages').scrollHeight;
	return wrapper;
}

function renderUsage(usage) {
	if (!usage) return;
	const total = Number(usage.totalTokens) || 0;
	const limit = Number(usage.dailyTokenLimit) || 0;
	$('assistantUsage').textContent = `${total.toLocaleString()} / ${limit.toLocaleString()} daily tokens used`;
}

function parseSseBlock(block) {
	let event = 'message';
	const data = [];
	for (const line of block.split(/\r?\n/)) {
		if (line.startsWith('event:')) event = line.slice(6).trim();
		else if (line.startsWith('data:')) data.push(line.slice(5).trim());
	}
	return { event, data: data.join('\n') };
}

async function streamChat(message) {
	const response = await fetch('/api/assistant/chat/stream/', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ message, history: history.slice(-12) }),
		signal: activeController.signal,
	});
	if (!response.ok) {
		const data = await response.json().catch(() => ({}));
		throw new Error(data.error || `Request failed (${response.status}).`);
	}
	if (!response.body) throw new Error('This browser could not open the assistant response stream.');
	const reader = response.body.getReader();
	const decoder = new TextDecoder();
	let buffer = '';
	let reply = '';
	let pending = null;
	let latestUsage = null;
	let bubble;
	const consume = (block) => {
		const parsed = parseSseBlock(block);
		if (!parsed.data) return;
		const data = JSON.parse(parsed.data);
		if (parsed.event === 'delta') {
			reply += String(data.text || '');
			if (!bubble) bubble = appendMessage('assistant', '');
			bubble.textContent = reply;
			$('assistantMessages').scrollTop = $('assistantMessages').scrollHeight;
		} else if (parsed.event === 'status') {
			$('assistantStatus').textContent = data.message || 'Working...';
		} else if (parsed.event === 'done') {
			pending = data.pending || null;
			latestUsage = data.usage || null;
		} else if (parsed.event === 'error') {
			throw new Error(data.error || 'The assistant request failed.');
		}
	};
	while (true) {
		const { value, done } = await reader.read();
		buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
		let boundary;
		while ((boundary = buffer.search(/\r?\n\r?\n/)) >= 0) {
			const block = buffer.slice(0, boundary);
			const delimiter = buffer.slice(boundary).match(/^\r?\n\r?\n/)[0];
			buffer = buffer.slice(boundary + delimiter.length);
			consume(block);
		}
		if (done) break;
	}
	if (buffer.trim()) consume(buffer);
	if (latestUsage) renderUsage(latestUsage);
	return { reply, pending };
}

function renderPending(pending) {
	if (!pending?.token) return;
	if (!pendingActions.some((item) => item.token === pending.token)) pendingActions.push(pending);
	savePending();
	const card = document.createElement('section');
	card.className = 'max-w-[92%] self-start rounded-xl border border-warning/40 bg-panel p-4 text-ink shadow-card';
	card.setAttribute('aria-label', 'Review pending action');
	const heading = document.createElement('h3'); heading.className = 'text-xs font-semibold'; heading.textContent = 'Review before applying';
	const summary = document.createElement('p'); summary.className = 'mt-1 text-xs leading-5 text-muted'; summary.textContent = String(pending.description || 'Confirm the proposed change.');
	const preview = document.createElement('pre'); preview.className = 'mt-2 max-h-36 overflow-auto rounded-lg bg-panel-muted p-2 text-[10px] leading-4 text-muted';
	preview.textContent = JSON.stringify(pending.preview ?? {}, null, 2);
	const actions = document.createElement('div'); actions.className = 'mt-3 flex gap-2';
	const confirm = document.createElement('button'); confirm.type = 'button'; confirm.className = 'rounded-lg bg-brand px-3 py-2 text-[11px] font-semibold text-white hover:bg-brand-strong'; confirm.textContent = 'Confirm action';
	const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'rounded-lg border border-line px-3 py-2 text-[11px] font-semibold text-muted hover:bg-panel-muted'; cancel.textContent = 'Cancel';
	const result = document.createElement('p'); result.className = 'mt-2 text-[11px] text-muted'; result.setAttribute('role', 'status');
	confirm.addEventListener('click', async () => {
		confirm.disabled = cancel.disabled = true; result.textContent = 'Applying the confirmed action...';
		try {
			const data = await request('/assistant/confirm', { method: 'POST', body: { token: pending.token } });
			const completed = `Confirmed and completed: ${String(pending.description || 'change')}`;
			result.textContent = completed;
			const pendingIndex = pendingActions.findIndex((item) => item.token === pending.token); if (pendingIndex >= 0) pendingActions.splice(pendingIndex, 1); savePending();
			history.push({ role: 'assistant', content: completed }); saveHistory();
			const done = document.createElement('button'); done.type = 'button'; done.className = 'mt-2 text-[10px] font-semibold text-brand'; done.textContent = 'Done';
			done.addEventListener('click', () => card.remove()); actions.append(done);
			if (data.result?.error) result.textContent = `The app rejected the change: ${data.result.error}`;
		} catch (error) { result.textContent = error.message; confirm.disabled = false; cancel.disabled = false; }
	});
	cancel.addEventListener('click', async () => {
		cancel.disabled = true;
		try { await request('/assistant/cancel', { method: 'POST', body: { token: pending.token } }); } catch { /* Expired action tokens are discarded by the server. */ }
		const pendingIndex = pendingActions.findIndex((item) => item.token === pending.token); if (pendingIndex >= 0) pendingActions.splice(pendingIndex, 1); savePending();
		card.remove();
	});
	actions.append(confirm, cancel); card.append(heading, summary, preview, actions, result);
	$('assistantMessages').append(card); $('assistantMessages').scrollTop = $('assistantMessages').scrollHeight;
}

export async function initAssistant() {
	const form = $('assistantChatForm'), input = $('assistantMessage'), send = $('assistantSend'), stop = $('assistantStop'), notice = $('assistantNotice');
	try {
		const saved = JSON.parse(sessionStorage.getItem(HISTORY_KEY) || '[]');
		for (const item of saved.slice(-24)) if (['user', 'assistant'].includes(item.role) && typeof item.content === 'string') { history.push(item); appendMessage(item.role, item.content); }
	} catch { /* Ignore invalid or unavailable session state. */ }
	try {
		const savedPending = JSON.parse(sessionStorage.getItem(PENDING_KEY) || '[]');
		for (const item of savedPending.slice(0, 10)) if (typeof item.token === 'string') renderPending(item);
	} catch { /* Pending confirmations can be prepared again if session state is unavailable. */ }
	try {
		const [status, usage] = await Promise.all([request('/assistant/key'), request('/assistant/usage')]);
		if (!status.configured) { notice.textContent = 'Add your Gemini API key in Settings to start chatting.'; notice.classList.remove('hidden'); }
		renderUsage(usage);
	} catch (error) { notice.textContent = error.message; notice.classList.remove('hidden'); }
	$('clearAssistantChat').addEventListener('click', () => {
		activeController?.abort();
		for (const item of pendingActions) void request('/assistant/cancel', { method: 'POST', body: { token: item.token } }).catch(() => {});
		pendingActions.length = 0; savePending();
		history.length = 0;
		try { sessionStorage.removeItem(HISTORY_KEY); } catch { }
		$('assistantMessages').replaceChildren();
		const welcome = document.createElement('div'); welcome.id = 'assistantWelcome'; welcome.className = 'max-w-[88%] self-start rounded-xl rounded-tl-sm bg-panel-muted px-4 py-3 text-[13px] leading-6 text-ink';
		welcome.textContent = 'New conversation. Ask a read-only question about your inventory, sales, suppliers, stock history, or reports.';
		$('assistantMessages').append(welcome);
	});
	stop.addEventListener('click', () => activeController?.abort());
	form.addEventListener('submit', async (event) => {
		event.preventDefault();
		const message = input.value.trim(); if (!message || send.disabled) return;
		appendMessage('user', message); history.push({ role: 'user', content: message }); saveHistory(); input.value = '';
		send.disabled = true; send.setAttribute('aria-busy', 'true'); send.lastChild.textContent = 'Working...'; stop.classList.remove('hidden'); $('assistantStatus').textContent = 'Connecting to Gemini...'; notice.classList.add('hidden');
		activeController = new AbortController();
		try {
			const result = await streamChat(message);
			if (result.reply) { history.push({ role: 'assistant', content: result.reply }); saveHistory(); }
			for (const action of (Array.isArray(result.pending) ? result.pending : result.pending ? [result.pending] : [])) renderPending(action);
			$('assistantStatus').textContent = 'Ready';
		} catch (error) {
			appendMessage('assistant', error.name === 'AbortError' ? 'This request was interrupted.' : error.message);
			$('assistantStatus').textContent = 'Ready';
		} finally {
			activeController = undefined; send.disabled = false; send.removeAttribute('aria-busy'); send.lastChild.textContent = 'Send'; stop.classList.add('hidden'); input.focus();
		}
	});
}
