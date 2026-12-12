'use client';

import {useState} from 'react';
import {EditorialImage, inlineImagePath} from '@gsp/ui';

export function FeaturedImageField({id, value, alt, error, uploadUrl, creating}: {
  id: string; value: string; alt: string; error?: string; uploadUrl?: string; creating: boolean;
}) {
  const [source, setSource] = useState(value);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const managed = inlineImagePath.test(source);

  async function upload(file: File) {
    if (!uploadUrl || uploading) return;
    if (!file.size || file.size > 8 * 1024 * 1024) {
      setMessage('Choose a non-empty image up to 8 MB.');
      return;
    }
    const data = new FormData();
    data.set('file', file);
    setUploading(true);
    setMessage('');
    try {
      const response = await fetch(uploadUrl, {method: 'POST', body: data});
      if (!response.ok) {
        setMessage(response.status === 415 ? 'Choose a valid JPEG, PNG or WebP image.' :
          response.status === 413 ? 'Choose a non-empty image up to 8 MB.' :
          response.status === 403 ? 'Your session or editing access changed. Reopen the editor and try again.' :
          'Image storage is temporarily unavailable. Try again.');
        return;
      }
      const result: {path?: string} = await response.json();
      if (!result.path || !inlineImagePath.test(result.path)) {
        setMessage('The upload returned an invalid image reference. Try again.');
        return;
      }
      setSource(result.path);
      setMessage('Image uploaded. Add alternative text and save the content to use this cover.');
    } catch {
      setMessage('Upload failed. Check your connection and try again.');
    } finally {
      setUploading(false);
    }
  }

  return <div className="editor-field" data-cover-uploading={uploading || undefined}>
    <label htmlFor={id}>Featured image URL</label>
    <input id={id} name={id} type="text" inputMode="url" maxLength={2048} value={source}
      onChange={event => setSource(event.target.value)} readOnly={uploading}
      aria-invalid={error ? true : undefined} aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}/>
    <p className="muted editor-hint" id={`${id}-hint`}>{uploadUrl ?
      'Upload from your device or paste an HTTPS image URL. This cover is used on the homepage, catalog and article.' :
      creating ? 'Save this draft first to upload a cover from your device. You can also paste an HTTPS image URL here.' :
        'Device uploads are unavailable while media storage is unconfigured. You can paste an HTTPS image URL here.'}</p>
    {uploadUrl && <>
      <label htmlFor={`${id}-file`}>Upload featured image from device</label>
      <input id={`${id}-file`} type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading}
        aria-describedby={`${id}-status`}
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void upload(file);
        }}/>
    </>}
    <p className="muted editor-hint" id={`${id}-status`} role="status">{uploading ? 'Uploading featured image…' : message}</p>
    {managed && <EditorialImage src={source} alt={alt || 'Selected featured image'}/>}
    {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
  </div>;
}
