/**
 * Idempotency keys for the writes that take one (Create and Create Many
 * watches, Mark Show and Mark Season Watched, Show Progress Start Over,
 * Update Run, Add Run, and Delete Run, Watchlist Restore, List Create, and
 * List Item Add: the rows marked `keyed`).
 *
 * By default the key is the SHA-256 of the execution id, the node id, the run
 * index, the item index, and the resource and operation, shaped as a UUID. A
 * Retry On Fail retry is the same execution, node, run, and item, so it sends
 * the same key and the server answers with the first result instead of writing
 * twice. A new execution, another item, or the next loop iteration (a new run
 * index) sends a new key, so a deliberate second write still writes.
 *
 * When n8n gives no execution id, a random UUID takes its place, so two
 * writes never share a key by accident (a retry then sends a new key too).
 *
 * The Idempotency Key option (under Options, see `idempotencyOption` in
 * fields.ts) overrides it. The text, such as a spreadsheet row id, is hashed
 * with the node id and the resource and operation into a UUID: the same text
 * on the same node sends the same key in every execution, while one
 * expression copied onto two nodes, or used for two operations, sends two
 * keys, so one write never takes the other's stored answer.
 */
import { createHash, randomUUID } from 'crypto';
import type { IExecuteSingleFunctions, IHttpRequestOptions } from 'n8n-workflow';

/** Where the Idempotency Key option lives: the `idempotencyKey` field of the `options` collection. */
export const IDEMPOTENCY_KEY_PARAMETER = 'options.idempotencyKey';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
	return UUID.test(value);
}

/** The first 128 bits of a SHA-256, shaped as a UUID with version 8 and the RFC 4122 variant. */
export function hashToUuid(...parts: Array<string | number>): string {
	const hex = createHash('sha256').update(parts.map(String).join('\u0000')).digest('hex');
	const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
	return [
		hex.slice(0, 8),
		hex.slice(8, 12),
		`8${hex.slice(13, 16)}`,
		`${variant}${hex.slice(17, 20)}`,
		hex.slice(20, 32),
	].join('-');
}

/**
 * A supplied key as the API takes it: the trimmed text hashed with the node id
 * and the `resource.operation` into a UUID (a UUID is hashed too, so it stays
 * scoped to its node).
 */
export function suppliedKey(value: string, nodeId: string, operation: string): string {
	return hashToUuid('picaflick-supplied-key', nodeId, operation, value.trim());
}

export interface KeyInputs {
	executionId: string;
	nodeId: string;
	runIndex: number;
	itemIndex: number;
	operation: string;
}

/** The default key for one write. */
export function defaultKey(inputs: KeyInputs): string {
	return hashToUuid(
		'picaflick-idempotency-key',
		inputs.executionId,
		inputs.nodeId,
		inputs.runIndex,
		inputs.itemIndex,
		inputs.operation,
	);
}

/** The preSend that sets `Idempotency-Key`. `operationOption` adds it to every keyed row. */
export async function setIdempotencyKey(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const itemIndex = this.getItemIndex();
	const nodeId = this.getNode().id;
	const operation = `${String(this.getNodeParameter('resource', ''))}.${String(
		this.getNodeParameter('operation', ''),
	)}`;
	const supplied = String(this.getNodeParameter(IDEMPOTENCY_KEY_PARAMETER, '') ?? '');
	const key = supplied.trim()
		? suppliedKey(supplied, nodeId, operation)
		: defaultKey({
				executionId: String(this.getExecutionId() || '') || randomUUID(),
				nodeId,
				runIndex: Number(this.getWorkflowDataProxy(itemIndex).$runIndex ?? 0),
				itemIndex,
				operation,
			});
	requestOptions.headers = { ...requestOptions.headers, 'Idempotency-Key': key };
	return requestOptions;
}
