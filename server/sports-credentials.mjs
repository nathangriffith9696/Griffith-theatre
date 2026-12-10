import { createCredentialSettings } from './credential-settings.mjs';
import { createLiveSportsProvider } from './live-sports-provider.mjs';

export function createSportsCredentials(directory, environmentKey, changed) {
  const settings = createCredentialSettings({
    directory, filename: 'balldontlie.key', environmentKey, endpoint: '/api/settings/sports-key',
    changed(key) {
      current.stop();
      current = createLiveSportsProvider({ key });
      changed();
    },
  });
  let current = createLiveSportsProvider({ key: settings.read() });
  const provider = {
    configured: () => Boolean(settings.read()),
    poll: (receive) => current.poll(receive),
    stop: () => current.stop(),
  };
  return { provider, handle: settings.handle };
}
