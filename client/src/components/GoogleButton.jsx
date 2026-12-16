import React, { useEffect, useRef, useState } from 'react';
import { listenForGoogle, prepareGoogle } from '../lib/googleLogin';
import { useLanguage } from '../lib/language';

// Google draws the button itself (their rules). Nothing shows, the text around
// it (`before`, `after`) included, when Google login is off or can't load.
const GoogleButton = ({ onCredential, before = null, after = null }) => {
    const [lang] = useLanguage();
    const [shown, setShown] = useState(false);
    const box = useRef(null);
    const handler = useRef(onCredential);
    useEffect(() => { handler.current = onCredential; });

    useEffect(() => {
        let gone = false;
        prepareGoogle().then((ok) => { if (!gone) setShown(ok); });
        const stop = listenForGoogle((credential) => handler.current(credential));
        return () => { gone = true; stop(); };
    }, []);

    useEffect(() => {
        if (!shown || !box.current) return;
        box.current.replaceChildren();
        window.google.accounts.id.renderButton(box.current, {
            type: 'standard',
            theme: 'outline',
            size: 'large',
            text: 'continue_with',
            logo_alignment: 'center',
            locale: lang,
            width: Math.min(400, Math.max(200, Math.floor(box.current.clientWidth))), // Google allows 200-400
        });
    }, [shown, lang]);

    if (!shown) return null;
    return <>{before}<div ref={box} className="google-btn" />{after}</>;
};

export default GoogleButton;
