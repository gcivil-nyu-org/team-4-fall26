import { describe, expect, it } from 'vitest';

import type { StudySpot } from './contract';
import {
	COORDINATE_PROBLEMS,
	DESCRIPTION_PROBLEM,
	EMPTY_LISTING,
	TIME_LIMIT_PROBLEM,
	fieldsFrom,
	formatCoordinates,
	listingChanges,
	parseCoordinates,
	problemsFrom,
	toDraft,
	type ListingFields
} from './listing';

describe('parseCoordinates', () => {
	it.each(['40.72590, -73.99460', '40.7259,-73.9946', '  40.7259   -73.9946 '])(
		'reads %j as latitude then longitude',
		(text) => {
			expect(parseCoordinates(text)).toEqual({
				kind: 'found',
				value: { latitude: 40.7259, longitude: -73.9946 }
			});
		}
	);

	it.each([
		['Tottenville, Staten Island', '40.5086, -74.2465'],
		['the north Bronx', '40.9126, -73.8784'],
		['Glen Oaks, Queens', '40.7466, -73.7004'],
		['Far Rockaway, Queens', '40.5958, -73.7550']
	])('accepts the edge of the city at %s', (_, text) => {
		expect(parseCoordinates(text).kind).toBe('found');
	});

	it.each([
		['latitude and longitude swapped', '-73.9946, 40.7259'],
		['a longitude missing its minus sign', '40.7259, 73.9946'],
		['somewhere else entirely', '51.5072, -0.1276']
	])('refuses %s as outside the city', (_, text) => {
		expect(parseCoordinates(text)).toEqual({ kind: 'outside' });
	});

	it.each(['40.7259', 'forty, minus seventy', '40.7259, -73.9946, 3', '40.7259; -73.9946'])(
		'refuses %j as malformed',
		(text) => {
			expect(parseCoordinates(text)).toEqual({ kind: 'malformed' });
		}
	);

	it('tells nothing apart from something unreadable', () => {
		expect(parseCoordinates('   ')).toEqual({ kind: 'empty' });
	});
});

describe('formatCoordinates', () => {
	it('writes them back in the form parseCoordinates reads', () => {
		const text = formatCoordinates({ latitude: 40.72591234, longitude: -73.99461234 });
		expect(text).toBe('40.725912, -73.994612');
		expect(parseCoordinates(text).kind).toBe('found');
	});
});

const FILLED: ListingFields = {
	...EMPTY_LISTING,
	name: '  Quiet Corner Cafe ',
	borough: 'Manhattan',
	coordinates: '40.7259, -73.9946'
};

