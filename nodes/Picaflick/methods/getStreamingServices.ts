import type { IDataObject, ILoadOptionsFunctions, INodePropertyOptions } from 'n8n-workflow';
import { requestPath } from 'n8n-workflow';
import { picaflickRequest } from '../shared/transport';

/** Every streaming service Picaflick knows, as name and service id: for Update Streaming Services. */
export async function getStreamingServices(
	this: ILoadOptionsFunctions,
): Promise<INodePropertyOptions[]> {
	const page = await picaflickRequest.call(this, 'GET', requestPath`/streaming-services`);
	return ((page.items as IDataObject[] | undefined) ?? [])
		.map((service) => ({ name: String(service.name), value: String(service.id) }))
		.sort((a, b) => a.name.localeCompare(b.name));
}
