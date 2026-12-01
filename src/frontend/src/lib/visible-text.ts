/** A visible base character, excluding Unicode letters and symbols used as blanks. */
export function hasVisibleText(value: string): boolean {
	return /[\p{L}\p{N}\p{P}\p{S}]/u.test(value.replace(/[\u115f\u1160\u2800\u3164\uffa0]/g, ''));
}
