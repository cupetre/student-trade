import { useEffect, useState } from 'react';
import { apiRequest } from './api';

// How much is waiting for an admin: { review, reports }. One copy shared by the
// account menu and the admin tabs; asked again after every decision.
const NOTHING = { review: 0, reports: 0 };
let counts = NOTHING;
const listeners = new Set();

function setCounts(next) {
    counts = next;
    listeners.forEach(fn => fn(counts));
}

export async function refreshAdminCounts() {
    const { ok, data } = await apiRequest('/api/admin/counts');
    if (ok) setCounts(data);
}

// `on`: only admins ask the server (everyone else would be refused)
export function useAdminCounts(on) {
    const [value, setValue] = useState(counts);
    useEffect(() => {
        if (!on) return undefined;
        listeners.add(setValue);
        refreshAdminCounts();
        window.addEventListener('focus', refreshAdminCounts);
        return () => { listeners.delete(setValue); window.removeEventListener('focus', refreshAdminCounts); };
    }, [on]);
    return on ? value : NOTHING;
}

if (typeof window !== 'undefined') window.addEventListener('anchor:logout', () => setCounts(NOTHING));
