import type { IDataObject, ILoadOptionsFunctions, INodePropertyOptions } from 'n8n-workflow';
import { requestPath } from 'n8n-workflow';
import { picaflickRequest } from '../shared/transport';

/** Search's media types, as the kinds `GET /genres` writes. */
const KIND_OF: Record<string, string> = { movie: 'movie', tv: 'show' };

/**
 * The genres Search's Genres filter takes (`GET /genres`, one page, no
 * `limit`), as name and `ge_` id: only those with `is_offered`, and, when
 * Media Types names movies or shows, only those that apply to one of them
 * (Horror is movies only, Reality shows only). Left in the API's order.
 */
export async function getGenres(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const page = await picaflickRequest.call(this, 'GET', requestPath`/genres`);
	const kinds = pickedKinds(this.getCurrentNodeParameter('filters'));
	return ((page.items as IDataObject[] | undefined) ?? [])
		.filter((genre) => genre.is_offered === true)
		.filter((genre) => {
			if (kinds.length === 0) return true;
			const applies = Array.isArray(genre.kinds) ? genre.kinds : [];
			return kinds.some((kind) => applies.includes(kind));
		})
		.map((genre) => ({ name: String(genre.name), value: String(genre.id) }));
}

/** The genre kinds the Media Types filter names: none when it names none (or only people). */
export function pickedKinds(filters: unknown): string[] {
	const picked = (filters as IDataObject | undefined)?.mediaTypes;
	const list = Array.isArray(picked) ? picked : String(picked ?? '').split(',');
	return list.map((value) => KIND_OF[String(value).trim()]).filter((kind): kind is string => !!kind);
}
