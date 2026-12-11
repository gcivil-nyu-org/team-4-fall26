import { page } from 'vitest/browser';
import { beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';

import StudentProfileEditor from './StudentProfileEditor.svelte';

const profile = {
	school: '',
	courses: [],
	topics: [],
	study_spot_id: '',
	visible_fields: [],
	discoverable: true
};

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json' }
	});
}

describe('StudentProfileEditor', () => {
	let savedCourses: string[] | undefined;

	beforeEach(() => {
		savedCourses = undefined;
		globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = new URL(String(input), window.location.origin);
			if (url.pathname !== '/api/people/me') return json({ error: 'Unexpected request' }, 500);
			if ((init?.method ?? 'GET') === 'GET') return json(profile);
			savedCourses = JSON.parse(String(init?.body)).courses;
			return json(
				{
					error: {
						code: 'validation_error',
						message: 'The request could not be validated.',
						details: [
							{
								field: 'body.courses',
								message: 'Provide up to 30 values.',
								type: 'invalid'
							}
						]
					}
				},
				422
			);
		}) as typeof globalThis.fetch;
	});

	it('explains the course limit when saving too many courses', async () => {
		render(StudentProfileEditor);
		const courses = page.getByRole('textbox', { name: /^Courses/ });

		await expect.element(courses).toBeVisible();
		await courses.fill(Array.from({ length: 31 }, (_, index) => `Course ${index}`).join(', '));
		await page.getByRole('button', { name: 'Save profile' }).click();

		await expect
			.element(page.getByRole('status'))
			.toHaveTextContent('Courses: Provide up to 30 values.');
		expect(savedCourses).toHaveLength(31);
	});
});
