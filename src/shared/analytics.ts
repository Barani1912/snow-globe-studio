export type AnalyticsEventName =
  | 'landing_view'
  | 'experience_started'
  | 'experience_completed'
  | 'share_clicked'
  | 'referral_landing'
  | 'export_success'
  | 'error_code';

export interface AnalyticsPayload {
  event: AnalyticsEventName;
  code?: string;
}

/**
 * Privacy-preserving in-memory telemetry hook:
 * Never logs personal text, uploaded photos, full URLs, or URL fragments.
 */
export function trackEvent(event: AnalyticsEventName, code?: string): void {
  if (typeof window === 'undefined') return;
  const payload: AnalyticsPayload = code ? { event, code } : { event };
  // Dispatch non-identifying local custom event for optional host instrumentation
  window.dispatchEvent(new CustomEvent('snowglobe:metric', { detail: payload }));
}
