/**
 * @module timerController
 * Timer color logic for Undercover game.
 */

/**
 * Returns the color state based on remaining seconds.
 *
 * @param {number} remaining - Seconds remaining
 * @returns {'green'|'yellow'|'red'}
 */
export function getTimerColor(remaining) {
    if (remaining > 10) return 'green';
    if (remaining >= 6) return 'yellow';
    return 'red';
}
