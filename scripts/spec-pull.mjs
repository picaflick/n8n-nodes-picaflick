// Refreshes spec/v1-public.json from the live API: <origin>/api/v1/openapi.json,
// where <origin> is PICAFLICK_ORIGIN in nodes/Picaflick/shared/origin.ts.
// Keys are sorted and indented by two spaces, as the backend writes the file,
// so a pull with no change leaves no diff. Run `npm run gen` afterwards.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readOriginSource } from './set-origin.mjs';
import { formatSpec } from './spec-format.mjs';

const origin = /export const PICAFLICK_ORIGIN = '([^']*)';/.exec(readOriginSource())?.[1];
if (!origin) {
	console.error('PICAFLICK_ORIGIN was not found in origin.ts');
	process.exit(1);
}
const url = `${origin}/api/v1/openapi.json`;
const response = await fetch(url);
if (!response.ok) {
	console.error(`${url} answered ${response.status}`);
	process.exit(1);
}
const file = fileURLToPath(new URL('../spec/v1-public.json', import.meta.url));
writeFileSync(file, formatSpec(await response.json()));
console.log(`spec/v1-public.json refreshed from ${url}`);
