export const inquiryStatuses = [
  ['new', 'New'],
  ['in_progress', 'In progress'],
  ['closed', 'Closed'],
] as const;

export const notificationLabels: Record<string, string> = {
  queued: 'Queued',
  leased: 'Processing',
  provider_accepted: 'Accepted by email provider',
  retry_wait: 'Waiting for retry',
  failed: 'Failed',
  unknown: 'Unknown',
};

export const contentTypes: Record<string, string> = {
  page: 'Page',
  service: 'Service',
  article: 'Insight',
  legal: 'Legal',
  form_settings: 'Form settings',
};

const timeFormat = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata',
});

export function ownerDate(timestamp: string | number) {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : timeFormat.format(date) + ' IST';
}
