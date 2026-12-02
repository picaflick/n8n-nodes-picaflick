import type { OperationRow } from '../../shared/operations';

export const streamingServiceOperations: OperationRow[] = [
	{
		value: 'getAll',
		name: 'Get Many',
		action: 'Get many streaming services',
		description:
			'Get many streaming services, the full set Picaflick knows, in one page. Outputs one item per service, with the ID that Update Streaming Services takes.',
		routes: [{ method: 'GET', path: '/streaming-services', scope: 'catalog:read' }],
	},
];
