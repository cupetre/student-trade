// "Continue with Google" for members (not students). Google's script is only
// loaded on the pages that show the button, and only when the server has a client ID.
import { apiRequest } from './api';

const SCRIPT = 'https://accounts.google.com/gsi/client';

// One script and one setup per page load: Google only allows one callback, so
// it goes to whichever button is on screen.
let ready = null;
let onCredential = null;

function loadScript() {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = SCRIPT;
        script.async = true;
        script.onload = resolve;
        script.onerror = () => { script.remove(); reject(new Error('Google login could not load')); };
        document.head.appendChild(script);
    });
}

// Resolves to true when the button can be shown, false when it's off or blocked
export function prepareGoogle() {
    if (!ready) {
        ready = (async () => {
            const { ok, data } = await apiRequest('/api/users/google');
            if (!ok) { ready = null; return false; } // server down: try again next time
            if (!data.client_id) return false;
            try { await loadScript(); } catch { ready = null; return false; }
            window.google.accounts.id.initialize({
                client_id: data.client_id,
                callback: ({ credential }) => onCredential?.(credential),
            });
            return true;
        })();
    }
    return ready;
}

export function listenForGoogle(handler) {
    onCredential = handler;
    return () => { if (onCredential === handler) onCredential = null; };
}

// Someone new pressed the button on the login page: the sign-up page picks this
// up. Kept in memory only, because the credential works as a login for an hour.
let pending = null;
export function keepGoogleSignup(signup) { pending = signup; }
export function takeGoogleSignup() { return pending; }
export function clearGoogleSignup() { pending = null; }
