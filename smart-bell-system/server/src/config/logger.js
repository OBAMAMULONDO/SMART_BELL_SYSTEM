import { posthog } from './posthog.js';

// Dedicated logger for PostHog Logs. Only lines emitted through `appLogger` are
// exported; the app's existing console.* output is not routed here.
// No-op when PostHog is not configured. Emit and move on - never await delivery.
export const appLogger = {
  info: (message, attributes) => posthog?.logger.info(message, attributes),
  warn: (message, attributes) => posthog?.logger.warn(message, attributes),
  error: (message, attributes) => posthog?.logger.error(message, attributes),
};
