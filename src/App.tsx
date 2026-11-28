import { useEffect, useState } from 'react'
import './App.css'

// ---------- 1. TYPES: describe the shape of our data ----------
type Level = 'High' | 'Medium' | 'Low'
type Priority = 'P1' | 'P2' | 'P3' | 'P4'
type Status = 'New' | 'In Progress' | 'On Hold' | 'Resolved' | 'Closed'
type Category = 'Hardware' | 'Software' | 'Network' | 'Access'
type Group = 'Service Desk' | 'Network Support' | 'Desktop Support'

interface Note {
  text: string
  at: string
}

interface Ticket {
  id: string
  title: string
  description: string
  caller: string
  category: Category
  impact: Level
  urgency: Level
  priority: Priority
  group: Group
  status: Status
  createdAt: string
  slaDue: string
  resolution: string
  notes: Note[]
}

// ---------- 2. CONSTANTS: lists used by dropdowns and rules ----------
const LEVELS: Level[] = ['High', 'Medium', 'Low']
const CATEGORIES: Category[] = ['Hardware', 'Software', 'Network', 'Access']
const GROUPS: Group[] = ['Service Desk', 'Network Support', 'Desktop Support']
const STATUSES: Status[] = ['New', 'In Progress', 'On Hold', 'Resolved', 'Closed']
const PRIORITIES: Priority[] = ['P1', 'P2', 'P3', 'P4']

// ITIL priority matrix: Impact x Urgency = Priority
const MATRIX: Record<Level, Record<Level, Priority>> = {
  High: { High: 'P1', Medium: 'P2', Low: 'P3' },
  Medium: { High: 'P2', Medium: 'P3', Low: 'P4' },
  Low: { High: 'P3', Medium: 'P4', Low: 'P4' },
}

// SLA = how many hours we have to resolve a ticket of each priority
const SLA_HOURS: Record<Priority, number> = { P1: 4, P2: 8, P3: 24, P4: 72 }

const STORAGE_KEY = 'helpdesk-tickets'

// ---------- 3. HELPER FUNCTIONS ----------
function calcPriority(impact: Level, urgency: Level): Priority {
  return MATRIX[impact][urgency]
}

function calcSlaDue(priority: Priority, createdAt: Date): string {
  const due = createdAt.getTime() + SLA_HOURS[priority] * 60 * 60 * 1000
  return new Date(due).toISOString()
}

// A ticket is "breached" when the SLA time has passed and it is not yet resolved
function isBreached(ticket: Ticket, now: number): boolean {
  const finished = ticket.status === 'Resolved' || ticket.status === 'Closed'
  return !finished && new Date(ticket.slaDue).getTime() < now
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString()
}

function nextId(tickets: Ticket[]): string {
  const numbers = tickets.map((t) => Number(t.id.replace('INC', '')))
  const max = numbers.length > 0 ? Math.max(...numbers) : 1000
  return 'INC' + String(max + 1)
}

// ---------- 4. SAMPLE DATA (loaded the first time the app runs) ----------
interface Sample {
  title: string
  description: string
  caller: string
  category: Category
  impact: Level
  urgency: Level
  group: Group
  status: Status
  hoursAgo: number
}

