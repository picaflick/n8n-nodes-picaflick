import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';
import { API_BASE } from '../nodes/Picaflick/shared/origin';

export class PicaflickApi implements ICredentialType {
	name = 'picaflickApi';

	displayName = 'Picaflick API';

	icon: Icon = { light: 'file:../icons/picaflick.svg', dark: 'file:../icons/picaflick.dark.svg' };

	// A literal, as the lint rule requires. test/credentials.test.ts holds it equal to README_ACCESS_TOKEN.
	documentationUrl = 'https://github.com/picaflick/n8n-nodes-picaflick#connecting-with-an-access-token';

	properties: INodeProperties[] = [
		{
			displayName:
				'Make a personal access token at picaflick.app/account/api. Tokens need Picaflick Plus. Give the token profile:read, which n8n uses to check the connection.',
			name: 'notice',
			type: 'notice',
			default: '',
		},
		{
			displayName: 'Access Token',
			name: 'accessToken',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.accessToken}}',
			},
		},
	};

	// GET /users/me needs profile:read, so the notice asks for it.
	test: ICredentialTestRequest = {
		request: {
			baseURL: API_BASE,
			url: '/users/me',
			method: 'GET',
		},
		// n8n's credential tester applies these when the test request fails,
		// in place of the bare status text ("Forbidden").
		rules: [
			{
				type: 'responseCode',
				properties: {
					value: 403,
					message:
						'The token works, but Test needs the profile:read scope, which it lacks. Operations within the scopes it holds still run. Add profile:read to test it.',
				},
			},
			{
				// The backend's plus_required answer, word for word.
				type: 'responseCode',
				properties: {
					value: 402,
					message:
						"This token's account needs Picaflick Plus to use the API. Tokens work again once Plus is active.",
				},
			},
		],
	};
}
