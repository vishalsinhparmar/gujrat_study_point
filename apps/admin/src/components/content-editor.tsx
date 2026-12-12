'use client';

import {useActionState, useEffect, useRef, useState} from 'react';
import {BodyEditor} from './body-editor';
import {FeaturedImageField} from './featured-image-field';
import type {ContentKind} from '@gsp/database';
import {contentTypes, kindOptions, textFields, type EditorState, type EditorValues, type TaxonomyOption} from '@/lib/content-fields';

const initialState: EditorState = {attempt: 0, errors: {}};

function Field({id, label, values, errors, rows, type = 'text', size = 250, hint, options, lang}: {
  id: string; label: string; values: EditorValues; errors: EditorState['errors'];
  rows?: number; type?: string; size?: number; hint?: string; options?: readonly string[]; lang?: string;
}) {
  const shared = {
    id, name: id, lang, defaultValue: values[id] ?? '',
    'aria-invalid': errors[id] ? true : undefined,
    'aria-describedby': [hint && `${id}-hint`, errors[id] && `${id}-error`].filter(Boolean).join(' ') || undefined
  };
  return <div className="editor-field">
    <label htmlFor={id}>{label}</label>
    {hint && <p className="muted editor-hint" id={`${id}-hint`}>{hint}</p>}
    {options ? <select {...shared}>
      <option value="">Select {label.toLowerCase()}</option>
      {options.map((option) => <option key={option}>{option}</option>)}
    </select> : rows ? <textarea {...shared} rows={rows} maxLength={size}/>
      : <input {...shared} type={type} maxLength={size} min={type === 'number' ? 1 : undefined}/>}
    {errors[id] && <p className="field-error" id={`${id}-error`}>{errors[id]}</p>}
  </div>;
}

