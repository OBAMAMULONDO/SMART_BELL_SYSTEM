import { PostHog } from 'posthog-node';
import { env } from './env.js';

// One PostHog client per process. `posthog` is null when POSTHOG_API_KEY is not
// configured, so callers must use optional chaining: posthog?.capture({ ... }).
function createPostHog() {
  if (!env.posthogApiKey) {
    if (env.nodeEnv !== 'production') {
      console.warn(
        'POSTHOG_API_KEY variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once POSTHOG_API_KEY is configured'
      );
    }
    return null;
  }
  return new PostHog(env.posthogApiKey, {
    host: env.posthogApiHost || undefined,
    enableExceptionAutocapture: true,
    // Enables the native PostHog Logs API (posthog.logger), used by config/logger.js.
    logs: { serviceName: 'smart-bell-server' },
  });
}

export const posthog = createPostHog();
