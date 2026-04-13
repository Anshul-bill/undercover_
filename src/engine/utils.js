/**
 * Shuffles an array using Fisher-Yates algorithm.
 * @param {Array} arr - Array to shuffle
 * @returns {Array} New shuffled array
 */
export function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

/**
 * Parse a player ID: convert numeric strings to numbers, preserve Firebase UID strings.
 * Handles mixed ID types (local integer IDs vs remote Firebase UID strings).
 * @param {string|number} id
 * @returns {string|number}
 */
export const parseId = (id) => /^\d+$/.test(id) ? Number(id) : id;
