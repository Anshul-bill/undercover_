import React, { useState } from 'react';

export const ARTWORK_MAP = {
    undercover: { file: 'Mr_Black.png', blend: 'normal', filter: '' },
    whitehat: { file: 'Mr_White.png', blend: 'screen', filter: '' },
    boomerang: { file: 'the_boomerrang.png', blend: 'screen', filter: '' },
    goddess: { file: 'Goddess_of_justice.png', blend: 'screen', filter: '' },
    ghost: { file: 'the_ghost.png', blend: 'screen', filter: '' },
    duelists: { file: 'the_duelists.png', blend: 'screen', filter: '' },
    duelists_a: { file: 'the_duelists.png', blend: 'screen', filter: '' },
    duelists_b: { file: 'the_duelists.png', blend: 'screen', filter: '' },
    revenger: { file: 'The_revenger.png', blend: 'luminosity', filter: 'sepia(20%)' },
    civilian: { file: 'the_civilian.png', blend: 'normal', filter: '' },
    falafelvendor: { file: 'the_falal-vendor.png', blend: 'normal', filter: '' },
    joyfool: { file: 'the_joy_fool.png', blend: 'normal', filter: 'saturate(1.2)' },
    lovers: { file: 'the_lovers.png', blend: 'normal', filter: '' },
    mrmeme: { file: 'mr_mime.png', blend: 'normal', filter: 'saturate(1.1)' },
};

/**
 * Renders role artwork with correct blend modes and CSS filters per ROLE_ARTWORK.md.
 * Falls back to a dark gradient placeholder for roles without artwork.
 */
export default function RoleArtwork({ roleId, className = '', style = {} }) {
    const artwork = ARTWORK_MAP[roleId];
    const [loaded, setLoaded] = useState(false);

    if (!artwork) {
        return (
            <div
                className={`w-full h-full ${className}`}
                style={{
                    background: 'linear-gradient(180deg, transparent 0%, rgba(13,14,20,0.8) 100%)',
                    ...style,
                }}
            />
        );
    }

    return (
        <div className={`relative w-full h-full overflow-hidden ${className}`} style={style}>
            <img
                src={`/assets/roles/${artwork.file}`}
                alt={`${roleId} artwork`}
                className="w-full h-full object-contain object-center"
                style={{
                    mixBlendMode: artwork.blend,
                    filter: artwork.filter || 'none',
                    opacity: loaded ? 0.85 : 0,
                    transition: 'opacity 0.3s ease',
                }}
                draggable={false}
                onLoad={() => setLoaded(true)}
                onError={(e) => {
                    e.target.style.display = 'none';
                }}
            />
        </div>
    );
}
