import { useEffect, useRef, useState } from 'react';
import { shareLink, type ShareState } from '../config/shareUrl';

/** How long the "copied" message stays. */
export const copyMessageMs = 2500;

/** For browsers without the async clipboard (or pages it is blocked on): select and copy. */
function legacyCopy(text: string): boolean {
  if (typeof document.execCommand !== 'function') return false;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.appendChild(field);
  field.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
  }
}

/**
 * A button in the neck card's heading that copies a link to the page as it is now: key, chord,
 * box, pattern, tempo, sound, and delay. A short message beside it says whether that worked.
 */
export function CopyLinkButton({ state }: { state: ShareState }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    const link = shareLink(state);
    let copied = false;
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
    } catch {
      copied = legacyCopy(link);
    }
    setStatus(copied ? 'copied' : 'failed');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus('idle'), copyMessageMs);
  };

  return (
    <div className="copy-link">
      <button
        type="button"
        className={`copy-link-button${status === 'copied' ? ' is-done' : ''}`}
        aria-label="Copy link"
        title="Copy link to this page as it is now"
        onClick={copy}
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {status === 'copied' ? (
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          ) : (
            <>
              <rect x="2.5" y="8.5" width="11" height="7" rx="3.5" />
              <rect x="10.5" y="8.5" width="11" height="7" rx="3.5" />
            </>
          )}
        </svg>
      </button>
      <span className={`copy-status${status === 'idle' ? '' : ' is-shown'}`} role="status">
        {status === 'copied' && 'Link copied'}
        {status === 'failed' && 'Couldn’t copy: the address bar has the link'}
      </span>
    </div>
  );
}
