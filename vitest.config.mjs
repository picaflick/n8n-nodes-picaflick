import { createRequire } from 'node:module';
import { defineConfig } from 'vitest/config';

const require = createRequire(import.meta.url);

export default defineConfig({
	resolve: {
		alias: {
			// n8n loads n8n-workflow as CommonJS, and n8n-core (which the routing
			// harness runs) requires it that way. Without this alias the tests and
			// the node would get the ESM build instead: a second copy of every class,
			// so `instanceof NodeApiError` inside n8n-core would fail for errors the
			// node or the harness create.
			'n8n-workflow': require.resolve('n8n-workflow'),
		},
	},
	test: {
		include: ['test/**/*.test.ts'],
	},
});
