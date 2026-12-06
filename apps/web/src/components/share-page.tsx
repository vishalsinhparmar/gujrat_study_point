'use client';

import {useState} from 'react';

export function SharePage({label, copied, failed}: {label: string; copied: string; failed: string}) {
  const [feedback, setFeedback] = useState('');

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setFeedback(copied);
    } catch {
      setFeedback(failed);
    }
  }

  return (
    <div className="public-share">
      <button type="button" className="public-button" onClick={copyLink}>{label}</button>
      <span role="status">{feedback}</span>
    </div>
  );
}
