import React, { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import Avatar from '../../components/Avatar.jsx';
import { resolveMediaUrl } from '../../lib/media';
import { useT } from '../../lib/i18n';
import { LANGUAGES } from '../../lib/profileOptions';
import { PROVIDER_TYPE_TAGS } from '../services/serviceOptions';
import { ACCOUNTS, POST_STATUS, decide, postFacts, postKind, postPath, when } from './adminShared';

// Court interpreters (Ministry of Justice) and businesses (AJPES), to check someone before approving
const INTERPRETER_REGISTER_URL = 'https://www.gov.si/podrocja/pravna-drzava-in-pravosodje/pravosodni-sistem/imenik-sodnih-tolmacev/';
const BUSINESS_REGISTER_URL = 'https://www.ajpes.si/prs/';

export function Tag({ of, labels }) {
    const t = useT();
    const { label, tone } = labels[of] || { label: of, tone: 'quiet' };
    return <span className={`ad-tag ad-tag--${tone}`}>{t(label)}</span>;
}

// Name, kind of account and email; the name opens the person's page here
export function PersonLine({ person }) {
    const t = useT();
    return (
        <div className="ad-person">
            <Avatar src={resolveMediaUrl(person.profile_picture)} name={person.fullname} size={36} />
            <div>
                <Link to={`/admin/people/${person.id}`} className="si-link">{person.fullname}</Link>
                {person.blocked && <span className="ad-tag ad-tag--bad">{t('Blocked')}</span>}
                <span className="si-muted">
                    {t(ACCOUNTS[person.role] || person.role)} · {person.email}{person.email_verified ? '' : ` (${t('not confirmed')})`}
                </span>
            </div>
        </div>
    );
}

// What a member wrote about themselves as a provider (or that they haven't yet)
export function ProviderFacts({ profile }) {
    const t = useT();
    if (!profile || !(profile.display_name || profile.headline || profile.about)) {
        return <p className="si-note">{t('They haven’t filled in their provider profile yet.')}</p>;
    }
    const languages = (profile.languages || []).map(l => t(LANGUAGES[l] || l)).join(', ');
    const kind = t(PROVIDER_TYPE_TAGS[profile.provider_type] || profile.provider_type);
    return (
        <div className="ad-post">
            <span className="ad-kind">{[kind, profile.city, languages].filter(Boolean).join(' · ')}</span>
            {profile.display_name && <strong>{profile.display_name}</strong>}
            {profile.headline && <span>{profile.headline}</span>}
            {profile.about && <p className="ad-text">{profile.about}</p>}
            {profile.provider_type !== 'individual' && (
                <span>
                    {t('Registration or tax number')}: <strong>{profile.registration_number || t('missing')}</strong>
                    {' · '}<a href={BUSINESS_REGISTER_URL} target="_blank" rel="noopener noreferrer" className="si-link">{t('Look it up in the business register')}</a>
                </span>
            )}
            {profile.website && <a href={profile.website} target="_blank" rel="noopener noreferrer nofollow" className="si-link">{profile.website}</a>}
        </div>
    );
}

// Buttons for a decision. Saying no first asks for a short reason.
//   yes: { label, done, run, disabled }    no: { label, title, hint, done, run(reason) }
// run resolves to an error message or ''; `done` is what the page says afterwards.
export function Decision({ yes, no, onDone }) {
    const t = useT();
    const id = useId();
    const [asking, setAsking] = useState(false);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const send = async (action) => {
        setBusy(true);
        setError('');
        const problem = await action.run(reason.trim());
        setBusy(false);
        if (problem) { setError(problem); return; }
        setAsking(false);
        setReason('');
        onDone(action.done);
    };

    return (
        <div className="ad-decision">
            {asking ? (
                <form className="ad-reason" onSubmit={(e) => { e.preventDefault(); send(no); }}>
                    <div className="si-field">
                        <label htmlFor={id}>{no.title}</label>
                        <small>{no.hint}</small>
                        <textarea id={id} rows={3} maxLength={300} autoFocus value={reason} onChange={e => setReason(e.target.value)} />
                    </div>
                    <div className="ad-buttons">
                        <button type="submit" className="si-btn si-btn--small si-btn--danger" disabled={busy || reason.trim().length < 3}>{no.label}</button>
                        <button type="button" className="si-linkbtn" onClick={() => { setAsking(false); setError(''); }}>{t('Cancel')}</button>
                    </div>
                </form>
            ) : (
                <div className="ad-buttons">
                    {yes && <button type="button" className="si-btn si-btn--small" disabled={busy || yes.disabled} onClick={() => send(yes)}>{yes.label}</button>}
                    {no && <button type="button" className="si-btn si-btn--small si-btn--quiet" disabled={busy} onClick={() => setAsking(true)}>{no.label}</button>}
                </div>
            )}
            {error && <p className="si-error" role="alert">{error}</p>}
        </div>
    );
}

// A member's request to rent out places or offer services; an earlier answer can be changed
export function UseDecision({ person, use, status, onDone }) {
    const t = useT();
    const name = person.fullname;
    const url = `/api/admin/people/${person.id}/uses/${use}`;
    return (
        <Decision
            onDone={onDone}
            yes={status !== 'approved' && {
                label: t('Approve'),
                done: t('{name} is approved.', { name }),
                run: () => decide(url, { decision: 'approve' }),
            }}
            no={status !== 'rejected' && {
                label: status === 'approved' ? t('Take approval back') : t('Reject'),
                title: t('Why not?'),
                hint: t('{name} sees this text.', { name }),
                done: t('{name} isn’t approved.', { name }),
                run: (reason) => decide(url, { decision: 'reject', reason }),
            }}
        />
    );
}

// What can be done with a post, by its status: waiting → approve or reject,
// visible → remove, rejected or removed by mistake → put it live after all.
// `needs` says what must happen first (approvalNeeds in server/lib/adminRules.js).
export function PostDecision({ post, needs = [], onDone }) {
    const t = useT();
    const [checked, setChecked] = useState(false);
    const url = `/api/admin/posts/${post.id}/decision`;
    const { title } = post;
    const waiting = post.status === 'waiting';
    const off = post.status === 'rejected' || post.status === 'removed';
    const person = needs.includes('person');
    const badge = needs.includes('badge');

    return (
        <>
            {(waiting || off) && person && <p className="si-note">{t('Its owner isn’t approved for this yet. Decide about the person first.')}</p>}
            {(waiting || off) && badge && (
                <label className="si-check">
                    <input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />
                    <span>{t('I found this person in the register of court interpreters, for these languages.')} <a href={INTERPRETER_REGISTER_URL} target="_blank" rel="noopener noreferrer">{t('The register')}</a></span>
                </label>
            )}
            <Decision
                onDone={onDone}
                yes={(waiting || off) && {
                    label: waiting ? t('Approve') : t('Put it live'),
                    disabled: person || (badge && !checked),
                    done: t('“{title}” is live.', { title }),
                    run: () => decide(url, { decision: 'approve', ...(badge ? { badge: 'court_interpreter' } : {}) }),
                }}
                no={!off && {
                    label: waiting ? t('Reject') : t('Remove post'),
                    title: waiting ? t('Why not?') : t('Why are you removing it?'),
                    hint: t('The owner sees this text.'),
                    done: waiting ? t('“{title}” was rejected.', { title }) : t('“{title}” was removed.', { title }),
                    run: (reason) => decide(url, { decision: waiting ? 'reject' : 'remove', reason }),
                }}
            />
        </>
    );
}

export function BlockDecision({ person, onDone }) {
    const t = useT();
    const name = person.fullname;
    const url = `/api/admin/people/${person.id}`;
    if (person.role === 'admin') return null;
    if (person.blocked) {
        return <Decision onDone={onDone} yes={{ label: t('Unblock'), done: t('{name} can use the site again.', { name }), run: () => decide(`${url}/unblock`) }} />;
    }
    return (
        <Decision onDone={onDone} no={{
            label: t('Block person'),
            title: t('Why are you blocking {name}?', { name }),
            hint: t('They’re logged out and their posts are hidden until you unblock them. Only admins see this text.'),
            done: t('{name} is blocked.', { name }),
            run: (reason) => decide(`${url}/block`, { reason }),
        }} />
    );
}

// A whole post, so there's no need to open it to decide
export function PostSummary({ post }) {
    const t = useT();
    return (
        <div className="ad-post">
            <span className="ad-kind">{postKind(post, t)}</span>
            <div className="ad-title">
                <Link to={postPath(post)}>{post.title}</Link>
                {post.status !== 'waiting' && <Tag of={post.status} labels={POST_STATUS} />}
            </div>
            <span>{postFacts(post, t)}</span>
            {post.description && <p className="ad-text">{post.description}</p>}
            {post.photos.length > 0 && (
                <ul className="ad-photos">
                    {post.photos.map((url, i) => (
                        <li key={url}>
                            <a href={resolveMediaUrl(url)} target="_blank" rel="noopener noreferrer">
                                <img src={resolveMediaUrl(url)} alt={t('Photo {n}', { n: i + 1 })} loading="lazy" />
                            </a>
                        </li>
                    ))}
                </ul>
            )}
            <span className="si-muted">{t('Posted: {when}', { when: when(post.created_at, t) })}</span>
        </div>
    );
}

export function Pager({ page, pages, onPage }) {
    const t = useT();
    if (pages <= 1) return null;
    return (
        <nav className="ad-pager" aria-label={t('Pages')}>
            <button type="button" className="si-btn si-btn--quiet si-btn--small" disabled={page <= 1} onClick={() => onPage(page - 1)}>{t('Previous')}</button>
            <span>{t('Page {page} of {pages}', { page, pages })}</span>
            <button type="button" className="si-btn si-btn--quiet si-btn--small" disabled={page >= pages} onClick={() => onPage(page + 1)}>{t('Next')}</button>
        </nav>
    );
}
