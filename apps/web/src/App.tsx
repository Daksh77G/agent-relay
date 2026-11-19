import ModelRunner from './ModelRunner'
import { useState } from 'react'
import './App.css'

type Task = {
  id: string
  goal: string
  owner: string
  summary: string
  nextAction: string
  updatedAt: string
}

type Activity = {
  id: string
  message: string
  time: string
}

type SavedState = {
  task: Task | null
  activity: Activity[]
}

const STORAGE_KEY = 'agentrelay.prototype.v1'

const agents = [
  { id: 'planner', name: 'Planner', role: 'Break goals into actionable tasks' },
  { id: 'coder', name: 'Coder', role: 'Implement changes and run checks' },
  { id: 'reviewer', name: 'Reviewer', role: 'Review changes and test results' },
]

function loadState(): SavedState {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    if (value) {
      const parsed = JSON.parse(value) as SavedState
      if (parsed && Array.isArray(parsed.activity)) {
        return { task: parsed.task ?? null, activity: parsed.activity }
      }
    }
  } catch {
    // Start with empty state if local storage is unavailable or invalid.
  }

  return { task: null, activity: [] }
}

function agentName(id: string) {
  return agents.find((agent) => agent.id === id)?.name ?? id
}

function App() {
  const [state, setState] = useState<SavedState>(loadState)
  const [goal, setGoal] = useState('')
  const [owner, setOwner] = useState('planner')
  const [target, setTarget] = useState('coder')
  const [summary, setSummary] = useState(state.task?.summary ?? '')
  const [nextAction, setNextAction] = useState(state.task?.nextAction ?? '')
  const [notice, setNotice] = useState('')

  function save(nextState: SavedState) {
    setState(nextState)

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState))
      setNotice('')
    } catch {
      setNotice('Changes are in memory only: browser storage is unavailable.')
    }
  }

  function record(task: Task, message: string) {
    const event: Activity = {
      id: crypto.randomUUID(),
      message,
      time: new Date().toISOString(),
    }

    save({
      task,
      activity: [event, ...state.activity].slice(0, 50),
    })
  }

  function createTask() {
    if (!goal.trim() || state.task) return

    const task: Task = {
      id: crypto.randomUUID(),
      goal: goal.trim(),
      owner,
      summary: '',
      nextAction: '',
      updatedAt: new Date().toISOString(),
    }

    setSummary('')
    setNextAction('')
    record(task, `Task created. Assigned manually to ${agentName(owner)}.`)
    setGoal('')
  }

  function saveCheckpoint() {
    if (!state.task) return

    record(
      {
        ...state.task,
        summary: summary.trim(),
        nextAction: nextAction.trim(),
        updatedAt: new Date().toISOString(),
      },
      'Manual context checkpoint saved.',
    )
  }

  function handoff() {
    if (
      !state.task ||
      target === state.task.owner ||
      !summary.trim() ||
      !nextAction.trim()
    ) return

    const previousOwner = agentName(state.task.owner)

    record(
      {
        ...state.task,
        owner: target,
        summary: summary.trim(),
        nextAction: nextAction.trim(),
        updatedAt: new Date().toISOString(),
      },
      `Manual handoff recorded: ${previousOwner} → ${agentName(target)}. No model was contacted.`,
    )
  }

  const packet = state.task
    ? {
        version: 1,
        mode: 'manual-prototype',
        taskId: state.task.id,
        goal: state.task.goal,
        assignedRole: state.task.owner,
        updatedAt: state.task.updatedAt,
        summary: state.task.summary,
        nextAction: state.task.nextAction,
        verification: 'Not run. No workspace tools are connected.',
      }
    : null

  async function copyPacket() {
    if (!packet) return

    try {
      await navigator.clipboard.writeText(JSON.stringify(packet, null, 2))
      setNotice('Saved handoff packet copied.')
    } catch {
      setNotice('Clipboard unavailable. Select and copy the packet below.')
    }
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <a className="brand" href="#overview">
          <span className="brand-icon">AR</span>
          <span>AgentRelay</span>
        </a>

        <div className="workspace-label">LOCAL WORKSPACE</div>
        <a className="nav-item active" href="#overview">Overview</a>
        <a className="nav-item" href="#agents">Agents</a>
        <a className="nav-item" href="#handoff">Context & handoffs</a>
        <a className="nav-item" href="#activity">Activity</a>

        <div className="sidebar-footer">
          <span className="status-dot" />
          Local prototype
          <small>No provider connections</small>
        </div>
      </aside>

      <main id="overview">
        <header className="topbar">
          <span>Workspace / Overview</span>
          <span className="badge">Development</span>
        </header>

        <section className="page-heading">
          <div>
            <p className="eyebrow">YOUR AGENT CONTROL ROOM</p>
            <h1>Keep the work moving.</h1>
            <p className="muted">
              Coordinate tasks and preserve context across your coding agents.
            </p>
          </div>
          <span className="outline-badge">Manual mode</span>
        </section>

        <div className="prototype-banner">
          Interface prototype — tasks and checkpoints are stored in this browser.
          No AI requests or coding commands are executed. Do not enter secrets.
        </div>

        <section className="stats">
          <div className="stat"><span>Connected agents</span><strong>0</strong></div>
          <div className="stat"><span>Active tasks</span><strong>{state.task ? 1 : 0}</strong></div>
          <div className="stat"><span>Execution mode</span><strong>Manual</strong></div>
        </section>

        <section id="agents">
          <div className="section-heading">
            <h2>Your agents</h2>
            <span className="muted">Provider setup comes next</span>
          </div>

          <div className="agent-grid">
            {agents.map((agent, index) => (
              <article className="panel agent-card" key={agent.id}>
                <div className="agent-card-top">
                  <span className={`agent-icon color-${index}`}>{agent.name[0]}</span>
                  <span className="disconnected">Disconnected</span>
                </div>
                <h3>{agent.name}</h3>
                <p className="muted">{agent.role}</p>
                <div className="agent-footer">
                  <span>No provider configured</span>
                  <span>{state.task?.owner === agent.id ? 'Assigned' : '—'}</span>
                </div>
              </article>
            ))}
          </div>
        </section>

        <div className="work-grid">
          <section className="panel task-panel">
            <div className="section-heading">
              <h2>{state.task ? 'Current task' : 'Create a task'}</h2>
              <span className="badge">{state.task ? 'Draft execution' : 'New'}</span>
            </div>

            {state.task ? (
              <>
                <h3 className="task-goal">{state.task.goal}</h3>
                <p className="muted">
                  Assigned role: {agentName(state.task.owner)}.
                  Waiting for a connected execution adapter.
                </p>
                <label htmlFor="summary">Progress summary</label>
                <textarea
                  id="summary"
                  value={summary}
                  onChange={(event) => setSummary(event.target.value)}
                  placeholder="What has been done? Include decisions and blockers."
                  rows={4}
                />
                <label htmlFor="next-action">Next action</label>
                <textarea
                  id="next-action"
                  value={nextAction}
                  onChange={(event) => setNextAction(event.target.value)}
                  placeholder="What should the next agent do first?"
                  rows={2}
                />
                <button className="secondary" onClick={saveCheckpoint}>
                  Save checkpoint
                </button>
              </>
            ) : (
              <form onSubmit={(event) => { event.preventDefault(); createTask() }}>
                <label htmlFor="goal">What do you want to build?</label>
                <textarea
                  id="goal"
                  value={goal}
                  onChange={(event) => setGoal(event.target.value)}
                  placeholder="Describe a small coding task and what success looks like..."
                  rows={5}
                  required
                />
                <label htmlFor="owner">Initial role</label>
                <select id="owner" value={owner} onChange={(event) => setOwner(event.target.value)}>
                  {agents.map((agent) => (
                    <option value={agent.id} key={agent.id}>{agent.name}</option>
                  ))}
                </select>
                <button className="primary" type="submit" disabled={!goal.trim()}>
                  Create local task
                </button>
              </form>
            )}
          </section>

          <section className="panel" id="handoff">
            <div className="section-heading">
              <h2>Context handoff</h2>
              <span className="badge">v1</span>
            </div>
            <p className="muted">
              A compact, explicit checkpoint for the next agent.
              Preview below shows the last saved state.
            </p>

            {state.task ? (
              <>
                <label htmlFor="target">Transfer assignment to</label>
                <select id="target" value={target} onChange={(event) => setTarget(event.target.value)}>
                  {agents.map((agent) => (
                    <option key={agent.id} value={agent.id} disabled={agent.id === state.task?.owner}>
                      {agent.name}
                    </option>
                  ))}
                </select>
                <div className="button-row">
                  <button
                    className="primary"
                    onClick={handoff}
                    disabled={
                      target === state.task.owner ||
                      !summary.trim() ||
                      !nextAction.trim()
                    }
                  >
                    Save & record handoff
                  </button>
                  <button className="secondary" onClick={copyPacket}>Copy saved JSON</button>
                </div>
                <pre>{JSON.stringify(packet, null, 2)}</pre>
              </>
            ) : (
              <div className="empty-state">
                <h3>No context to transfer yet</h3>
                <p>Create a task, then add a progress summary and next action.</p>
              </div>
            )}
          </section>
        </div>

        {notice && <p className="notice" role="status">{notice}</p>}

        <section className="panel activity-panel" id="activity">
          <div className="section-heading">
            <h2>Activity</h2>
            <span className="muted">Latest first</span>
          </div>

          {state.activity.length === 0 ? (
            <p className="muted">No activity yet. Create your first local task.</p>
          ) : (
            <ul className="activity-list">
              {state.activity.map((event) => (
                <li key={event.id}>
                  <span className="event-dot" />
                  <span>{event.message}</span>
                  <time dateTime={event.time}>
                    {new Date(event.time).toLocaleTimeString()}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>
        <ModelRunner />
      </main>
    </div>
  )
}

export default App
