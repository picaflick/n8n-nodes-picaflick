/**
 * The routing harness. Every operation test uses it.
 *
 * Given parameter values, it runs the node the way n8n does and returns every
 * request the node would send, after `preSend` hooks, and the items the node
 * would output from canned responses, after `postReceive` and pagination.
 *
 * It runs n8n's own code: `RoutingNode` and `ExecuteContext` from `n8n-core`,
 * and expressions through `n8n-workflow`'s `Workflow`. So display options,
 * defaults, expressions such as `toPathSegment`, `routing.send`, `preSend`,
 * `postReceive`, and pagination functions behave exactly as in n8n. Only the
 * network is replaced: n8n-core's request helpers hand each request to
 * `additionalData.evalLlmMockHandler` before any credential is applied, and
 * the harness answers there. The credential's own header is therefore not on
 * the recorded request; `test/credentials.test.ts` covers it.
 *
 * An answer with a status of 400 or more is thrown as the `NodeApiError` n8n
 * throws in production, with the HTTP error (and its response headers) as its
 * `cause`: the mock handler path throws the bare HTTP error, while
 * production's `httpRequestWithAuthentication` wraps it.
 *
 * After every run, each recorded request is checked against the row of the
 * operation that sent it (`requestProblems` in test/support/requests.ts): its
 * route, query keys, body keys, and Idempotency-Key header. A request the row
 * does not describe fails the test, whatever the test itself asserts.
 */
import { ExecuteContext, ExecutionLifecycleHooks, RoutingNode, WorkflowExecute } from 'n8n-core';
import {
	NodeApiError,
	NodeHelpers,
	Workflow,
	createEmptyRunExecutionData,
	type ICredentialsDecrypted,
	type IDataObject,
	type IExecuteData,
	type IHttpRequestOptions,
	type INode,
	type INodeExecutionData,
	type INodeParameters,
	type INodeType,
	type INodeTypes,
	type IWorkflowExecuteAdditionalData,
	type JsonObject,
} from 'n8n-workflow';
import { Picaflick } from '../nodes/Picaflick/Picaflick.node';
import { operations, type ResourceOperationRow } from '../nodes/Picaflick/shared/operations';
import { credentialTypeFor } from '../nodes/Picaflick/shared/transport';
import { requestProblems } from './support/requests';

/** A request the node sent, as n8n would hand it to the HTTP client. */
export interface RecordedRequest {
	method: string;
	/** The path under the base URL, as routed: `/people/mo_1/credits`. */
	path: string;
	/** `baseURL` and `path` joined. */
	url: string;
	qs: IDataObject;
	/** The JSON body, or undefined when the node sends none. */
	body: unknown;
	headers: IDataObject;
	/** Everything else n8n set on the request, for the rare test that needs it. */
	options: IHttpRequestOptions;
}

/** A canned answer. Defaults: status 200, no headers, body `{}` (an empty string for a 204). */
export interface FakeResponse {
	statusCode?: number;
	headers?: Record<string, string>;
	body?: unknown;
}

export type Responder = (request: RecordedRequest, index: number) => FakeResponse;

export interface RouteOptions {
	/** The node parameters, as a workflow JSON would hold them. Defaults are filled in. */
	parameters: INodeParameters;
	/**
	 * The answers, in order, one per request; or a function that answers each.
	 * With a list, a request past its end fails the test. Default: `{}` to everything.
	 */
	responses?: FakeResponse[] | Responder;
	/** The input items. Default: one empty item. */
	items?: IDataObject[];
	/** The node's run index ($runIndex). Default 0. */
	runIndex?: number;
	/** The execution id. Default `exec-1`. */
	executionId?: string;
	/** The node's id. Default `node-1`. */
	nodeId?: string;
	/** The workflow's time zone. Default `America/New_York`, n8n's own default. */
	timezone?: string;
	/** A node type other than Picaflick, for testing the harness and builders. */
	nodeType?: INodeType;
	/** Node settings, such as `{ onError: 'continueRegularOutput' }` for Continue On Fail. */
	nodeSettings?: Partial<INode>;
	/**
	 * The operation rows every request is checked against. Default: the
	 * Picaflick rows when `nodeType` is left out, and no check for another node
	 * type unless rows are given.
	 */
	rows?: ResourceOperationRow[];
}

export interface RouteResult {
	requests: RecordedRequest[];
	/** The node's output items, after postReceive and pagination. */
	output: IDataObject[];
	/** The full output items, with pairedItem. */
	items: INodeExecutionData[];
}

const picaflick = new Picaflick();

function nodeTypesFor(nodeType: INodeType): INodeTypes {
	return {
		getByName: () => nodeType,
		getByNameAndVersion: () => nodeType,
		getKnownTypes: () => ({}),
	};
}

