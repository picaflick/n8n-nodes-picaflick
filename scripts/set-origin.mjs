// Rewrites PICAFLICK_ORIGIN in nodes/Picaflick/shared/origin.ts, for a build
// against another Picaflick server, such as a local or test one.
//
//   node scripts/set-origin.mjs https://picaflick.test
//   PICAFLICK_DEV_ORIGIN=https://picaflick.test npm run dev:origin
//   npm run origin:reset
//
// test/origin.test.ts fails while the origin is anything but
// https://picaflick.app, so reset it before committing.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ORIGIN_LINE = /export const PICAFLICK_ORIGIN = '[^']*';/;

export function rewriteOrigin(source, origin) {
	let url;
	try {
		url = new URL(origin);
	} catch {
		throw new Error(`Not an address: ${origin}`);
	}
	if (url.protocol !== 'https:' && url.protocol !== 'http:') {
		throw new Error(`The origin must be http or https: ${origin}`);
	}
	if (url.pathname !== '/' || url.search || url.hash) {
		throw new Error(`The origin takes no path: ${origin}`);
	}
	if (!ORIGIN_LINE.test(source)) {
		throw new Error('PICAFLICK_ORIGIN was not found in origin.ts');
	}
	return source.replace(ORIGIN_LINE, `export const PICAFLICK_ORIGIN = '${url.origin}';`);
}

export const originFile = fileURLToPath(
	new URL('../nodes/Picaflick/shared/origin.ts', import.meta.url),
);

export function readOriginSource() {
	return readFileSync(originFile, 'utf8');
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
	const origin = process.argv[2];
	if (!origin) {
		console.error('Usage: node scripts/set-origin.mjs <origin>');
		process.exit(1);
	}
	writeFileSync(originFile, rewriteOrigin(readOriginSource(), origin));
	console.log(`PICAFLICK_ORIGIN is now ${new URL(origin).origin}`);
}
