import type { IHttpRequestMethods } from 'n8n-workflow';
import { resources } from '../resources';

/** The scopes a Picaflick access token or OAuth connection can hold. */
export type Scope =
	| 'catalog:read'
	| 'watches:read'
	| 'watches:write'
	| 'watchlist:read'
	| 'watchlist:write'
	| 'lists:read'
	| 'lists:write'
	| 'library:read'
	| 'library:write'
	| 'friends:read'
	| 'profile:read'
	| 'profile:write';

/** One API route an operation calls, written as the spec writes it. */
export interface Route {
	method: IHttpRequestMethods;
	/** The path under /api/v1, with the spec's placeholders: `/people/{person_id}/credits`. */
	path: string;
	/** The scope the spec's `security` names for this route. */
	scope: Scope;
}

/**
 * One operation of one resource. The node's Operation option, the README's
 * operations table, the credential scope test, and the spec contract test all
 * read these rows.
 */
export interface OperationRow {
	/** The Operation option's value: `getCredits`. `getAll` for Get Many. */
	value: string;
	/** The Operation option's name: `Get Credits`, `Get Many`. Never repeats the resource's name. */
	name: string;
	/** The action text n8n shows in the actions list: `Get a person's credits`. */
	action: string;
	/** The line under the option in the dropdown. */
	description: string;
	/**
	 * The route this operation calls. An operation names two when one of its
	 * options picks between them, as User Get does (`/users/me` or
	 * `/users/{user_id}`).
	 */
	routes: Route[];
	/**
	 * Routes the operation reads before its write, such as Settings Update
	 * Streaming Services' GET of the current list. The harness lets a run send
	 * them, and the contract and scope tests check them like routes.
	 */
	reads?: Route[];
	/** True when the operation has Return All and Limit and pages with `cursorPagination`. */
	pages?: boolean;
	/** True when the operation sends an `Idempotency-Key` through `idempotencyOption`. */
	keyed?: boolean;
}

/** A resource's value and display name with one of its rows. */
export interface ResourceOperationRow extends OperationRow {
	resource: string;
	resourceName: string;
}

/** Every operation of every resource, in Resource option order. */
export const operations: ResourceOperationRow[] = resources.flatMap((resource) =>
	resource.operations.map((row) => ({
		...row,
		resource: resource.value,
		resourceName: resource.name,
	})),
);