describe('toDraft', () => {
	it('sends nothing for blank optional text, and null for not sure', () => {
		expect(toDraft({ ...FILLED, address: '  ', opening_hours: '' })).toEqual({
			kind: 'valid',
			draft: {
				name: 'Quiet Corner Cafe',
				category: 'cafe',
				address: null,
				neighborhood: null,
				borough: 'Manhattan',
				latitude: 40.7259,
				longitude: -73.9946,
				no_purchase_needed: false,
				indoor_seating: null,
				venue_wifi: null,
				opening_hours: null,
				description: null,
				time_limit_minutes: null,
				availability: null
			}
		});
	});

	it('sends the description, time limit and seating the owner gave', () => {
		const checked = toDraft({
			...FILLED,
			description: '  Long tables by the window.\nA quiet back room. ',
			time_limit_minutes: ' 120 ',
			availability: 'limited'
		});

		expect(checked.kind === 'valid' && checked.draft).toMatchObject({
			description: 'Long tables by the window.\nA quiet back room.',
			time_limit_minutes: 120,
			availability: 'limited'
		});
	});

	it.each(['1', '1440'])('accepts a time limit of %s minutes', (minutes) => {
		const checked = toDraft({ ...FILLED, time_limit_minutes: minutes });

		expect(checked.kind === 'valid' && checked.draft.time_limit_minutes).toBe(Number(minutes));
	});

	it.each(['0', '1441', '1.5', '-5', 'abc', '90 min'])(
		'refuses a time limit of %j beside its control',
		(minutes) => {
			expect(toDraft({ ...FILLED, time_limit_minutes: minutes })).toEqual({
				kind: 'invalid',
				problems: { time_limit_minutes: TIME_LIMIT_PROBLEM }
			});
		}
	);

	it('accepts a description of 2,000 characters, counting an emoji as one', () => {
		for (const description of ['a'.repeat(2000), '☕'.repeat(2000), '😀'.repeat(2000)])
			expect(toDraft({ ...FILLED, description }).kind).toBe('valid');
	});

	it('refuses a description longer than 2,000 characters', () => {
		expect(toDraft({ ...FILLED, description: 'a'.repeat(2001) })).toEqual({
			kind: 'invalid',
			problems: { description: DESCRIPTION_PROBLEM }
		});
	});

	it('keeps yes and no apart from not sure, and trims what was typed', () => {
		const checked = toDraft({
			...FILLED,
			address: ' 12 Bleecker Street ',
			indoor_seating: 'yes',
			venue_wifi: 'no',
			no_purchase_needed: true
		});

		expect(checked.kind === 'valid' && checked.draft).toMatchObject({
			address: '12 Bleecker Street',
			indoor_seating: true,
			venue_wifi: false,
			no_purchase_needed: true
		});
	});

	it('names every missing required field', () => {
		expect(toDraft(EMPTY_LISTING)).toEqual({
			kind: 'invalid',
			problems: {
				name: 'Enter the name of your space.',
				borough: 'Choose a borough.',
				coordinates: COORDINATE_PROBLEMS.empty
			}
		});
	});

	it('refuses coordinates outside the city', () => {
		expect(toDraft({ ...FILLED, coordinates: '40.7259, 73.9946' })).toEqual({
			kind: 'invalid',
			problems: { coordinates: COORDINATE_PROBLEMS.outside }
		});
	});
});

describe('problemsFrom', () => {
	it('places each API detail beside its control, and keeps the rest as general', () => {
		expect(
			problemsFrom([
				{ field: 'body.name', message: 'Too long.', type: 'max_length' },
				{ field: 'body.latitude', message: 'Too far north.', type: 'max_value' },
				{ field: 'body.longitude', message: 'Too far east.', type: 'max_value' },
				{ field: 'body.description', message: 'Too long.', type: 'max_length' },
				{ field: 'body.time_limit_minutes', message: 'Too long a stay.', type: 'max_value' },
				{ field: 'body.availability', message: 'Not a choice.', type: 'invalid_choice' },
				{ field: 'body.owner', message: 'This field cannot be set on a listing.', type: null },
				{ field: null, message: 'Something else.', type: null }
			])
		).toEqual({
			fields: {
				name: 'Too long.',
				coordinates: 'Too far north.',
				description: 'Too long.',
				time_limit_minutes: 'Too long a stay.',
				availability: 'Not a choice.'
			},
			general: ['This field cannot be set on a listing.', 'Something else.']
		});
	});
});

/** A listing as `GET /listings` serves it, stored more precisely than the form shows. */
const LISTING: StudySpot = {
	id: 'listing:quiet',
	name: 'Quiet Corner Cafe',
	category: 'cafe',
	address: '12 Bleecker Street',
	neighborhood: null,
	borough: 'Manhattan',
	latitude: 40.72591234,
	longitude: -73.99461234,
	university: null,
	operator: null,
	free_public_wifi: false,
	no_purchase_needed: true,
	subway_station: null,
	subway_routes: null,
	subway_metres: null,
	subway_step_free: null,
	nearby_spots: 0,
	outdoor_seating: false,
	indoor_seating: false,
	venue_wifi: null,
	opening_hours: 'Mo-Fr 08:00-18:00',
	description: 'Long tables by the window.',
	time_limit_minutes: 120,
	availability: 'limited'
};

