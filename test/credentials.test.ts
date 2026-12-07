import { describe, expect, it } from 'vitest';
import type { INodeProperties } from 'n8n-workflow';
import { PicaflickApi } from '../credentials/PicaflickApi.credentials';
import { PicaflickOAuth2Api } from '../credentials/PicaflickOAuth2Api.credentials';
import { README_ACCESS_TOKEN, README_OAUTH2 } from '../nodes/Picaflick/shared/docs';
import { operations } from '../nodes/Picaflick/shared/operations';
import { API_BASE, PICAFLICK_ORIGIN } from '../nodes/Picaflick/shared/origin';
import { specOAuthScopes, specOperation, specScope } from './support/spec';
import lightIcon from '../icons/picaflick.svg?raw';
import darkIcon from '../icons/picaflick.dark.svg?raw';

const ICON = {
	light: 'file:../icons/picaflick.svg',
	dark: 'file:../icons/picaflick.dark.svg',
};

const property = (properties: INodeProperties[], name: string) => {
	const found = properties.find((p) => p.name === name);
	expect(found, `property ${name}`).toBeDefined();
	return found as INodeProperties;
};

describe('Picaflick API (access token) credential', () => {
	const credential = new PicaflickApi();

	it('is named picaflickApi', () => {
		expect(credential.name).toBe('picaflickApi');
		expect(credential.displayName).toBe('Picaflick API');
		expect(credential.documentationUrl).toBe(README_ACCESS_TOKEN);
	});

	it('has one required, hidden Access Token field', () => {
		const token = property(credential.properties, 'accessToken');
		expect(token.type).toBe('string');
		expect(token.required).toBe(true);
		expect(token.typeOptions?.password).toBe(true);
	});

	it('says where tokens are made and that they need Plus', () => {
		const notice = credential.properties.find((p) => p.type === 'notice');
		expect(notice?.displayName).toContain('picaflick.app/account/api');
		expect(notice?.displayName).toContain('Picaflick Plus');
	});

	it('asks for profile:read, the scope its connection test needs', () => {
		const notice = credential.properties.find((p) => p.type === 'notice');
		const request = credential.test?.request;
		expect(`${request?.method} ${request?.url}`).toBe('GET /users/me');
		expect(specScope(specOperation('GET', '/users/me') ?? { operationId: '' })).toBe('profile:read');
		expect(notice?.displayName).toContain('profile:read');
	});

	it('sends the token as a bearer header', () => {
		expect(credential.authenticate).toEqual({
			type: 'generic',
			properties: { headers: { Authorization: '=Bearer {{$credentials.accessToken}}' } },
		});
	});

	it('tests the token against GET /users/me', () => {
		expect(credential.test.request).toEqual({ baseURL: API_BASE, url: '/users/me', method: 'GET' });
	});

	// n8n's credential tester applies a responseCode rule when the test request
	// throws, in place of the bare status text ("Forbidden").
	it('explains a 403 on Test (profile:read) and a 402 (no Picaflick Plus)', () => {
		expect(credential.test.rules).toEqual([
			{
				type: 'responseCode',
				properties: {
					value: 403,
					message:
						'The token works, but Test needs the profile:read scope, which it lacks. Operations within the scopes it holds still run. Add profile:read to test it.',
				},
			},
			{
				// The API's plus_required message, word for word.
				type: 'responseCode',
				properties: {
					value: 402,
					message:
						"This token's account needs Picaflick Plus to use the API. Tokens work again once Plus is active.",
				},
			},
		]);
	});
});

