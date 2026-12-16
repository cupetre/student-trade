import React, { useId, useState } from 'react';
import { apiRequest } from '../lib/api';
import { useT } from '../lib/i18n';
import './ReportForm.css';

const POST_REASONS = ['Scam', 'Inappropriate', 'Spam', 'Misleading', 'Other'];
const PERSON_REASONS = ['Scam', 'Rude or threatening', 'Pretends to be someone else', 'Spam', 'Other'];

const KINDS = {
    item: { title: 'Report this item', reasons: POST_REASONS },
    place: { title: 'Report this place', reasons: POST_REASONS },
    service: { title: 'Report this service', reasons: POST_REASONS },
    person: { title: 'Report this person', reasons: PERSON_REASONS },
};

// "Report this …": a quiet link that opens a short form. Reports go to Admin › Reports.
// Show it to logged-in people, never to the owner. Leave postId out for a person.
// Give it a key when the page can switch to another post without closing.
const ReportForm = ({ kind, ownerId, postId = null }) => {
    const t = useT();
    const id = useId();
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState('');
    const [text, setText] = useState('');
    const [state, setState] = useState('idle'); // idle | sending | sent
    const [error, setError] = useState('');
    const { title, reasons } = KINDS[kind];

    const send = async (e) => {
        e.preventDefault();
        const description = reason === 'Other' ? text.trim() : reason;
        if (!description) { setError(t('Choose a reason, or tell us what is wrong.')); return; }
        setState('sending');
        setError('');
        const { ok, data } = await apiRequest('/api/rr/submit_report', {
            method: 'POST',
            body: { reported_id: ownerId, item_id: postId, description },
        });
        setState(ok ? 'sent' : 'idle');
        if (!ok) setError(data.error);
    };

    if (state === 'sent') return <p className="rp-report rp-thanks" role="status">{t('Thanks. We’ll look at it and act if it breaks the rules.')}</p>;
    if (!open) {
        return <div className="rp-report"><button type="button" className="rp-link" aria-expanded="false" onClick={() => setOpen(true)}>{t(title)}</button></div>;
    }
    return (
        <form className="rp-report rp-form" onSubmit={send} aria-label={t(title)}>
            <fieldset>
                <legend>{t(title)}</legend>
                {reasons.map(r => (
                    <label key={r} className="rp-option">
                        <input type="radio" name={id} value={r} checked={reason === r} onChange={() => { setReason(r); setError(''); }} />
                        {t(r)}
                    </label>
                ))}
            </fieldset>
            {reason === 'Other' && (
                <div className="rp-more">
                    <label htmlFor={`${id}-text`}>{t('Tell us more')}</label>
                    <textarea id={`${id}-text`} rows={3} maxLength={1000} value={text} onChange={e => setText(e.target.value)} />
                </div>
            )}
            {error && <p className="rp-error" role="alert">{error}</p>}
            <div className="rp-actions">
                <button type="submit" className="rp-send" disabled={state === 'sending'}>{state === 'sending' ? t('Sending…') : t('Send report')}</button>
                <button type="button" className="rp-link" onClick={() => setOpen(false)}>{t('Cancel')}</button>
            </div>
        </form>
    );
};

export default ReportForm;
