import { describe, expect, it, vi } from 'vitest';
import { requestPath, type ILoadOptionsFunctions } from 'n8n-workflow';
import { MAX_PICKER_PAGES, picaflickRequest, picaflickRequestAll } from '../nodes/Picaflick/shared/transport';

function fakeContext(authentication: string) {
	const httpRequestWithAuthentication = vi.fn().mockResolvedValue({ items: [] });
	const context = {
		getNodeParameter: vi.fn().mockReturnValue(authentication),
		helpers: { httpRequestWithAuthentication },
	} as unknown as ILoadOptionsFunctions;
	return { context, httpRequestWithAuthentication };
}

describe('picaflickRequest', () => {
	it('uses the OAuth2 credential when Authentication is OAuth2', async () => {
		const { context, httpRequestWithAuthentication } = fakeContext('oAuth2');
		await picaflickRequest.call(context, 'GET', requestPath`/streaming-services`);
		expect(httpRequestWithAuthentication.mock.calls[0][0]).toBe('picaflickOAuth2Api');
	});

	it('uses the token credential when Authentication is Access Token', async () => {
		const { context, httpRequestWithAuthentication } = fakeContext('accessToken');
		await picaflickRequest.call(context, 'GET', requestPath`/streaming-services`);
		expect(httpRequestWithAuthentication.mock.calls[0][0]).toBe('picaflickApi');
	});

	it('sends the path under the v1 base, with query values and JSON', async () => {
		const { context, httpRequestWithAuthentication } = fakeContext('accessToken');
		const userId = 'me';
		await picaflickRequest.call(context, 'GET', requestPath`/users/${userId}/friends`, {
			limit: 100,
		});
		const options = httpRequestWithAuthentication.mock.calls[0][1];
		expect(options.baseURL).toBe('https://picaflick.app/api/v1');
		expect(String(options.url)).toBe('/users/me/friends');
		expect(options.qs).toEqual({ limit: 100 });
		expect(options.json).toBe(true);
		expect(options.body).toBeUndefined();
	});

	it('encodes a value put into the path', async () => {
		const { context, httpRequestWithAuthentication } = fakeContext('accessToken');
		const listId = 'a/b';
		await picaflickRequest.call(context, 'GET', requestPath`/lists/${listId}`);
		expect(String(httpRequestWithAuthentication.mock.calls[0][1].url)).toBe('/lists/a%2Fb');
	});
});

describe('picaflickRequestAll', () => {
	function paging(answer: (index: number) => object) {
		const httpRequestWithAuthentication = vi.fn(async () => answer(httpRequestWithAuthentication.mock.calls.length - 1));
		const context = {
			getNodeParameter: vi.fn().mockReturnValue('accessToken'),
			getNode: () => ({ id: 'node-1', name: 'Picaflick', type: 'picaflick', typeVersion: 1, position: [0, 0], parameters: {} }),
			helpers: { httpRequestWithAuthentication },
		} as unknown as ILoadOptionsFunctions;
		return { context, httpRequestWithAuthentication };
	}

	it('follows the cursor to the last page', async () => {
		const { context, httpRequestWithAuthentication } = paging((index) =>
			index === 0 ? { items: [{ id: 1 }], next_cursor: 'c2' } : { items: [{ id: 2 }], next_cursor: null },
		);
		expect(await picaflickRequestAll.call(context, requestPath`/users/me/friends`)).toEqual([{ id: 1 }, { id: 2 }]);
		expect(httpRequestWithAuthentication.mock.calls[1][1].qs).toEqual({ limit: 100, cursor: 'c2' });
	});

	it('refuses a cursor it has already followed', async () => {
		const { context } = paging((index) => ({ items: [{ id: index }], next_cursor: index === 0 ? 'c2' : 'c2' }));
		await expect(picaflickRequestAll.call(context, requestPath`/lists`)).rejects.toThrow('already sent');
	});

	it(`stops with an error after ${MAX_PICKER_PAGES} pages`, async () => {
		const { context, httpRequestWithAuthentication } = paging((index) => ({ items: [], next_cursor: `c${index + 2}` }));
		await expect(picaflickRequestAll.call(context, requestPath`/lists`)).rejects.toThrow(
			`The list stopped after ${MAX_PICKER_PAGES} pages`,
		);
		expect(httpRequestWithAuthentication).toHaveBeenCalledTimes(MAX_PICKER_PAGES);
	});
});
