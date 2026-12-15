// Separate from StudentProfileEditor.svelte.test.ts because the two use
// incompatible strategies: that file stubs globalThis.fetch and exercises the
// real communityRequest, while this one mocks the module. vi.mock is hoisted
// per file, so a single file cannot do both.
import { expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { communityRequest } from './communities';
import StudentProfileEditor from './StudentProfileEditor.svelte';

vi.mock('./communities', () => ({ communityRequest: vi.fn() }));
vi.mock('./api', () => ({ searchSpots: vi.fn().mockResolvedValue({ items: [] }) }));

it('keeps the preferred spot until a new result is selected or it is cleared', async () => {
	const original = {
		school: '',
		courses: [],
		topics: [],
		study_spot_id: 'test:library',
		visible_fields: [],
		discoverable: true,
		study_spot: { id: 'test:library', name: 'Fixture Library' }
	};
	vi.mocked(communityRequest).mockResolvedValue(original);
	render(StudentProfileEditor);
	const input = page.getByRole('combobox', { name: 'Preferred study spot' });
	await expect.element(input).toHaveValue('Fixture Library');
	await page.getByRole('button', { name: 'Save profile' }).click();
	await expect
		.poll(() => vi.mocked(communityRequest).mock.calls.at(-1)?.[2])
		.toMatchObject({ study_spot_id: 'test:library' });
	await input.fill('Fixture Libraryx');
	await page.getByRole('button', { name: 'Save profile' }).click();
	await expect
		.poll(() => vi.mocked(communityRequest).mock.calls.at(-1)?.[2])
		.toMatchObject({ study_spot_id: 'test:library' });
});
