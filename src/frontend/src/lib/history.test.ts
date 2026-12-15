import { expect, it } from 'vitest';
import { mergeMessages, SNAPSHOT_LIMIT, snapshotIds } from './history';
it('keeps one ordered row per ID across overlapping, repeated pages and edits', () => {
	const initial = [{ id: 2, content: 'old' }];
	const pages = [
		[
			{ id: 3, content: 'new' },
			{ id: 2, content: 'edited' }
		],
		[
			{ id: 1, content: 'earlier' },
			{ id: 2, content: 'edited' }
		],
		[{ id: 1, content: 'earlier' }],
		[{ id: 3, content: '' }]
	];
	let messages = initial;
	const seen = new Set([2]);
	for (const page of pages) {
		messages = mergeMessages(messages, page);
		for (const row of page) seen.add(row.id);
		expect(messages.map((m) => m.id)).toEqual([...seen].sort((a, b) => a - b));
		expect(mergeMessages(messages, page)).toEqual(messages);
	}
	expect(messages.map((m) => m.content)).toEqual(['earlier', 'edited', '']);
	expect(initial).toEqual([{ id: 2, content: 'old' }]);
});

it('reconciles every loaded message across snapshot turns, never more than the limit at once', () => {
	const ids = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1 }));

	expect(snapshotIds(ids(3), 0)).toEqual([1, 2, 3]);
	expect(snapshotIds(ids(3), 1)).toEqual([1, 2, 3]);

	const loaded = ids(SNAPSHOT_LIMIT * 2 + 10);
	const turns = Array.from({ length: 6 }, (_, turn) => snapshotIds(loaded, turn));
	for (const sent of turns) expect(sent.length).toBeLessThanOrEqual(SNAPSHOT_LIMIT);
	// The newest window comes back every other turn.
	for (const turn of [0, 2, 4]) expect(turns[turn]).toEqual(snapshotIds(loaded, 0));
	expect(turns[0].at(-1)).toBe(loaded.length);
	// And together the turns cover every loaded message.
	expect(new Set(turns.flat())).toEqual(new Set(loaded.map((m) => m.id)));
});
