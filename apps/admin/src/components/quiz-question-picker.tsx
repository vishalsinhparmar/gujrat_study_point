'use client';

import {useState} from 'react';

type Option = {id: string; gu: string; en: string; topicId: string};
const pageSize = 10;
const questionLimit = 50;

function QuestionText({item}: {item: Option | undefined}) {
  if (!item) return <span>Question unavailable</span>;
  return <span className="quiz-picker-text">
    {item.gu && <strong lang="gu">{item.gu}</strong>}
    {item.en && <span className="meta" lang="en">{item.en}</span>}
  </span>;
}

export function QuizQuestionPicker({options, initial, topics}: {
  options: Option[]; initial: string[]; topics: Array<{id: string; label: string}>;
}) {
  const [selected, setSelected] = useState(initial);
  const [search, setSearch] = useState('');
  const [topic, setTopic] = useState('');
  const [requestedPage, setPage] = useState(1);
  const selectedIds = new Set(selected);
  const byId = new Map(options.map(item => [item.id, item]));
  const term = search.trim().toLocaleLowerCase();
  const available = options.filter(item => !selectedIds.has(item.id) && (!topic || item.topicId === topic) &&
    (item.gu.toLocaleLowerCase().includes(term) || item.en.toLocaleLowerCase().includes(term)));
  const pages = Math.max(1, Math.ceil(available.length / pageSize));
  const page = Math.min(requestedPage, pages);
  function move(index: number, target: number) {
    setSelected(items => {
      const result = [...items];
      [result[index], result[target]] = [result[target], result[index]];
      return result;
    });
  }
  return <fieldset className="stack">
    <legend>Approved questions</legend>
    <p className="meta" role="status">{selected.length} of {questionLimit} questions selected</p>
    {selected.length > 0 && <ol className="quiz-picker-list quiz-picker-selected">{selected.map((id, index) => <li key={id}>
      <input type="hidden" name="questionIds" value={id}/>
      <span className="quiz-picker-text"><span className="meta">Question {index + 1}</span><QuestionText item={byId.get(id)}/></span>
      <div className="quiz-desk-actions">
        <button type="button" className="secondary" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={`Move question ${index + 1} up`}>Up</button>
        <button type="button" className="secondary" disabled={index + 1 === selected.length} onClick={() => move(index, index + 1)} aria-label={`Move question ${index + 1} down`}>Down</button>
        <button type="button" className="secondary" onClick={() => setSelected(items => items.filter(item => item !== id))}
          aria-label={`Remove question ${index + 1}`}>Remove</button>
      </div>
    </li>)}</ol>}
    <div className="quiz-bank-filters">
      <label>Find approved questions<input type="search" placeholder="Search in Gujarati or English" value={search}
        onChange={event => {setSearch(event.target.value); setPage(1);}}/></label>
      <label>Topic<select value={topic} onChange={event => {setTopic(event.target.value); setPage(1);}}>
        <option value="">All topics</option>
        {topics.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select></label>
    </div>
    <p className="meta" role="status">{available.length} available {available.length === 1 ? 'question' : 'questions'}</p>
    {!available.length && <p>No available questions match this search or topic.</p>}
    {!!available.length && <ul className="quiz-picker-list">{available.slice((page - 1) * pageSize, page * pageSize).map(item =>
      <li key={item.id}>
        <QuestionText item={item}/>
        <button type="button" className="secondary" disabled={selected.length >= questionLimit}
          aria-label={`Add question: ${item.gu || item.en}`}
          onClick={() => {setPage(page); setSelected(items => items.length >= questionLimit || items.includes(item.id) ? items : [...items, item.id]);}}>＋ Add</button>
      </li>)}</ul>}
    {pages > 1 && <div className="quiz-desk-actions" aria-label="Available question pages">
      <button type="button" className="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page} of {pages}</span>
      <button type="button" className="secondary" disabled={page === pages} onClick={() => setPage(page + 1)}>Next</button>
    </div>}
  </fieldset>;
}