function record(options: IHttpRequestOptions): RecordedRequest {
	const path = String(options.url ?? '');
	const base = options.baseURL ? String(options.baseURL).replace(/\/+$/, '') : '';
	// As it goes on the wire: JSON leaves out an undefined field, and an empty
	// object counts as no body.
	const json = options.body === undefined ? undefined : JSON.parse(JSON.stringify(options.body));
	const body =
		json === undefined ||
		(typeof json === 'object' && json !== null && !Array.isArray(json) && Object.keys(json).length === 0)
			? undefined
			: json;
	return {
		method: String(options.method ?? 'GET').toUpperCase(),
		path,
		url: /^https?:\/\//.test(path) ? path : `${base}${path}`,
		// Copies, as they go on the wire: a pagination function reuses one options
		// object for every page, the HTTP client leaves out a query value that is
		// undefined or null, and JSON leaves out an undefined body field.
		qs: Object.fromEntries(
			Object.entries((options.qs ?? {}) as IDataObject).filter(
				([, value]) => value !== undefined && value !== null,
			),
		),
		body,
		headers: { ...((options.headers ?? {}) as IDataObject) },
		options,
	};
}

/** Fills in defaults the way the n8n editor does when it saves a node. */
export function resolveParameters(
	nodeType: INodeType,
	parameters: INodeParameters,
): INodeParameters {
	return (
		NodeHelpers.getNodeParameters(
			nodeType.description.properties,
			parameters,
			true,
			false,
			{ typeVersion: 1 },
			nodeType.description,
		) ?? {}
	);
}

interface Prepared {
	nodeType: INodeType;
	parameters: INodeParameters;
	node: INode;
	workflow: Workflow;
	requests: RecordedRequest[];
	additionalData: IWorkflowExecuteAdditionalData;
}

/** The node, its workflow, and n8n's additional data with the network replaced. */
function prepare(options: RouteOptions, settings: Partial<INode> = {}): Prepared {
	const nodeType = options.nodeType ?? picaflick;
	const parameters = resolveParameters(nodeType, options.parameters);
	const node: INode = {
		id: options.nodeId ?? 'node-1',
		name: 'Picaflick',
		type: '@picaflick/n8n-nodes-picaflick.picaflick',
		typeVersion: 1,
		position: [0, 0],
		parameters,
		...settings,
	};
	const workflow = new Workflow({
		id: 'workflow-1',
		nodes: [node],
		connections: {},
		active: false,
		nodeTypes: nodeTypesFor(nodeType),
		settings: { timezone: options.timezone ?? 'America/New_York' },
	});

	const requests: RecordedRequest[] = [];
	const responses = options.responses ?? [];
	const answer: Responder =
		typeof responses === 'function'
			? responses
			: (_request, index) => {
					if (options.responses === undefined) return {};
					const response = responses[index];
					if (!response) {
						throw new Error(
							`The node sent request ${index + 1} (${requests[index]?.method} ${requests[index]?.path}), but only ${responses.length} responses were given`,
						);
					}
					return response;
				};

	const additionalData = {
		executionId: options.executionId ?? 'exec-1',
		restApiUrl: 'http://localhost:5678/rest',
		instanceBaseUrl: 'http://localhost:5678',
		webhookBaseUrl: 'http://localhost:5678/webhook',
		webhookWaitingBaseUrl: 'http://localhost:5678/webhook-waiting',
		webhookTestBaseUrl: 'http://localhost:5678/webhook-test',
		formWaitingBaseUrl: 'http://localhost:5678/form-waiting',
		variables: {},
		async evalLlmMockHandler(requestOptions: IHttpRequestOptions) {
			const recorded = record(requestOptions);
			requests.push(recorded);
			const response = answer(recorded, requests.length - 1);
			const statusCode = response.statusCode ?? 200;
			const headers = response.headers ?? {};
			// A 204 has no body; n8n's HTTP client hands back an empty string.
			const body = response.body ?? (statusCode === 204 ? '' : {});
			if (statusCode >= 400) {
				// What n8n-core throws in production: the HTTP client's error,
				// wrapped in a NodeApiError by httpRequestWithAuthentication.
				const httpError = Object.assign(new Error(`Request failed with status code ${statusCode}`), {
					isAxiosError: true,
					response: { status: statusCode, statusText: '', data: body, headers },
				});
				throw new NodeApiError(node, httpError as unknown as JsonObject);
			}
			return { statusCode, headers, body };
		},
	} as unknown as IWorkflowExecuteAdditionalData;

	return { nodeType, parameters, node, workflow, requests, additionalData };
}

