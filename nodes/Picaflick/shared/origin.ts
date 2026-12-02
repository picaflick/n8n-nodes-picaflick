/**
 * The one place the Picaflick address is written. Everything else, the API
 * base, the OAuth URLs, and the docs links, is built from it.
 *
 * `npm run dev:origin` rewrites it for a build against another Picaflick
 * server, such as a local or test one (PICAFLICK_DEV_ORIGIN), and
 * `npm run origin:reset` puts it back. `test/origin.test.ts` fails on anything
 * but https://picaflick.app, so a test build cannot be released.
 */
export const PICAFLICK_ORIGIN = 'https://picaflick.app';

export const API_BASE = `${PICAFLICK_ORIGIN}/api/v1`;
