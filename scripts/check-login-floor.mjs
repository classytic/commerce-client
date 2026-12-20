/** The installed copy can contain a synced OAuth build even when the published range permits older clients. */
import { readFileSync } from 'node:fs';
import manifest from '../package.json' with { type: 'json' };

const name = '@classytic/arc-next';
const catalogs = JSON.parse(readFileSync(0, 'utf8'));
const spec = manifest.dependencies[name];
const range = spec === 'catalog:peer' ? catalogs.peer?.[name] : spec;
const version = /^>=(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(range);
if (!version || (Number(version[1]) === 0 && Number(version[2]) < 28)) {
  throw new Error(`Shopper login needs ${name}/auth-oauth (>=0.28.0). Found ${range}. Refresh the fleet catalog and lockfile before releasing.`);
}