describe('Picaflick OAuth2 API credential', () => {
	const credential = new PicaflickOAuth2Api();

	it('extends oAuth2Api with automatic client registration', () => {
		expect(credential.name).toBe('picaflickOAuth2Api');
		expect(credential.displayName).toBe('Picaflick OAuth2 API');
		expect(credential.extends).toEqual(['oAuth2Api']);
		expect(credential.dynamicClientRegistration).toBe(true);
		expect(credential.documentationUrl).toBe(README_OAUTH2);
	});

	it('points every URL at the Picaflick origin', () => {
		expect(property(credential.properties, 'serverUrl').default).toBe(API_BASE);
		expect(property(credential.properties, 'authUrl').default).toBe(
			`${PICAFLICK_ORIGIN}/oauth/authorize`,
		);
		expect(property(credential.properties, 'accessTokenUrl').default).toBe(
			`${PICAFLICK_ORIGIN}/api/oauth/token`,
		);
		for (const p of credential.properties) {
			if (typeof p.default === 'string' && /^https?:/.test(p.default)) {
				expect(p.default.startsWith(PICAFLICK_ORIGIN), p.name).toBe(true);
			}
		}
	});

	it('uses PKCE, sends the client in the body, and hides every OAuth field', () => {
		expect(property(credential.properties, 'grantType').default).toBe('pkce');
		expect(property(credential.properties, 'authentication').default).toBe('body');
		expect(property(credential.properties, 'authQueryParameters').default).toBe('');
		for (const name of [
			'serverUrl',
			'grantType',
			'authUrl',
			'accessTokenUrl',
			'scope',
			'authQueryParameters',
			'authentication',
		]) {
			expect(property(credential.properties, name).type, name).toBe('hidden');
		}
	});

	// Picaflick's consent screen for an API app offers only the scopes the app
	// asked for, each as a switch the person can turn off. Asking for all of
	// them, reads included, lets a person pick read-only access or library
	// access, which the screen could not offer otherwise.
	it('asks for every scope the API offers, reads included, so the consent screen can offer each', () => {
		const asked = String(property(credential.properties, 'scope').default).split(' ');
		expect(asked).toEqual([...new Set(asked)]);
		expect([...asked].sort()).toEqual([...specOAuthScopes()].sort());
	});

	it('tells people on older or plain-http n8n to use a token', () => {
		const notice = credential.properties.find((p) => p.type === 'notice');
		expect(notice?.displayName).toContain('2.49');
		expect(notice?.displayName).toContain('https');
		expect(notice?.displayName).toContain('localhost');
		expect(notice?.displayName).toContain('N8N_EDITOR_BASE_URL');
		expect(notice?.displayName).not.toContain('served over');
		expect(notice?.displayName).toContain('access token');
	});
});

describe('credential icons', () => {
	it('both credentials use the two Picaflick icon files', () => {
		expect(new PicaflickApi().icon).toEqual(ICON);
		expect(new PicaflickOAuth2Api().icon).toEqual(ICON);
	});

	it('both icon files exist and are SVGs', () => {
		expect(lightIcon).toMatch(/^<svg /);
		expect(darkIcon).toMatch(/^<svg /);
	});

	it('the dark icon is the light one without its crimson tile, so the cream glyph shows on a dark canvas', () => {
		const tile = '<rect width="100" height="100" rx="22" fill="#b8244f"/>';
		expect(lightIcon).toContain(tile);
		expect(darkIcon.trim()).toBe(lightIcon.trim().replace(tile, ''));
		expect(darkIcon).not.toContain('#b8244f');
		expect(darkIcon).toContain('stroke="#fff4ec"');
	});
});

describe('the OAuth2 scope list', () => {
	// A write scope covers its read scope (watches:write grants watches:read).
	const asked = String(
		new PicaflickOAuth2Api().properties.find((p) => p.name === 'scope')?.default,
	).split(' ');
	const covers = (scope: string) =>
		asked.includes(scope) || asked.includes(scope.replace(/:read$/, ':write'));

	it.each(
		operations.flatMap((row) =>
			[...row.routes, ...(row.reads ?? [])].map((route) => [`${row.resource} ${row.value}`, route.scope]),
		),
	)(
		'covers what %s needs (%s)',
		(_operation, scope) => {
			expect(covers(scope)).toBe(true);
		},
	);

	it('counts a write scope as covering its read scope', () => {
		expect(covers('watches:read')).toBe(true);
		expect(covers('profile:read')).toBe(true);
		expect(covers('catalog:read')).toBe(true);
		expect(covers('friends:write')).toBe(false);
	});
});

/**
 * n8n (packages/cli/src/load-nodes-and-credentials.ts, `supportsProxyAuth`)
 * adds "Custom API Call" to the Resource option and to every Operation option
 * of a node whose credential has `authenticate` or extends `oAuth2Api`, and the
 * HTTP Request node lists the same credentials under Predefined Credential
 * Type (`extends:oAuth2Api`, `has:authenticate`). Neither needs
 * `httpRequestNode`, which would only add an HTTP Request variant to the nodes
 * panel, and which n8n hides for a credential a node in its own package uses
 * (`PackageDirectoryLoader.inferSupportedNodes`).
 */
describe('the credentials in the HTTP Request node and Custom API Call', () => {
	it('qualify for proxy auth: the token one authenticates, the OAuth2 one extends oAuth2Api', () => {
		expect(new PicaflickApi().authenticate).toBeDefined();
		expect(new PicaflickOAuth2Api().extends).toContain('oAuth2Api');
	});

	it('declare no httpRequestNode, which n8n would hide for this package anyway', () => {
		expect(new PicaflickApi().httpRequestNode).toBeUndefined();
		expect(new PicaflickOAuth2Api().httpRequestNode).toBeUndefined();
	});
});
