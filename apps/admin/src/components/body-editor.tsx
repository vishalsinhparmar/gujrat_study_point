'use client';

import {useRef, useState} from 'react';
import {EditorialBody, editorialUrl} from '@gsp/ui';

const formats = [
  ['Bold', 'B', '**', '**', 'bold text'],
  ['Italic', 'I', '*', '*', 'italic text'],
  ['Underline', 'U', '++', '++', 'underlined text'],
  ['Section heading', 'H2', '## ', '', 'Section heading'],
  ['Subheading', 'H3', '### ', '', 'Subheading'],
  ['Bullet list', '• List', '- ', '', 'List item'],
  ['Numbered list', '1. List', '1. ', '', 'List item'],
  ['Note', 'Note', '> **Note:** ', '', 'Important information']
] as const;

export function BodyEditor({locale, value, initialFormat, error, formatError, imageUploadUrl}: {
  locale: 'gu' | 'en'; value: string; initialFormat: string; error?: string; formatError?: string;
  imageUploadUrl?: string;
}) {
  const id = `${locale}-body`;
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [format, setFormat] = useState(initialFormat === 'Markdown' ? 'Markdown' : 'Plain text');
  const [preview, setPreview] = useState<string | null>(null);
  const [media, setMedia] = useState<'link' | 'image' | null>(null);
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [message, setMessage] = useState('');
  const photo = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  function replace(build: (selected: string) => string, selection: 'select' | 'end' = 'select') {
    const field = textarea.current;
    if (!field) return;
    const {selectionStart: start, selectionEnd: end} = field;
    const replacement = build(field.value.slice(start, end));
    if (field.value.length - (end - start) + replacement.length > field.maxLength) {
      setMessage('This change would exceed the 30,000-character body limit.');
      return;
    }
    field.setRangeText(replacement, start, end, selection);
    field.focus();
    setFormat('Markdown');
    setPreview(null);
    setMedia(null);
    setMessage('');
  }

  function insertMedia() {
    const href = editorialUrl(url.trim(), media === 'image');
    const name = label.trim().replace(/[\\\[\]]/g, '');
    if (!href || !name) {
      setMessage(media === 'image' ? 'Enter an HTTPS address and image description.' : 'Enter a label and an HTTPS or site-relative address.');
      return;
    }
    const destination = href.replaceAll('(', '%28').replaceAll(')', '%29');
    replace(() => media === 'image' ? `\n\n![${name}](${destination})\n\n` : `[${name}](${destination})`, 'end');
  }

  async function uploadImage() {
    const file = photo.current?.files?.[0];
    const description = label.trim().replace(/[\\\[\]]/g, '');
    if (!imageUploadUrl || !file || !description) {
      setMessage('Choose an image file and enter an image description.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setMessage('Choose an image up to 8 MB.');
      return;
    }
    const data = new FormData();
    data.set('file', file);
    setUploading(true);
    setMessage('');
    try {
      const response = await fetch(imageUploadUrl, {method: 'POST', body: data});
      if (!response.ok) {
        setMessage(response.status === 415 ? 'Choose a valid JPEG, PNG or WebP image.' :
          response.status === 413 ? 'Choose a non-empty image up to 8 MB.' :
          response.status === 403 ? 'Your session or editing access changed. Reopen the draft and try again.' :
          'Upload is temporarily unavailable. Your body text is still in the editor.');
        return;
      }
      const {path} = await response.json() as {path: string};
      replace(() => `\n\n![${description}](${path})\n\n`, 'end');
    } catch {
      setMessage('Upload failed. Check your connection and try again.');
    } finally { setUploading(false); }
  }

  return <div className="editor-field">
    <label htmlFor={id}>Body</label>
    <p id={`${id}-hint`} className="muted editor-hint">Select text, then choose a formatting button. Use Preview to see how it will appear on the website.</p>
    <div className="formatting-bar" role="group" aria-label={`Formatting options for ${locale === 'gu' ? 'Gujarati' : 'English'} body`}>
      {formats.map(([name, button, before, after, placeholder], index) => <button key={name} type="button" className="secondary"
        aria-label={name} title={name} onClick={() => replace((selected) => {
          const content = selected || placeholder;
          return index < 3 ? `${before}${content}${after}` :
            `\n\n${content.split('\n').map((line, position) => `${index === 6 ? `${position + 1}. ` : before}${line}`).join('\n')}\n\n`;
        })}>{button}</button>)}
      <button type="button" className="secondary" onClick={() => replace(() => '\n\n| Heading | Heading |\n| --- | --- |\n| Value | Value |\n\n')}>Table</button>
      {(['link', 'image'] as const).map((type) => <button key={type} type="button" className="secondary" aria-expanded={media === type}
        onClick={() => {
          const field = textarea.current;
          setLabel(field?.value.slice(field.selectionStart, field.selectionEnd) ?? '');
          setUrl('');
          setMedia(media === type ? null : type);
        }}>{type === 'link' ? 'Link / PDF' : 'Image'}</button>)}
      <button type="button" className="secondary" aria-expanded={preview !== null}
        onClick={() => setPreview(preview === null ? textarea.current?.value ?? '' : null)}>Preview</button>
    </div>
    {media && <div className="formatting-panel">
      <label>{media === 'image' ? 'Image description' : 'Link text'}<input value={label} onChange={(event) => setLabel(event.target.value)}/></label>
      <label>Address<input value={url} onChange={(event) => setUrl(event.target.value)}/></label>
      <button type="button" onClick={insertMedia}>Insert {media}</button>
      {media === 'image' && (imageUploadUrl ? <>
        <label>Image file<input ref={photo} type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading}/></label>
        <button type="button" disabled={uploading} onClick={uploadImage}>{uploading ? 'Uploading…' : 'Upload and insert image'}</button>
      </> : <p className="muted editor-hint">To upload from your device, first save a draft and reopen its editor.</p>)}
    </div>}
    {message && <p role="status" className="field-error">{message}</p>}
    <textarea id={id} name={id} ref={textarea} defaultValue={value} lang={locale} rows={9} maxLength={30_000} readOnly={uploading}
      onChange={(event) => { if (preview !== null) setPreview(event.target.value); }}
      aria-invalid={error ? true : undefined} aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}/>
    {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
    <label htmlFor={`${id}-format`}>Body format</label>
    <select id={`${id}-format`} name={`${id}-format`} value={format} onChange={(event) => setFormat(event.target.value)}>
      <option>Plain text</option><option>Markdown</option>
    </select>
    {formatError && <p className="field-error">{formatError}</p>}
    {preview !== null && <div className="preview" lang={locale} aria-label="Body preview">
      <EditorialBody paragraphs={format === 'Markdown' ? [preview] : preview.split(/\n\s*\n/)} markdown={format === 'Markdown'}
        tocLabel={locale === 'gu' ? 'આ લેખમાં' : 'In this article'}/>
    </div>}
  </div>;
}
