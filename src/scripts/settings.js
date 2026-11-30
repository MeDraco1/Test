import { request, loadStore, downloadBlob } from './store.js';
import { readSettings, saveSettings, THEME_KEY, toast } from './ui.js';
import { setTheme } from './theme.js';

const $ = (id) => document.getElementById(id);

function currentTheme() {
	try {
		const saved = localStorage.getItem(THEME_KEY);
		if (saved) return saved;
		const legacy = localStorage.getItem('dark-mode');
		return legacy === null ? 'system' : legacy === 'false' ? 'light' : 'dark';
	} catch { return 'system'; }
}

function localDateStamp(date = new Date()) {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export async function initSettings() {
	const saved = readSettings();
	$('workspaceName').value = saved.workspaceName || '';
	$('currencyCode').value = /^[A-Z]{3}$/.test(saved.currency || '') ? saved.currency : 'USD';
	$('themePreference').value = currentTheme();
	initAssistantKeySettings();

	$('settingsForm').addEventListener('submit', (event) => {
		event.preventDefault();
		const workspaceName = $('workspaceName').value.trim().slice(0, 60);
		const currency = $('currencyCode').value;
		const theme = $('themePreference').value;
		try {
			saveSettings({ ...readSettings(), workspaceName, currency });
			setTheme(theme);
			const workspaceLabel = document.getElementById('workspaceNameLabel');
			if (workspaceLabel) workspaceLabel.textContent = workspaceName || 'Local workspace';
			$('settingsSaved').textContent = 'Preferences saved.';
			toast('Preferences saved', 'success');
		} catch {
			$('settingsSaved').textContent = 'Browser storage is unavailable. Preferences could not be saved.';
			toast('Could not save preferences', 'error');
		}
	});

	$('downloadBackup').addEventListener('click', async () => {
		const button = $('downloadBackup');
		button.disabled = true;
		button.setAttribute('aria-busy', 'true');
		$('backupStatus').textContent = 'Preparing a current backup…';
		try {
			const state = await request('/store');
			const preferences = readSettings();
			const backup = {
				application: 'INVORA',
				schemaVersion: 1,
				exportedAt: new Date().toISOString(),
				preferences: { ...preferences, theme: currentTheme() },
				data: {
					products: state.products || [],
					suppliers: state.suppliers || [],
					movements: state.movements || [],
					orders: state.orders || [],
					purchaseOrders: state.purchaseOrders || [],
				},
			};
			const date = localDateStamp();
			downloadBlob(`invora-backup-${date}.json`, JSON.stringify(backup, null, 2), 'application/json;charset=utf-8');
			$('backupStatus').textContent = 'Backup downloaded. Store it somewhere separate from this device.';
			toast('JSON backup downloaded', 'success');
		} catch (error) {
			$('backupStatus').textContent = error.message;
			toast(error.message, 'error');
		} finally {
			button.disabled = false;
			button.removeAttribute('aria-busy');
		}
	});

	// Resolve migration first so the header’s alert count reflects the same dataset as the app.
	try { await loadStore(); } catch (error) { toast(error.message, 'error'); }
}

async function initAssistantKeySettings() {
	const status = $('assistantKeyStatus');
	const form = $('assistantKeyForm');
	const input = $('assistantApiKey');
	const saveButton = $('saveAssistantKey');
	const removeButton = $('removeAssistantKey');
	if (!form || !input || !status) return;
	const setConfigured = (configured, source = configured ? 'workspace' : 'none') => {
		status.textContent = configured
			? 'A Gemini API key is encrypted for this business workspace. The key itself is never shown again.'
			: 'No API key is saved for this workspace yet.';
		removeButton.disabled = !configured;
		removeButton.classList.toggle('opacity-50', !configured);
	};
	try {
		const state = await request('/assistant/key');
		setConfigured(Boolean(state.configured), state.source);
	} catch (error) {
		status.textContent = error.message;
	}
	try {
		const config = await request('/assistant/model');
		$('assistantModel').value = config.model;
	} catch { /* The model selector keeps the built-in default if unavailable. */ }
	try {
		const usage = await request('/assistant/usage');
		$('assistantTokenLimit').value = usage.dailyTokenLimit;
		$('assistantUsageStatus').textContent = `${Number(usage.totalTokens).toLocaleString()} tokens used today (${Number(usage.inputTokens).toLocaleString()} in, ${Number(usage.outputTokens).toLocaleString()} out) across ${usage.requests} Gemini responses. Usage resets daily.`;
	} catch (error) { $('assistantUsageStatus').textContent = error.message; }
	$('saveAssistantLimit').addEventListener('click', async () => {
		const button = $('saveAssistantLimit'); button.disabled = true;
		try {
			const usage = await request('/assistant/usage', { method: 'POST', body: { dailyTokenLimit: Number($('assistantTokenLimit').value) } });
			$('assistantTokenLimit').value = usage.dailyTokenLimit;
			$('assistantUsageStatus').textContent = `Daily cap saved. ${Number(usage.totalTokens).toLocaleString()} tokens used today; usage resets daily.`;
			toast('Daily token cap saved', 'success');
		} catch (error) { $('assistantUsageStatus').textContent = error.message; toast(error.message, 'error'); }
		finally { button.disabled = false; }
	});
	$('assistantModel').addEventListener('change', async () => {
		try {
			await request('/assistant/model', { method: 'POST', body: { model: $('assistantModel').value } });
			toast('Assistant model updated', 'success');
		} catch (error) { status.textContent = error.message; toast(error.message, 'error'); }
	});
	form.addEventListener('submit', async (event) => {
		event.preventDefault();
		const apiKey = input.value.trim();
		if (!apiKey) { status.textContent = 'Paste your Gemini API key first.'; return; }
		saveButton.disabled = true;
		status.textContent = 'Encrypting and saving key for this workspace…';
		try {
			const state = await request('/assistant/key', { method: 'POST', body: { apiKey } });
			input.value = '';
			setConfigured(Boolean(state.configured), state.source);
			toast('Gemini key saved', 'success');
		} catch (error) {
			status.textContent = error.message;
			toast(error.message, 'error');
		} finally { saveButton.disabled = false; }
	});
	removeButton.addEventListener('click', async () => {
		removeButton.disabled = true;
		status.textContent = 'Removing saved key…';
		try {
			const state = await request('/assistant/key', { method: 'DELETE' });
			setConfigured(Boolean(state.configured), state.source);
			input.value = '';
			toast('Gemini key removed', 'success');
		} catch (error) {
			status.textContent = error.message;
			removeButton.disabled = false;
			toast(error.message, 'error');
		}
	});
}
