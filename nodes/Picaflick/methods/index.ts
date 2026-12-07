import type { INodeType } from 'n8n-workflow';
import { getFriends } from './getFriends';
import { getStreamingServices } from './getStreamingServices';
import { getGenres } from './getGenres';
import { searchLists, searchOwnLists } from './searchLists';
import { searchRuns } from './searchRuns';

/**
 * Every loadOptions and listSearch method the node uses. A multi-select names
 * a picker with `typeOptions: { loadOptionsMethod: 'getFriends' }`; the List
 * field's From List names a search with `searchListMethod`, which
 * `listIdField` sets (shared/locators.ts). Catalog id fields have no From
 * List: they take an ID or a picaflick.app link (see shared/locators.ts).
 */
export const methods: INodeType['methods'] = {
	loadOptions: {
		getFriends,
		getGenres,
		getStreamingServices,
	},
	listSearch: {
		searchLists,
		searchOwnLists,
		searchRuns,
	},
};
