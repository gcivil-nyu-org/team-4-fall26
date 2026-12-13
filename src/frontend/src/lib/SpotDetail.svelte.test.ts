/**
 * The owner-only rows of a spot's detail page: shown when the owner gave a
 * value, and left out entirely when they did not.
 */

import { page } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';

import SpotDetail from './SpotDetail.svelte';
import type { StudySpot } from './contract';

const SPOT: StudySpot = {
	id: 'listing:quiet',
	name: 'Quiet Corner Cafe',
	category: 'cafe',
	address: null,
	neighborhood: null,
	borough: 'Manhattan',
	latitude: 40.7259,
	longitude: -73.9946,
	university: null,
	operator: null,
	free_public_wifi: false,
	no_purchase_needed: false,
	subway_station: null,
	subway_routes: null,
	subway_metres: null,
	subway_step_free: null,
	nearby_spots: 0,
	outdoor_seating: false,
	indoor_seating: null,
	venue_wifi: null,
	opening_hours: null
};

// The reviews and the session ask the API on their own; nothing here is about
// them, so their requests are left unanswered rather than sent anywhere.
beforeEach(() => {
	vi.stubGlobal('fetch', () => new Promise<Response>(() => {}));
});
afterEach(() => {
	vi.unstubAllGlobals();
});

const term = (name: string) => page.getByRole('term').filter({ hasText: new RegExp(`^${name}$`) });

describe('the owner-only rows', () => {
	it('shows the description, time limit and seating the owner gave', async () => {
		render(SpotDetail, {
			spot: {
				...SPOT,
				description: 'Long tables by the window.',
				time_limit_minutes: 120,
				availability: 'limited'
			}
		});

		await expect.element(term('About')).toBeVisible();
		await expect.element(page.getByText('Long tables by the window.')).toBeVisible();
		await expect.element(term('Time limit')).toBeVisible();
		await expect.element(page.getByText('Up to 2 hours')).toBeVisible();
		await expect.element(term('Seating')).toBeVisible();
		await expect.element(page.getByText(/Limited seats/)).toBeVisible();
	});

	it.each([
		['null', { description: null, time_limit_minutes: null, availability: null }],
		['absent, as in the snapshot', {}]
	])('leaves out each row when the value is %s', async (_, values) => {
		render(SpotDetail, { spot: { ...SPOT, ...values } });

		await expect.element(page.getByRole('heading', { name: 'Quiet Corner Cafe' })).toBeVisible();
		await expect.element(term('About')).not.toBeInTheDocument();
		await expect.element(term('Time limit')).not.toBeInTheDocument();
		await expect.element(term('Seating')).not.toBeInTheDocument();
	});
});
