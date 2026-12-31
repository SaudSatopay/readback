'use client'
import { edit } from '@/lib/app'
import type { Task } from '@/lib/brief'
import type { Tasks } from '@/lib/session'

export function Checklist({ tasks }: { tasks: Task[] }) {
  const update = (next: (t: Tasks) => Partial<Tasks>) => edit(s => ({ tasks: { ...s.tasks, ...next(s.tasks) } }))
  const mine = (id: string) => id.startsWith('mine-')
  const change = (id: string, next: Partial<Task>) => update(t => (mine(id)
    ? { added: t.added.map(x => (x.id === id ? { ...x, ...next } : x)) }
    : { ...(next.done !== undefined && { done: { ...t.done, [id]: next.done } }), ...(next.text !== undefined && { text: { ...t.text, [id]: next.text } }) }))
  const remove = (id: string) => update(t => (mine(id) ? { added: t.added.filter(x => x.id !== id) } : { removed: [...t.removed, id] }))
  return (
    <details className="more checklist">
      <summary>Checklist{tasks.length > 0 && ` (${tasks.length})`}</summary>
      {!tasks.length && <p>Nothing yet. The client hasn’t confirmed anything to build.</p>}
      <ul>
        {tasks.map(t => (
          <li key={t.id}>
            <input type="checkbox" checked={t.done} aria-label={t.text || 'New item'} onChange={e => change(t.id, { done: e.target.checked })} />
            <textarea rows={Math.max(1, Math.ceil(t.text.length / 60))} value={t.text} aria-label="Checklist item" onChange={e => change(t.id, { text: e.target.value })} />
            <button type="button" className="remove" aria-label={`Remove ${t.text || 'this item'}`} onClick={() => remove(t.id)}>×</button>
          </li>
        ))}
      </ul>
      <button type="button" className="link" onClick={() => update(t => ({ added: [...t.added, { id: `mine-${Date.now()}`, text: '', done: false }] }))}>Add an item</button>
    </details>
  )
}