const SAMPLES: Sample[] = [
  { title: 'Email server down for Finance team', description: 'Outlook cannot connect. 40 users affected.', caller: 'Ravi Kumar', category: 'Software', impact: 'High', urgency: 'High', group: 'Service Desk', status: 'In Progress', hoursAgo: 6 },
  { title: 'VPN not connecting from home', description: 'VPN client times out on login.', caller: 'Anita Rao', category: 'Network', impact: 'Medium', urgency: 'High', group: 'Network Support', status: 'New', hoursAgo: 2 },
  { title: 'Laptop battery drains quickly', description: 'Battery lasts only 30 minutes.', caller: 'Suresh Babu', category: 'Hardware', impact: 'Low', urgency: 'Medium', group: 'Desktop Support', status: 'New', hoursAgo: 10 },
  { title: 'Password reset request', description: 'User locked out of the domain account.', caller: 'Meena Iyer', category: 'Access', impact: 'Low', urgency: 'High', group: 'Service Desk', status: 'Resolved', hoursAgo: 5 },
  { title: 'Printer offline on 3rd floor', description: 'Shared printer shows offline.', caller: 'John Paul', category: 'Hardware', impact: 'Medium', urgency: 'Medium', group: 'Desktop Support', status: 'On Hold', hoursAgo: 30 },
  { title: 'Wi-Fi very slow in meeting room', description: 'Speed drops during video calls.', caller: 'Priya Nair', category: 'Network', impact: 'Medium', urgency: 'Low', group: 'Network Support', status: 'In Progress', hoursAgo: 20 },
  { title: 'Install Adobe Reader', description: 'Needs Adobe Reader for contracts.', caller: 'Kiran Reddy', category: 'Software', impact: 'Low', urgency: 'Low', group: 'Desktop Support', status: 'New', hoursAgo: 4 },
  { title: 'Cannot access shared drive', description: 'Access denied on the HR shared folder.', caller: 'Lakshmi Devi', category: 'Access', impact: 'High', urgency: 'Medium', group: 'Service Desk', status: 'New', hoursAgo: 9 },
]

function buildSampleTickets(): Ticket[] {
  return SAMPLES.map((s, index) => {
    const created = new Date(Date.now() - s.hoursAgo * 60 * 60 * 1000)
    const priority = calcPriority(s.impact, s.urgency)
    const done = s.status === 'Resolved'
    return {
      id: 'INC' + String(1001 + index),
      title: s.title,
      description: s.description,
      caller: s.caller,
      category: s.category,
      impact: s.impact,
      urgency: s.urgency,
      priority,
      group: s.group,
      status: s.status,
      createdAt: created.toISOString(),
      slaDue: calcSlaDue(priority, created),
      resolution: done ? 'Password reset and account unlocked.' : '',
      notes: [],
    }
  })
}

// Read tickets from the browser's localStorage, or use the samples
function loadTickets(): Ticket[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      const parsed: Ticket[] = JSON.parse(saved)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch {
    // if saved data is broken, fall back to the samples
  }
  return buildSampleTickets()
}

// ---------- 5. DASHBOARD COMPONENT ----------
function Dashboard({ tickets, now }: { tickets: Ticket[]; now: number }) {
  const breached = tickets.filter((t) => isBreached(t, now)).length
  const open = tickets.filter((t) => t.status !== 'Resolved' && t.status !== 'Closed').length
  const max = Math.max(1, tickets.length)

  return (
    <section className="card">
      <h2>Dashboard</h2>
      <div className="stats">
        <div className="stat">
          <span className="stat-number">{tickets.length}</span>
          <span>Total tickets</span>
        </div>
        <div className="stat">
          <span className="stat-number">{open}</span>
          <span>Open tickets</span>
        </div>
        <div className="stat breached-stat">
          <span className="stat-number">{breached}</span>
          <span>SLA breached</span>
        </div>
      </div>

      <h3>By priority</h3>
      {PRIORITIES.map((p) => {
        const count = tickets.filter((t) => t.priority === p).length
        return (
          <div className="bar-row" key={p}>
            <span className="bar-label">{p}</span>
            <div className="bar-track">
              <div className={'bar-fill ' + p} style={{ width: (count / max) * 100 + '%' }} />
            </div>
            <span className="bar-count">{count}</span>
          </div>
        )
      })}

      <h3>By status</h3>
      {STATUSES.map((s) => {
        const count = tickets.filter((t) => t.status === s).length
        return (
          <div className="bar-row" key={s}>
            <span className="bar-label wide">{s}</span>
            <div className="bar-track">
              <div className="bar-fill status" style={{ width: (count / max) * 100 + '%' }} />
            </div>
            <span className="bar-count">{count}</span>
          </div>
        )
      })}
    </section>
  )
}

