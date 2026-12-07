import Link from 'next/link';
import {ContentEditor} from '@/components/content-editor';
import {kindOptions} from '@/lib/content-fields';
import {editorOptions} from '@/lib/editor-options';
import {createItem} from '@/lib/editorial-actions';
import {requireUser} from '@/lib/session';

export default async function NewContent({searchParams}: {searchParams: Promise<{kind?: string}>}) {
  await requireUser();
  const {kind: requested} = await searchParams;
  const kind = kindOptions.find((value) => value === requested) ?? 'ARTICLE';
  return <>
    <nav aria-label="Breadcrumb"><Link href="/">Content</Link> / New content</nav>
    <h1>New content</h1>
    <ContentEditor action={createItem} kind={kind} options={await editorOptions()} creating/>
  </>;
}
