'use client';

import {useState} from 'react';

export function QuizQuestionPicker({options, initial}: {options: Array<{id: string; label: string}>; initial: string[]}) {
  const [selected, setSelected] = useState(initial);
  const [search, setSearch] = useState('');
  const title = (id: string) => options.find(item => item.id === id)?.label ?? 'Question unavailable';
  function move(index: number, target: number) {
    setSelected(items => {
      const result = [...items];
      [result[index], result[target]] = [result[target], result[index]];
      return result;
    });
  }
  return <fieldset className="stack">
    <legend>Approved questions</legend>
    {selected.length > 0 && <ol>{selected.map((id, index) => <li key={id}>
      <input type="hidden" name="questionIds" value={id}/>
      <span>{title(id)}</span>
      <div className="quiz-desk-nav">
        <button type="button" className="secondary" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={`Move question ${index + 1} up`}>Up</button>
        <button type="button" className="secondary" disabled={index + 1 === selected.length} onClick={() => move(index, index + 1)} aria-label={`Move question ${index + 1} down`}>Down</button>
        <button type="button" className="secondary" onClick={() => setSelected(items => items.filter(item => item !== id))}
          aria-label={`Remove question ${index + 1}`}>Remove</button>
      </div>
    </li>)}</ol>}
    <label>Find approved questions<input type="search" value={search} onChange={event => setSearch(event.target.value)}/></label>
    <div className="quiz-desk-options">{options.filter(item => !selected.includes(item.id) &&
      item.label.toLocaleLowerCase().includes(search.toLocaleLowerCase())).slice(0, 25).map(item =>
      <button type="button" className="secondary" key={item.id} disabled={selected.length >= 50}
        onClick={() => setSelected(items => [...items, item.id])}>{item.label}</button>)}</div>
  </fieldset>;
}
