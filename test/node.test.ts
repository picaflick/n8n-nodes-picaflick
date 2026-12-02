import { describe, expect, it } from 'vitest';
import { Picaflick } from '../nodes/Picaflick/Picaflick.node';
import { PicaflickApi } from '../credentials/PicaflickApi.credentials';
import { PicaflickOAuth2Api } from '../credentials/PicaflickOAuth2Api.credentials';
import { API_BASE } from '../nodes/Picaflick/shared/origin';

const { description } = new Picaflick();

describe('the Picaflick node', () => {
	it('defaults Authentication to OAuth2, listed first', () => {
		const authentication = description.properties.find((p) => p.name === 'authentication');
		expect(authentication?.default).toBe('oAuth2');
		expect(authentication?.options?.map((o) => ('value' in o ? o.value : undefined))).toEqual([
			'oAuth2',
			'accessToken',
		]);
	});

	it('shows each credential only for its own Authentication value', () => {
		expect(description.credentials).toEqual([
			{
				name: new PicaflickOAuth2Api().name,
				required: true,
				displayOptions: { show: { authentication: ['oAuth2'] } },
			},
			{
				name: new PicaflickApi().name,
				required: true,
				displayOptions: { show: { authentication: ['accessToken'] } },
			},
		]);
	});

	it('sends every request to the v1 API as JSON', () => {
		expect(description.requestDefaults).toEqual({
			baseURL: API_BASE,
			headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
		});
	});

	it('is usable as an AI tool', () => {
		expect(description.usableAsTool).toBe(true);
		expect(description.version).toBe(1);
		expect(description.group).toEqual(['input']);
	});

	it('uses the same two icon files as both credentials', () => {
		const fromNode = description.icon as { light: string; dark: string };
		const fromCredential = new PicaflickApi().icon as { light: string; dark: string };
		// The node sits two folders deeper than the credentials.
		expect(fromNode.light).toBe(fromCredential.light.replace('file:../', 'file:../../'));
		expect(fromNode.dark).toBe(fromCredential.dark.replace('file:../', 'file:../../'));
	});
});
