/**
 * Dates. Every date-time the API takes (`watched_at`, `updated_since`) is RFC
 * 3339 in UTC, like `2026-11-30T17:00:00Z`. An n8n date-time field holds a
 * local time with no offset (`2026-11-30T12:00:00`, in the workflow's time
 * zone), an ISO string with an offset, or, from an expression, a luxon
 * `DateTime` or a JavaScript `Date`. `toRfc3339` turns any of these into the
 * API's form; `dateTimeField` in fields.ts sends it.
 */
import { DateTime } from 'luxon';

/**
 * The value as RFC 3339 in UTC with no milliseconds, or undefined when it is
 * empty. A value with no offset is read in `zone` (the workflow's time zone).
 * Throws a plain Error naming the value when it is not a date.
 */
export function toRfc3339(value: unknown, zone: string): string | undefined {
	if (value === undefined || value === null || value === '') return undefined;
	let parsed: DateTime;
	if (DateTime.isDateTime(value)) {
		parsed = value;
	} else if (value instanceof Date) {
		parsed = DateTime.fromJSDate(value);
	} else if (typeof value === 'number') {
		parsed = DateTime.fromMillis(value);
	} else {
		const text = String(value).trim();
		if (text === '') return undefined;
		parsed = DateTime.fromISO(text, { zone, setZone: true });
		if (!parsed.isValid) parsed = DateTime.fromRFC2822(text, { zone, setZone: true });
		if (!parsed.isValid) parsed = DateTime.fromSQL(text, { zone, setZone: true });
	}
	if (!parsed.isValid) throw new Error(`"${String(value)}" is not a date and time`);
	return parsed.toUTC().toISO({ suppressMilliseconds: true }) ?? undefined;
}
