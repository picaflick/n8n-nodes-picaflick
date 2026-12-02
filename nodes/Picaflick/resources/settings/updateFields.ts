import type { IDataObject, INodeProperties, PreSendAction } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { SETTINGS_FIELDS, type SettingsField } from '../../generated/enums';
import { showFor } from '../../shared/fields';
import { EMPTY_UPDATE } from '../../shared/updateFields';

/**
 * Display names for the settings whose generated label reads badly. A field
 * the spec adds later shows its generated label until it gets one here.
 */
export const SETTINGS_LABELS: Record<string, string> = {
	friend_watch_list_overlays: 'Friend Watchlist Overlays',
	is_streaming_providers_enabled: 'Streaming Providers Enabled',
	is_synopsis_enabled: 'Synopsis Tab Enabled',
	is_triggers_enabled: 'Content Warnings Enabled',
	movie_screen_collapse_description_by_default: 'Movie Page Folds Synopsis',
	movie_screen_default_tab: 'Movie Page Default Tab',
	movie_screen_watch_list_btn_extended_options: 'Movie Page Watchlist Button Options',
	movie_screen_watched_btn_extended_options: 'Movie Page Watched Button Options',
	show_ddd_button: 'Show Does the Dog Die Button',
	show_description: 'Show Synopsis on Swipe Cards',
	show_on_friends_watch_list: 'Show Friends Who Want to Watch',
	show_rating: 'Show Rating on Swipe Cards',
	show_smart_tags: 'Show Smart Tags on Swipe Cards',
	streaming_locale: 'Streaming Country',
};

/** The API names Settings Update may send: the generated list of settings a token may change. */
const ALLOWED = new Set(SETTINGS_FIELDS.map((field) => field.field));

function camelCase(snake: string): string {
	return snake.replace(/_([a-z0-9])/g, (_match, letter: string) => letter.toUpperCase());
}

function settingField(setting: SettingsField): INodeProperties {
	const base = {
		displayName: SETTINGS_LABELS[setting.field] ?? setting.label,
		name: camelCase(setting.field),
		description: setting.description,
	};
	const send = { type: 'body' as const, property: setting.field };
	if (setting.kind === 'boolean') {
		return { ...base, type: 'boolean', default: false, routing: { send } };
	}
	if (setting.kind === 'options') {
		const options = setting.options ?? [];
		return { ...base, type: 'options', options, default: options[0]?.value ?? '', routing: { send } };
	}
	return {
		...base,
		type: 'string',
		default: '',
		placeholder: setting.field === 'streaming_locale' ? 'e.g. US' : undefined,
		routing: {
			send: {
				...send,
				value:
					setting.field === 'streaming_locale'
						? '={{ String($value ?? "").trim().toUpperCase() || undefined }}'
						: '={{ String($value ?? "").trim() || undefined }}',
			},
		},
	};
}

/** Settings Update's fields: one per setting a token may change, sorted by display name. */
export const updateFieldsCollection: INodeProperties = {
	displayName: 'Update Fields',
	name: 'updateFields',
	type: 'collection',
	placeholder: 'Add Field',
	default: {},
	description: 'The display settings to change. Settings left out stay as they are.',
	displayOptions: showFor({ resource: 'settings', operations: ['update'] }),
	options: SETTINGS_FIELDS.map(settingField).sort((a, b) => a.displayName.localeCompare(b.displayName)),
};

/**
 * Settings Update's last step before sending: keeps only the settings a token
 * may change (so nothing else can reach the API, whatever the parameters
 * hold), and refuses a request that changes nothing.
 */
export const onlyTokenSettings: PreSendAction = async function (this, requestOptions) {
	const body = (requestOptions.body ?? {}) as IDataObject;
	const kept = Object.fromEntries(
		Object.entries(body).filter(([name, value]) => ALLOWED.has(name) && value !== undefined),
	);
	if (Object.keys(kept).length === 0) {
		throw new NodeOperationError(this.getNode(), EMPTY_UPDATE, {
			itemIndex: this.getItemIndex(),
		});
	}
	requestOptions.body = kept;
	return requestOptions;
};
