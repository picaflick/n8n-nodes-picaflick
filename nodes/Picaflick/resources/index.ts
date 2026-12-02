import type { ResourceModule } from './types';
import { catalogResource } from './catalog';
import { episodeResource } from './episode';
import { listResource } from './list';
import { listItemResource } from './listItem';
import { movieResource } from './movie';
import { personResource } from './person';
import { seasonResource } from './season';
import { settingsResource } from './settings';
import { showResource } from './show';
import { showProgressResource } from './showProgress';
import { streamingServiceResource } from './streamingService';
import { userResource } from './user';
import { watchResource } from './watch';
import { watchlistResource } from './watchlist';

export type { ResourceModule } from './types';

/**
 * Every resource of the node, in the order of the Resource option. The order
 * is deliberate, by common use rather than by name: n8n's actions panel
 * groups operations by this order, so the common ones come first. The
 * operations within each resource stay sorted by name. test/naming.test.ts
 * pins it.
 */
export const resources: ResourceModule[] = [
	movieResource,
	showResource,
	watchResource,
	watchlistResource,
	catalogResource,
	listResource,
	listItemResource,
	showProgressResource,
	seasonResource,
	episodeResource,
	personResource,
	userResource,
	settingsResource,
	streamingServiceResource,
];
