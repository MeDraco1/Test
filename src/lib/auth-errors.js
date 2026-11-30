export function classifyAuthError(error) {
  const code = String(error?.code || '').toLowerCase();
  const message = String(error?.message || '').toLowerCase();
  const status = Number(error?.status || 0);

  if (status === 429 || code.includes('rate_limit') || /rate limit|too many requests|only request this after/.test(message)) return 'rate-limit';
  if (code === 'email_not_confirmed' || /email not confirmed|email_not_confirmed/.test(message)) return 'confirmation';
  if (code === 'invalid_credentials' || code === 'invalid_grant') return 'credentials';
  if (code === 'user_already_exists' || code === '23505' || /already registered|already exists|duplicate key|users_email_partial_key/.test(message)) return 'duplicate';
  if (code.includes('invalid_email') || /invalid email|email address is invalid/.test(message)) return 'invalid-email';
  if (code.includes('weak_password') || /password.*(weak|short|characters|required|compromised)|weak password/.test(message)) return 'password';
  if (/failed to fetch|fetch failed|network|timeout|econn|connection refused/.test(message) || error?.name === 'FetchError') return 'network';
  if (/smtp|mailer|email provider|sending (a |the )?(confirmation )?email|error sending/.test(message) || code.includes('email_provider')) return 'email-service';
  return 'setup';
}
