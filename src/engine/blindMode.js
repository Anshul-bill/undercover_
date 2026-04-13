import { getRoleById } from '../data/roles.js';

/**
 * Returns display-safe role info, masking undercover as civilian
 * when blind mode is active. Only masks the pure 'undercover' role;
 * duelists_b is left visible since it has a rival-reveal screen.
 */
export function getBlindDisplayInfo(assignment, blindModeEnabled) {
    if (blindModeEnabled && assignment.role === 'undercover') {
        return {
            displayRole: getRoleById('civilian'),
            isBlindMasked: true,
        };
    }
    return {
        displayRole: getRoleById(assignment.role),
        isBlindMasked: false,
    };
}