/** The draft the edit form would send after `change` to its controls. */
function edited(spot: StudySpot, change: Partial<ListingFields> = {}) {
	const checked = toDraft({ ...fieldsFrom(spot), ...change }, spot);
	if (checked.kind !== 'valid') throw new Error(`invalid: ${JSON.stringify(checked.problems)}`);
	return checked.draft;
}

describe('fieldsFrom', () => {
	it('shows a listing in the form, with nothing as blank and null as not sure', () => {
		expect(fieldsFrom(LISTING)).toEqual({
			name: 'Quiet Corner Cafe',
			address: '12 Bleecker Street',
			neighborhood: '',
			borough: 'Manhattan',
			coordinates: '40.725912, -73.994612',
			no_purchase_needed: true,
			indoor_seating: 'no',
			venue_wifi: 'unknown',
			opening_hours: 'Mo-Fr 08:00-18:00',
			description: 'Long tables by the window.',
			time_limit_minutes: '120',
			availability: 'limited'
		});
	});

	it.each([
		['null', { ...LISTING, description: null, time_limit_minutes: null, availability: null }],
		[
			'absent',
			{ ...LISTING, description: undefined, time_limit_minutes: undefined, availability: undefined }
		]
	])('shows owner-only fields that are %s as blank and not sure', (_, spot: StudySpot) => {
		expect(fieldsFrom(spot)).toMatchObject({
			description: '',
			time_limit_minutes: '',
			availability: 'unknown'
		});
	});
});

describe('listingChanges', () => {
	it('is empty when nothing changed, despite the rounded coordinates', () => {
		expect(listingChanges(LISTING, edited(LISTING))).toEqual({});
	});

	it('ignores retyping the same text with spaces around it', () => {
		expect(listingChanges(LISTING, edited(LISTING, { name: ' Quiet Corner Cafe  ' }))).toEqual({});
	});

	it('sends only what changed, and never the category', () => {
		expect(
			listingChanges(LISTING, edited(LISTING, { name: 'Louder Corner Cafe', venue_wifi: 'yes' }))
		).toEqual({ name: 'Louder Corner Cafe', venue_wifi: true });
	});

	it('sends null for cleared text', () => {
		expect(listingChanges(LISTING, edited(LISTING, { address: '  ' }))).toEqual({ address: null });
	});

	it('sends only the owner-only field that changed', () => {
		expect(listingChanges(LISTING, edited(LISTING, { time_limit_minutes: '90' }))).toEqual({
			time_limit_minutes: 90
		});
		expect(listingChanges(LISTING, edited(LISTING, { availability: 'full' }))).toEqual({
			availability: 'full'
		});
	});

	it('treats the same time limit retyped differently as no change', () => {
		expect(listingChanges(LISTING, edited(LISTING, { time_limit_minutes: ' 0120 ' }))).toEqual({});
	});

	it('sends null for each cleared owner-only field', () => {
		expect(
			listingChanges(
				LISTING,
				edited(LISTING, { description: ' ', time_limit_minutes: '', availability: 'unknown' })
			)
		).toEqual({ description: null, time_limit_minutes: null, availability: null });
	});

	it('sends latitude and longitude together when either changes', () => {
		expect(
			listingChanges(LISTING, edited(LISTING, { coordinates: '40.725912, -73.9950' }))
		).toEqual({ latitude: 40.725912, longitude: -73.995 });
	});
});

describe('toDraft, editing a listing stored outside the city box', () => {
	const stray: StudySpot = { ...LISTING, latitude: 51.50721234, longitude: -0.12761234 };

	it('lets its coordinates stand when they were not changed', () => {
		const checked = toDraft({ ...fieldsFrom(stray), name: 'Renamed' }, stray);

		expect(checked.kind).toBe('valid');
	});

	it('still refuses new coordinates outside the city', () => {
		const checked = toDraft({ ...fieldsFrom(stray), coordinates: '51.6, -0.13' }, stray);

		expect(checked).toEqual({
			kind: 'invalid',
			problems: { coordinates: COORDINATE_PROBLEMS.outside }
		});
	});
});