/** Runs the node once over its input items and records every request it sends. */
export async function route(options: RouteOptions): Promise<RouteResult> {
	const { nodeType, parameters, node, workflow, requests, additionalData } = prepare(
		options,
		options.nodeSettings,
	);

	const items: INodeExecutionData[] = (options.items ?? [{}]).map((json) => ({ json }));
	const inputData = { main: [items] };
	const executeData: IExecuteData = { node, data: inputData, source: null };
	const runExecutionData = createEmptyRunExecutionData();

	const context = new ExecuteContext(
		workflow,
		node,
		additionalData,
		'manual',
		runExecutionData,
		options.runIndex ?? 0,
		items,
		inputData,
		executeData,
		[],
	);

	const credentialType = credentialTypeFor(parameters.authentication);
	const credentials: ICredentialsDecrypted = {
		id: 'credential-1',
		name: 'Picaflick',
		type: credentialType,
		data:
			credentialType === 'picaflickApi'
				? { accessToken: 'pf_pat_test' }
				: { oauthTokenData: { access_token: 'pf_oat_test' } },
	};

	const routingNode = new RoutingNode(context, nodeType, credentials);
	let result: INodeExecutionData[][] | undefined;
	let runError: unknown;
	try {
		result = (await routingNode.runNode()) ?? [[]];
	} catch (error) {
		runError = error;
	}
	const rows = options.rows ?? (options.nodeType ? undefined : operations);
	if (rows) checkRequests(rows, parameters, requests);
	if (runError !== undefined) throw runError;
	const outputItems = result?.[0] ?? [];
	return {
		requests,
		output: outputItems.map((item) => item.json),
		items: outputItems,
	};
}

function checkRequests(
	rows: ResourceOperationRow[],
	parameters: INodeParameters,
	requests: RecordedRequest[],
): void {
	if (requests.length === 0) return;
	const resource = String(parameters.resource ?? '');
	const operation = String(parameters.operation ?? '');
	const row = rows.find((candidate) => candidate.resource === resource && candidate.value === operation);
	const problems = row
		? requests.flatMap((request) => requestProblems(row, request))
		: [`${resource}.${operation} sent ${requests.length} request(s) but has no operation row`];
	if (problems.length) {
		throw new Error(`Requests that do not fit their row:\n- ${problems.join('\n- ')}`);
	}
}

export interface RetryOptions extends RouteOptions {
	/** n8n's Max. Tries setting: 2 to 5. */
	maxTries: number;
}

export interface RetryResult {
	requests: RecordedRequest[];
	/** The node's output items from its last try. */
	output: IDataObject[];
}

/**
 * Runs the node as the only node of a workflow, through n8n's own
 * `WorkflowExecute`, with Retry On Fail on (Wait Between Tries 1 ms). So a failed
 * try is retried exactly as n8n retries it, with the same execution, run
 * index, and items. Only the network is replaced, as in `route`.
 */
export async function routeWithRetry(options: RetryOptions): Promise<RetryResult> {
	const { parameters, node, workflow, requests, additionalData } = prepare(options, {
		retryOnFail: true,
		maxTries: options.maxTries,
		// n8n reads 0 as unset (1000 ms), so 1 ms is the shortest wait.
		waitBetweenTries: 1,
	});
	const credentialType = credentialTypeFor(parameters.authentication);
	Object.assign(additionalData, {
		hooks: new ExecutionLifecycleHooks('manual', additionalData.executionId ?? 'exec-1', {
			id: workflow.id,
			name: 'Retry',
			nodes: [node],
			connections: {},
			active: false,
			activeVersionId: null,
			isArchived: false,
			createdAt: new Date(),
			updatedAt: new Date(),
		} as never),
		credentialsHelper: {
			getParentTypes: () => [],
			getDecrypted: async () =>
				credentialType === 'picaflickApi'
					? { accessToken: 'pf_pat_test' }
					: { oauthTokenData: { access_token: 'pf_oat_test' } },
		},
	});
	const run = await new WorkflowExecute(additionalData, 'manual').run({ workflow, startNode: node });
	const rows = options.rows ?? (options.nodeType ? undefined : operations);
	if (rows) checkRequests(rows, parameters, requests);
	const error = run.data.resultData.error;
	if (error) throw error;
	const outputItems = run.data.resultData.runData[node.name]?.at(-1)?.data?.main?.[0] ?? [];
	return { requests, output: outputItems.map((item) => item.json) };
}

/** Runs the node and returns its one request. Fails if it sent none or several. */
export async function routeOne(options: RouteOptions): Promise<RecordedRequest> {
	const { requests } = await route(options);
	if (requests.length !== 1) {
		throw new Error(`Expected one request, the node sent ${requests.length}`);
	}
	return requests[0];
}