function Translation({locale, kind, values, errors, imageUploadUrl, creating}: {
  locale: 'gu' | 'en'; kind: ContentKind; values: EditorValues; errors: EditorState['errors'];
  imageUploadUrl?: string;
  creating: boolean;
}) {
  const slugId = `${locale}-slug`;
  const titleId = `${locale}-title`;
  const [slug, setSlug] = useState(values[slugId] ?? '');
  function suggestSlug() {
    const input = document.getElementById(titleId);
    if (!(input instanceof HTMLInputElement)) return;
    setSlug(input.value.normalize('NFC').toLowerCase().trim()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').slice(0, 160).replace(/^-+|-+$/g, ''));
  }
  return <fieldset>
    <legend>{locale === 'gu' ? 'Gujarati · ગુજરાતી' : 'English'}</legend>
    {textFields.map(({id, label, size, rows}) => {
      const key = `${locale}-${id}`;
      if (id === 'body') return <BodyEditor key={id} locale={locale} value={values[key] ?? ''}
        initialFormat={values[`${key}-format`] ?? ''} error={errors[key]} formatError={errors[`${key}-format`]} imageUploadUrl={imageUploadUrl}/>;
      if (id !== 'slug') return <Field key={id} id={key} label={label} values={values} errors={errors} size={size} rows={rows}
        lang={locale}/>;
      return <div key={id} className="editor-field">
        <label htmlFor={slugId}>URL slug</label>
        <p className="muted editor-hint" id={`${slugId}-hint`}>Use words separated by hyphens. Keep published slugs stable when possible.</p>
        <div className="editor-with-button">
          <input id={slugId} name={slugId} lang={locale} value={slug} onChange={(event) => setSlug(event.target.value)}
            maxLength={160} aria-invalid={errors[slugId] ? true : undefined}
            aria-describedby={`${slugId}-hint${errors[slugId] ? ` ${slugId}-error` : ''}`}/>
          <button className="secondary" type="button" onClick={suggestSlug}>Use title</button>
        </div>
        {errors[slugId] && <p className="field-error" id={`${slugId}-error`}>{errors[slugId]}</p>}
      </div>;
    })}
    {kind !== 'ARTICLE' && <Field id={`${locale}-byline`} label="Public byline" values={values} errors={errors} lang={locale}/>}
    <FeaturedImageField id={`${locale}-cover-url`} value={values[`${locale}-cover-url`] ?? ''}
      alt={values[`${locale}-cover-alt`] ?? ''} error={errors[`${locale}-cover-url`]}
      uploadUrl={imageUploadUrl} creating={creating}/>
    <Field id={`${locale}-cover-alt`} label="Featured image alternative text" values={values} errors={errors} lang={locale}/>
    <Field id={`${locale}-cover-caption`} label="Featured image caption" values={values} errors={errors} lang={locale}/>
    <div className="editor-field">
      <label htmlFor={`${locale}-cover-fit`}>Featured image fit</label>
      <select id={`${locale}-cover-fit`} name={`${locale}-cover-fit`}
        defaultValue={values[`${locale}-cover-fit`] ?? 'contain'}
        aria-invalid={errors[`${locale}-cover-fit`] ? true : undefined}
        aria-describedby={`${locale}-cover-fit-hint${errors[`${locale}-cover-fit`] ? ` ${locale}-cover-fit-error` : ''}`}>
        <option value="contain">Show the whole image</option>
        <option value="cover">Fill the frame (crop photo edges)</option>
      </select>
      <p className="muted editor-hint" id={`${locale}-cover-fit-hint`}>Show the whole image for logos, notices and artwork with text.</p>
      {errors[`${locale}-cover-fit`] && <p className="field-error" id={`${locale}-cover-fit-error`}>{errors[`${locale}-cover-fit`]}</p>}
    </div>
    {contentTypes[kind].localized.map((spec) => <Field key={spec.id} id={`${locale}-detail-${spec.id}`}
      label={spec.label} values={values} errors={errors} lang={locale} size={spec.type === 'textarea' ? 1500 : 250}
      rows={spec.type === 'textarea' ? 3 : undefined} hint={spec.required ? 'Required before review.' : undefined}/>)}
  </fieldset>;
}

function Picker({id, label, options, values, error}: {
  id: 'categories' | 'tags'; label: string; options: TaxonomyOption[]; values: EditorValues; error?: string;
}) {
  const [term, setTerm] = useState('');
  const query = term.trim().toLowerCase();
  const selected = (values[id] ?? '').split(',').map((value) => value.trim());
  const matches = (option: TaxonomyOption) => `${option.label} ${option.slug}`.toLowerCase().includes(query);
  return <fieldset id={id} aria-describedby={error ? `${id}-error` : undefined}>
    <legend>{label}</legend>
    {options.length ? <>
      <label htmlFor={`${id}-search`}>Find {label.toLowerCase()}</label>
      <input id={`${id}-search`} type="search" value={term} onChange={(event) => setTerm(event.target.value)}/>
      {!options.some(matches) && <p className="muted">No matches.</p>}
      <div className="editor-options">
        {options.map((option) => <label className="editor-option" hidden={!matches(option)} key={option.slug}>
          <input type="checkbox" name={id} value={option.slug} defaultChecked={selected.includes(option.slug)}/>
          <span>{option.label}</span>
        </label>)}
      </div>
    </> : <p className="muted">No entries are available. <a href="/taxonomy">Open categories and tags</a>.</p>}
    {error && <p id={`${id}-error`} className="field-error">{error}</p>}
  </fieldset>;
}

function FormFields({initialKind, allowKind, values, errors, options, imageUploadUrl}: {
  initialKind: ContentKind; allowKind: boolean; values: EditorValues; errors: EditorState['errors'];
  imageUploadUrl?: string;
  options: {categories: TaxonomyOption[]; tags: TaxonomyOption[]};
}) {
  const [kind, setKind] = useState(kindOptions.find((value) => value === values.kind) ?? initialKind);
  const [sourceRows, setSourceRows] = useState(() => {
    const existing = Array.from({length: 10}, (_, index) => index)
      .filter((index) => values[`source-${index}-url`] || values[`source-${index}-date`] ||
        errors[`source-${index}-url`] || errors[`source-${index}-date`]);
    return existing.length ? existing : [0];
  });
  function addSource() {
    const next = Array.from({length: 10}, (_, index) => index).find((index) => !sourceRows.includes(index));
    if (next !== undefined) setSourceRows([...sourceRows, next]);
  }
  return <>
    {allowKind ? <div className="editor-field">
      <label htmlFor="kind">Content type</label>
      <select id="kind" name="kind" value={kind} onChange={(event) => setKind(event.target.value as ContentKind)}>
        {kindOptions.map((option) => <option value={option} key={option}>{contentTypes[option].label}</option>)}
      </select>
      <p className="muted editor-hint">The content type determines the public section and available fields. Categories and tags are optional labels.</p>
    </div> : <input type="hidden" name="kind" value={kind}/>}
    <div className="translation-grid">
      <Translation locale="gu" kind={kind} values={values} errors={errors} imageUploadUrl={imageUploadUrl} creating={allowKind}/>
      <Translation locale="en" kind={kind} values={values} errors={errors} imageUploadUrl={imageUploadUrl} creating={allowKind}/>
    </div>
    {(contentTypes[kind].shared.length > 0 || kind === 'JOB' || kind === 'EXAM') && <fieldset key={kind}>
      <legend>{contentTypes[kind].label} details</legend>
      <div className="translation-grid">
        {contentTypes[kind].shared.map((spec) => <Field id={`detail-${spec.id}`} label={spec.label} key={spec.id}
          type={spec.type} options={spec.options} values={values} errors={errors} size={spec.type === 'url' ? 2048 : 250}
          hint={spec.required ? 'Required before review.' : undefined}/>)}
        {kind === 'JOB' && <>
          <Field id="vacancies" label="Vacancies" type="number" values={values} errors={errors}/>
          <Field id="opens-at" label="Applications open (UTC)" type="datetime-local" values={values} errors={errors}/>
          <Field id="deadline" label="Application deadline (UTC)" type="datetime-local" values={values} errors={errors} hint="Required before review."/>
          <Field id="notification-url" label="Official notification URL" type="url" values={values} errors={errors} size={2048}/>
          <Field id="application-url" label="Official application URL" type="url" values={values} errors={errors} size={2048}/>
        </>}
        {kind === 'EXAM' && <Field id="exam-at" label="Exam time (UTC)" type="datetime-local" values={values} errors={errors}/>}
      </div>
    </fieldset>}
    <div className="translation-grid">
      <Picker id="categories" label="Categories" options={options.categories} values={values} error={errors.categories}/>
      <Picker id="tags" label="Tags" options={options.tags} values={values} error={errors.tags}/>
    </div>
    <fieldset>
      <legend>Official references</legend>
      <p className="muted editor-hint">Recruitment, exams, results and schemes need a dated official source before review. Add up to ten links.</p>
      {sourceRows.map((index) => <div className="editor-source" key={index}>
        <Field id={`source-${index}-url`} label={`Official source ${index + 1} URL`} type="url" size={2048} values={values} errors={errors}/>
        <Field id={`source-${index}-date`} label="Verified on (UTC)" type="date" values={values} errors={errors}/>
        <Field id={`source-${index}-title`} label="Public source title (optional)" values={values} errors={errors}/>
      </div>)}
      {sourceRows.length < 10 && <button className="secondary" type="button" onClick={addSource}>Add another source</button>}
    </fieldset>
  </>;
}

export function ContentEditor({action, kind, initialValues = {}, options, creating = false, published = false, scheduled = false, imageUploadUrl}: {
  action: (state: EditorState, data: FormData) => Promise<EditorState>;
  kind: ContentKind; initialValues?: EditorValues; creating?: boolean;
  published?: boolean; scheduled?: boolean; imageUploadUrl?: string;
  options: {categories: TaxonomyOption[]; tags: TaxonomyOption[]};
}) {
  const [state, submit, pending] = useActionState(action, initialState);
  const alert = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.attempt) alert.current?.focus();
  }, [state.attempt]);
  const values = state.values ?? initialValues;
  const errors = Object.entries(state.errors);
  return <form noValidate action={submit} className="stack" onSubmit={event => {
    if (event.currentTarget.querySelector('[data-cover-uploading]')) event.preventDefault();
  }}>
    {errors.length > 0 && <div ref={alert} tabIndex={-1} className="notice error" role="alert">
      <strong>Review the highlighted fields. Your entries are still in the form.</strong>
      <ul>{errors.map(([key, message]) => <li key={key}>{key === '_form' ? message : <a href={`#${key}`}>{message}</a>}</li>)}</ul>
    </div>}
    <p className="muted editor-hint">Complete the title, slug, summary and body in at least one language to save a draft. The second translation can be added later.</p>
    <input type="hidden" name="version" value={values.version ?? ''}/>
    {scheduled && <Field id="publication-time" label="Scheduled publication time (UTC)" type="datetime-local" values={values} errors={state.errors}/>}
    <FormFields key={state.attempt} initialKind={kind} allowKind={creating} values={values} errors={state.errors} options={options} imageUploadUrl={imageUploadUrl}/>
    <button type="submit" disabled={pending}>{pending ? 'Saving…' : creating ? 'Create draft' :
      scheduled ? 'Save scheduled changes' : published ? 'Update public article' : 'Save draft'}</button>
  </form>;
}
