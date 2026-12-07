import type { Icon, ICredentialType, INodeProperties } from 'n8n-workflow';
import { API_BASE, PICAFLICK_ORIGIN } from '../nodes/Picaflick/shared/origin';

/**
 * Shaped like n8n's own TodoistOAuth2Api. n8n finds Picaflick's authorization
 * server through the protected resource metadata for `serverUrl`, registers
 * itself as a client, and connects with PKCE. n8n treats the hidden `authUrl`,
 * `accessTokenUrl`, `grantType`, and `authentication` as owned by this type, so
 * these values win over anything the registration stores.
 */
export class PicaflickOAuth2Api implements ICredentialType {
	name = 'picaflickOAuth2Api';

	extends = ['oAuth2Api'];

	displayName = 'Picaflick OAuth2 API';

	icon: Icon = { light: 'file:../icons/picaflick.svg', dark: 'file:../icons/picaflick.dark.svg' };

	// A literal, as the lint rule requires. test/credentials.test.ts holds it equal to README_OAUTH2.
	documentationUrl = 'https://github.com/picaflick/n8n-nodes-picaflick#connecting-with-oauth2';

	dynamicClientRegistration = true;

	properties: INodeProperties[] = [
		{
			displayName:
				"One-click connect needs n8n 2.49 or later, with n8n's own address (N8N_EDITOR_BASE_URL) on https or localhost. Otherwise, use the Picaflick API credential with an access token.",
			name: 'notice',
			type: 'notice',
			default: '',
		},
		{
			displayName: 'Server URL',
			name: 'serverUrl',
			type: 'hidden',
			default: API_BASE,
		},
		{
			displayName: 'Grant Type',
			name: 'grantType',
			type: 'hidden',
			default: 'pkce',
		},
		{
			displayName: 'Authorization URL',
			name: 'authUrl',
			type: 'hidden',
			default: `${PICAFLICK_ORIGIN}/oauth/authorize`,
			required: true,
		},
		{
			displayName: 'Access Token URL',
			name: 'accessTokenUrl',
			type: 'hidden',
			default: `${PICAFLICK_ORIGIN}/api/oauth/token`,
			required: true,
		},
		{
			displayName: 'Scope',
			name: 'scope',
			type: 'hidden',
			// Every scope the API offers, reads included. The consent screen for an API
			// app shows only what the app asked for, so a scope left out here could not be
			// granted, and a read left out could not be picked without its write.
			default:
				'catalog:read watches:read watches:write watchlist:read watchlist:write lists:read lists:write library:read library:write profile:read profile:write friends:read',
		},
		{
			displayName: 'Auth URI Query Parameters',
			name: 'authQueryParameters',
			type: 'hidden',
			default: '',
		},
		{
			displayName: 'Authentication',
			name: 'authentication',
			type: 'hidden',
			default: 'body',
		},
	];
}
