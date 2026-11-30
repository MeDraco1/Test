document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest('[data-password-toggle]');
  if (!button) return;

  const input = document.getElementById(button.getAttribute('aria-controls'));
  if (!(input instanceof HTMLInputElement)) return;

  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  const label = show ? 'Hide password' : 'Show password';
  button.setAttribute('aria-label', label);
  button.setAttribute('title', label);
  button.setAttribute('aria-pressed', String(show));
  button.querySelector('[data-eye]')?.toggleAttribute('hidden', show);
  button.querySelector('[data-eye-off]')?.toggleAttribute('hidden', !show);
});
