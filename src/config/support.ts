export const supportContacts = {
  xUrl: 'PLACEHOLDER_X_URL',
  instagramUrl: 'PLACEHOLDER_INSTAGRAM_URL',
  email: 'PLACEHOLDER_SUPPORT_EMAIL',
} as const;

export const isConfiguredContact = (value: string) =>
  Boolean(value && !value.startsWith('PLACEHOLDER_'));
