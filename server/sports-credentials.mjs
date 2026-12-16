import { createCredentialSettings } from './credential-settings.mjs';
import { createLiveSportsProvider } from './live-sports-provider.mjs';

export function createSportsCredentials(directory, environmentKey, changed, nba) {
  const settings = createCredentialSettings({
    directory, filename: 'balldontlie.key', environmentKey, endpoint: '/api/settings/sports-key',
    changed(key) {
      current.stop();
      current = createLiveSportsProvider({ key, onlyNfl: true });
      changed();
    },
  });
  let current = createLiveSportsProvider({ key: settings.read(), onlyNfl: true });
  const provider = {
    configured: league => league === 'NBA' || Boolean(settings.read()),
    async poll(receive) {
      const [results] = await Promise.all([current.poll(receive), nba.poll(receive)]);
      return results;
    },
    watch: nba.watch,
    stop() {
      current.stop();
      nba.stop();
    },
  };
  return { provider, handle: settings.handle };
}
