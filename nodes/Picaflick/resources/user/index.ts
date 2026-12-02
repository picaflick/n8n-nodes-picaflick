import type { ResourceModule } from '../types';
import {
	includeField,
	operationOption,
	parameterIs,
	pathParam,
	pathValue,
	returnAllAndLimit,
	userIdField,
} from '../../shared/fields';
import { userOperations } from './operations';

const resource = 'user';

/** True when User ID is you, which Get reads from `/users/me`. */
const IS_ME = parameterIs('userId', 'me');

/** Get's Include: only `GET /users/{user_id}` takes `include`, so `/users/me` gets none. */
const userInclude = includeField(
	'GET /users/{user_id}',
	{ resource, operations: ['get'] },
	{ unless: { parameter: 'userId', value: 'me', note: 'You (me) take none' } },
);

export const userResource: ResourceModule = {
	value: resource,
	name: 'User',
	operations: userOperations,
	properties: [
		operationOption(
			resource,
			userOperations,
			{
				get: {
					request: {
						method: 'GET',
						url: `={{ ${IS_ME} ? "/users/me" : "/users/" + ${pathValue('userId')} }}`,
					},
				},
				getFriends: {
					request: { method: 'GET', url: `=/users/${pathParam('userId')}/friends` },
				},
			},
			'get',
		),
		userIdField({
			resource,
			operations: ['get'],
			description:
				'The user to read, as a Picaflick user ID like us_0f3k1hdc, or me for you. Me answers your ID, username, and time zone; another user answers their card.',
		}),
		userInclude,
		userIdField({
			resource,
			operations: ['getFriends'],
			description:
				"The user whose friends to read, as a Picaflick user ID like us_0f3k1hdc, or me for you. Another user's friends follow their privacy settings.",
		}),
		...returnAllAndLimit({ resource, operations: ['getFriends'], max: 100 }),
	],
};
