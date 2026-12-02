// How spec/v1-public.json is written: keys sorted, two-space indent, as the
// backend writes it. Shared by spec-pull.mjs and its test.
export function sortKeys(value) {
	if (Array.isArray(value)) return value.map(sortKeys);
	if (value && typeof value === 'object') {
		return Object.fromEntries(
			Object.keys(value)
				.sort()
				.map((key) => [key, sortKeys(value[key])]),
		);
	}
	return value;
}

export function formatSpec(spec) {
	return `${JSON.stringify(sortKeys(spec), null, 2)}\n`;
}
