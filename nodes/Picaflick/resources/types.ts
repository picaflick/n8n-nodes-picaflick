import type { INodeProperties } from 'n8n-workflow';
import type { OperationRow } from '../shared/operations';

/**
 * One resource of the node: the Resource option's entry, its properties (the
 * Operation option and every field), and its operation rows.
 */
export interface ResourceModule {
	/** The Resource option's value, in camelCase: `streamingService`. */
	value: string;
	/** The Resource option's name: `Streaming Service`. */
	name: string;
	/** The Operation option and every field, each shown only for this resource. */
	properties: INodeProperties[];
	/** One row per operation: its routes, scopes, paging, and idempotency key. */
	operations: OperationRow[];
}