// ---------- 6. TICKET FORM COMPONENT ----------
function TicketForm({ onAdd }: { onAdd: (ticket: Ticket) => void }) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [caller, setCaller] = useState('')
  const [category, setCategory] = useState<Category>('Software')
  const [impact, setImpact] = useState<Level>('Medium')
  const [urgency, setUrgency] = useState<Level>('Medium')
  const [group, setGroup] = useState<Group>('Service Desk')

  const priority = calcPriority(impact, urgency)

  function handleSubmit(e: { preventDefault: () => void }) {
    e.preventDefault()
    if (!title.trim() || !caller.trim()) return
    const created = new Date()
    const ticket: Ticket = {
      id: '',
      title: title.trim(),
      description: description.trim(),
      caller: caller.trim(),
      category,
      impact,
      urgency,
      priority,
      group,
      status: 'New',
      createdAt: created.toISOString(),
      slaDue: calcSlaDue(priority, created),
      resolution: '',
      notes: [],
    }
    onAdd(ticket)
    setTitle('')
    setDescription('')
    setCaller('')
  }

  return (
    <section className="card">
      <h2>Create ticket</h2>
      <form onSubmit={handleSubmit} className="form">
        <label>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Short summary of the issue" />
        </label>
        <label>
          Caller name
          <input value={caller} onChange={(e) => setCaller(e.target.value)} placeholder="Who is reporting it?" />
        </label>
        <label>
          Description
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
        </label>
        <div className="row">
          <label>
            Category
            <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>
            Assignment group
            <select value={group} onChange={(e) => setGroup(e.target.value as Group)}>
              {GROUPS.map((g) => <option key={g}>{g}</option>)}
            </select>
          </label>
        </div>
        <div className="row">
          <label>
            Impact
            <select value={impact} onChange={(e) => setImpact(e.target.value as Level)}>
              {LEVELS.map((l) => <option key={l}>{l}</option>)}
            </select>
          </label>
          <label>
            Urgency
            <select value={urgency} onChange={(e) => setUrgency(e.target.value as Level)}>
              {LEVELS.map((l) => <option key={l}>{l}</option>)}
            </select>
          </label>
        </div>
        <p className="hint">
          Priority will be <span className={'badge ' + priority}>{priority}</span> and the SLA is {SLA_HOURS[priority]} hours.
        </p>
        <button type="submit" className="primary">Create ticket</button>
      </form>
    </section>
  )
}

// ---------- 7. TICKET CARD COMPONENT ----------
function TicketCard(props: {
  ticket: Ticket
  now: number
  onUpdate: (id: string, patch: Partial<Ticket>) => void
}) {
  const { ticket, now, onUpdate } = props
  const [open, setOpen] = useState(false)
  const [noteText, setNoteText] = useState('')
  const [error, setError] = useState('')
  const breached = isBreached(ticket, now)

  function changeStatus(newStatus: Status) {
    // Rule: a ticket cannot be resolved or closed without resolution notes
    if ((newStatus === 'Resolved' || newStatus === 'Closed') && !ticket.resolution.trim()) {
      setError('Add resolution notes before resolving or closing this ticket.')
      return
    }
    setError('')
    onUpdate(ticket.id, { status: newStatus })
  }

  function addNote() {
    if (!noteText.trim()) return
    const note: Note = { text: noteText.trim(), at: new Date().toISOString() }
    onUpdate(ticket.id, { notes: [...ticket.notes, note] })
    setNoteText('')
  }

  return (
    <article className="ticket">
      <div className="ticket-head">
        <div>
          <strong>{ticket.id}</strong> – {ticket.title}
          <div className="meta">
            {ticket.caller} · {ticket.category} · {ticket.group}
          </div>
        </div>
        <div className="badges">
          <span className={'badge ' + ticket.priority}>{ticket.priority}</span>
          <span className="badge status">{ticket.status}</span>
          {breached && <span className="badge breached">SLA breached</span>}
        </div>
      </div>
      <div className="meta">SLA due: {formatDate(ticket.slaDue)}</div>

      <button className="link" onClick={() => setOpen(!open)}>
        {open ? 'Hide details' : 'Show details'}
      </button>

      {open && (
        <div className="details">
          <p>{ticket.description || 'No description.'}</p>
          <div className="row">
            <label>
              Status
              <select value={ticket.status} onChange={(e) => changeStatus(e.target.value as Status)}>
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label>
              Assignment group
              <select value={ticket.group} onChange={(e) => onUpdate(ticket.id, { group: e.target.value as Group })}>
                {GROUPS.map((g) => <option key={g}>{g}</option>)}
              </select>
            </label>
          </div>
          <label>
            Resolution notes
            <textarea
              rows={2}
              value={ticket.resolution}
              onChange={(e) => onUpdate(ticket.id, { resolution: e.target.value })}
              placeholder="How was it fixed?"
            />
          </label>
          {error && <p className="error">{error}</p>}

          <h4>Work notes</h4>
          {ticket.notes.length === 0 && <p className="meta">No work notes yet.</p>}
          {ticket.notes.map((n, i) => (
            <p className="note" key={i}>
              <span className="meta">{formatDate(n.at)}</span>
              <br />
              {n.text}
            </p>
          ))}
          <div className="row">
            <input value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Add a work note" />
            <button onClick={addNote}>Add note</button>
          </div>
        </div>
      )}
    </article>
  )
}

