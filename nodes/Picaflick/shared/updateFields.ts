/**
 * Update Fields and Clear Fields, for every Update. The API keeps a field the
 * body leaves out and clears a nullable one sent as null, so a field left
 * empty sends nothing and Clear Fields names the ones to clear. A field both
 * set and cleared, a name Clear Fields does not know, and an Update that
 * changes nothing are refused before anything is sent.
 */
import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
	PreSendAction,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

/** The message for an Update that changes nothing, on an Update with no Clear Fields. */
export const EMPTY_UPDATE = 'Pick at least one field to change in Update Fields';

/** The message for an Update that changes nothing, on an Update with Clear Fields. */
export const EMPTY_UPDATE_WITH_CLEAR = 'Pick at least one field to change or clear in Update Fields';

/** A field Clear Fields can clear: the API's field, its Update Fields parameter, and its display name. */
export interface Clearable {
	field: string;
	parameter: string;
	name: string;
}

/** The fields named, from a multi-select or comma-separated text from an expression. */
function namedFields(value: unknown): string[] {
	const list = Array.isArray(value) ? value : String(value ?? '').split(',');
	return list.map((entry) => String(entry).trim()).filter((entry) => entry);
}

/** Whether Update Fields sets this parameter: it is there and not empty. */
function sets(updateFields: IDataObject, parameter: string): boolean {
	const value = updateFields[parameter];
	return value !== undefined && value !== null && String(value).trim() !== '';
}

/**
 * The null each cleared field is sent as. Throws a plain Error for a name it
 * does not know, or for a field Update Fields also sets.
 */
export function clearedFields(
	clearable: Clearable[],
	clear: unknown,
	updateFields: IDataObject,
): IDataObject {
	const body: IDataObject = {};
	for (const name of namedFields(clear)) {
		const known = clearable.find((entry) => entry.field === name);
		if (!known) throw new Error(`Clear Fields cannot clear ${name}`);
		if (sets(updateFields, known.parameter)) {
			throw new Error(`${known.name} is both set and cleared; pick one`);
		}
		body[known.field] = null;
	}
	return body;
}

/**
 * The Clear Fields multi-select, which goes inside Update Fields, and the
 * operation's preSend that refuses an Update changing nothing. `parameters`
 * lists every Update Fields parameter that sets a value.
 */
export function clearFieldsSupport(options: {
	clearable: Clearable[];
	parameters: string[];
	description: string;
}): { clearFieldsField: INodeProperties; refuseEmptyUpdate: PreSendAction } {
	async function sendCleared(
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const updateFields = this.getNodeParameter('updateFields', {}) as IDataObject;
		let cleared: IDataObject;
		try {
			cleared = clearedFields(options.clearable, updateFields.clearFields, updateFields);
		} catch (error) {
			throw new NodeOperationError(this.getNode(), (error as Error).message, {
				itemIndex: this.getItemIndex(),
			});
		}
		requestOptions.body = { ...((requestOptions.body as IDataObject | undefined) ?? {}), ...cleared };
		return requestOptions;
	}

	async function refuseEmptyUpdate(
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const updateFields = this.getNodeParameter('updateFields', {}) as IDataObject;
		const changes =
			options.parameters.some((parameter) => sets(updateFields, parameter)) ||
			namedFields(updateFields.clearFields).length > 0;
		if (!changes) {
			throw new NodeOperationError(this.getNode(), EMPTY_UPDATE_WITH_CLEAR, {
				itemIndex: this.getItemIndex(),
			});
		}
		return requestOptions;
	}

	return {
		clearFieldsField: {
			displayName: 'Clear Fields',
			name: 'clearFields',
			type: 'multiOptions',
			options: options.clearable
				.map(({ name, field }) => ({ name, value: field }))
				.sort((a, b) => a.name.localeCompare(b.name)),
			default: [],
			description: options.description,
			routing: { send: { preSend: [sendCleared] } },
		},
		refuseEmptyUpdate,
	};
}
