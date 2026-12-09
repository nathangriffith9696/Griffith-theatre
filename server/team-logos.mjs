import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { abbreviationArtwork, isTeamId, team } from '../lib/sports-branding.ts';

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

async function readPng(path) {
  try {
    const data = await readFile(path);
    return data.subarray(0, 8).equals(pngSignature) ? data : null;
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EISDIR' || error.code === 'EACCES') return null;
    throw error;
  }
}

export function createTeamLogoHandler(directory) {
  return async (request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const match = /^\/api\/team-logo\/((?:nba|nfl)-[a-z0-9]+)\.png$/.exec(pathname);
    if (!match || !isTeamId(match[1]) || !['GET', 'HEAD'].includes(request.method)) return false;
    const brand = team(match[1]);
    const local = directory ? await readPng(resolve(directory, brand.id + '.png')) : null;
    const bundled = !local && brand.bundledLogo ? await readPng(resolve('public', '.' + brand.bundledLogo)) : null;
    const image = local || bundled;
    const body = image || Buffer.from(abbreviationArtwork(brand));
    response.writeHead(200, {
      'Content-Type': image ? 'image/png' : 'image/svg+xml',
      'Content-Length': body.length,
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      'X-Theatre-Logo': local ? 'licensed-local' : bundled ? 'existing' : 'abbreviation',
    });
    response.end(request.method === 'HEAD' ? undefined : body);
    return true;
  };
}
