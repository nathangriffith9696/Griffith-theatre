import { createCredentialSettings } from './credential-settings.mjs';
import { createLiveSportsProvider } from './live-sports-provider.mjs';

export function createSportsCredentials(directory, environmentKey, changed, nba) {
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
    configured: league => league === 'NBA' || Boolean(settings.read()),
    async poll(receive) {
      const bdl = current;
      let primary;
      const [results] = await Promise.all([
        bdl.poll(receive, ['NFL']),
        nba.poll(result => {
          primary = result;
          if (result.status === 'ok') receive(result);
        }),
      ]);
      if (nba.failure && bdl === current) {
        const [fallback] = await bdl.poll(undefined, ['NBA']);
        if (fallback?.status === 'ok') receive(nba.fallback(fallback));
        else if (fallback || primary) receive({ ...nba.failure, checkedAt: fallback?.checkedAt ?? primary?.checkedAt });
      }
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
