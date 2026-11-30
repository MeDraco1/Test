const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isInvoraAdmin(userId) {
  if (!userId || !uuidPattern.test(userId)) return false;
  const allowedIds = String(import.meta.env.INVORA_ADMIN_USER_IDS || process.env.INVORA_ADMIN_USER_IDS || '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter((value) => uuidPattern.test(value));
  return allowedIds.includes(userId.toLowerCase());
}
