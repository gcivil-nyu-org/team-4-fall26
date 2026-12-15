import { communityRequest } from './communities';

export const mergeMessages = <T extends { id: number }>(messages: T[], updates: T[]) =>
	Array.from(new Map([...messages, ...updates].map((m) => [m.id, m])).values()).sort(
		(a, b) => a.id - b.id
	);

/** The most message IDs one snapshot request may name; the API rejects more. */
export const SNAPSHOT_LIMIT = 250;

/**
 * The IDs to reconcile on the `turn`th snapshot refresh.
 *
 * A snapshot names at most SNAPSHOT_LIMIT messages, but paging back can load
 * more. The newest window is checked every other turn so recent edits stay
 * prompt; the older windows share the remaining turns in rotation, so every
 * loaded message is eventually reconciled.
 */
export function snapshotIds(messages: readonly { id: number }[], turn: number): number[] {
	const windows = Math.ceil(messages.length / SNAPSHOT_LIMIT);
	const window = windows <= 1 || turn % 2 === 0 ? 0 : 1 + (Math.floor(turn / 2) % (windows - 1));
	const end = messages.length - window * SNAPSHOT_LIMIT;
	return messages.slice(Math.max(0, end - SNAPSHOT_LIMIT), end).map((m) => m.id);
}

export async function pollMessages<T extends { id: number }>(
	url: string,
	after: number,
	visible: number[]
) {
	const page = await communityRequest<{ items: T[]; has_more: boolean }>(url + '?after=' + after);
	const snapshot = visible.length
		? await communityRequest<{ items: T[] }>(url + '/snapshot', 'POST', { ids: visible })
		: { items: [] };
	return {
		updates: mergeMessages(snapshot.items, page.items),
		after: page.items.at(-1)?.id ?? after,
		more: page.has_more
	};
}