// ---------- 8. MAIN APP COMPONENT ----------
function App() {
  const [tickets, setTickets] = useState<Ticket[]>(loadTickets)
  const [now, setNow] = useState<number>(() => Date.now())
  const [search, setSearch] = useState('')
  const [fStatus, setFStatus] = useState<Status | 'All'>('All')
  const [fPriority, setFPriority] = useState<Priority | 'All'>('All')
  const [fGroup, setFGroup] = useState<Group | 'All'>('All')

  // Save tickets to the browser every time they change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tickets))
    } catch {
      // ignore storage errors
    }
  }, [tickets])

  // Refresh the clock every 30 seconds so SLA breaches update on their own
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])

  function addTicket(ticket: Ticket) {
    setTickets((prev) => [{ ...ticket, id: nextId(prev) }, ...prev])
  }

  function updateTicket(id: string, patch: Partial<Ticket>) {
    setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  }

  function resetSamples() {
    setTickets(buildSampleTickets())
  }

  const text = search.trim().toLowerCase()
  const visible = tickets.filter((t) => {
    const matchesText =
      text === '' ||
      t.title.toLowerCase().includes(text) ||
      t.id.toLowerCase().includes(text) ||
      t.caller.toLowerCase().includes(text)
    return (
      matchesText &&
      (fStatus === 'All' || t.status === fStatus) &&
      (fPriority === 'All' || t.priority === fPriority) &&
      (fGroup === 'All' || t.group === fGroup)
    )
  })

  return (
    <div className="app">
      <header className="top">
        <h1>IT Helpdesk Ticket Tracker</h1>
        <button onClick={resetSamples}>Reset sample data</button>
      </header>

      <div className="layout">
        <aside className="side">
          <Dashboard tickets={tickets} now={now} />
          <TicketForm onAdd={addTicket} />
        </aside>

        <main className="main">
          <section className="card">
            <h2>Tickets ({visible.length})</h2>
            <div className="filters">
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by title, ID or caller" />
              <select value={fStatus} onChange={(e) => setFStatus(e.target.value as Status | 'All')}>
                <option>All</option>
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
              <select value={fPriority} onChange={(e) => setFPriority(e.target.value as Priority | 'All')}>
                <option>All</option>
                {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
              </select>
              <select value={fGroup} onChange={(e) => setFGroup(e.target.value as Group | 'All')}>
                <option>All</option>
                {GROUPS.map((g) => <option key={g}>{g}</option>)}
              </select>
            </div>

            {visible.length === 0 && <p className="meta">No tickets match your filters.</p>}
            {visible.map((t) => (
              <TicketCard key={t.id} ticket={t} now={now} onUpdate={updateTicket} />
            ))}
          </section>
        </main>
      </div>
    </div>
  )
}

export default App
