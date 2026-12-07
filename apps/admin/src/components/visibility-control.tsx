import {setVisibility} from '@/lib/editorial-actions';

export function VisibilityControl({id, version, action, destination}: {
  id: string; version: number; action: 'activate' | 'deactivate'; destination: string;
}) {
  return <form action={setVisibility.bind(null, id, destination)}>
    <input type="hidden" name="version" value={version}/>
    <button className="secondary" type="submit" name="visibility" value={action}>
      {action === 'activate' ? 'Activate' : 'Deactivate'}
    </button>
  </form>;
}
