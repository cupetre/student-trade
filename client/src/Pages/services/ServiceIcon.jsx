import React from 'react';

// One line icon per service category (24 × 24, drawn with the current colour)
const PATHS = {
    certified_translation: <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4" /><circle cx="12.5" cy="14" r="2.6" /><path d="M11 16.3l-.8 3.2 2.3-1.2 2.3 1.2-.8-3.2" /></>,
    translation: <><path d="M4 5h9M8.5 3v2M6 5c.6 3 2.6 5.4 5 6.5M11 5c-.8 3.4-3.2 6-6.5 7.5" /><path d="M12.5 21l4-9 4 9M14 18h5" /></>,
    tutoring: <><path d="M3 9l9-4 9 4-9 4z" /><path d="M7 11v4c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5v-4M21 9v5" /></>,
    it: <><rect x="3" y="5" width="18" height="12" rx="2" /><path d="M10 9l-2 2 2 2M14 9l2 2-2 2M8 20h8" /></>,
    creative: <><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.8 1.7-1.7 0-1.2-1-1.5-1-2.6 0-.9.8-1.7 1.7-1.7H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10.5" cy="7" r="1" /><circle cx="15" cy="7.5" r="1" /></>,
    paperwork: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3" /></>,
    moving: <><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></>,
    repairs: <><path d="M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17v3h3l5.2-5.2a4 4 0 0 0 5.3-5.3l-2.5 2.5-2.3-.7-.7-2.3z" /></>,
    other: <><circle cx="6" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="18" cy="12" r="1.4" /></>,
};

export default function ServiceIcon({ category, className = 'sv-icon' }) {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            {PATHS[category] || PATHS.other}
        </svg>
    );
}
