import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Bell,
  ChevronDown,
  CircleHelp,
  Droplets,
  HeartHandshake,
  LayoutDashboard,
  MapPin,
  Menu,
  MessageCircle,
  Send,
  Search,
  Settings,
  ShieldCheck,
  UserRound,
  UsersRound,
  Wifi,
  X,
} from 'lucide-react'
import './App.css'

const navItems = [
  { label: 'Overview', icon: LayoutDashboard, to: '/dashboard' },
  { label: 'Find Donors', icon: UsersRound, to: '/donors' },
  { label: 'Blood Requests', icon: Droplets, to: '/requests' },
  { label: 'Messages', icon: MessageCircle, to: '/messages' },
  { label: 'Notifications', icon: Bell, to: '/notifications' },
]

const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://127.0.0.1:8000' : '')
type LiveEvent = { type: string; data?: Record<string, unknown>; user_id?: string; online?: boolean; available?: boolean }
type LiveContextValue = { events: LiveEvent[]; connection: 'connected' | 'connecting' | 'disconnected' | 'signed-out' | 'unconfigured'; user: { id: string; full_name: string; email: string; role: string } | null }
const LiveContext = createContext<LiveContextValue>({ events: [], connection: 'signed-out', user: null })

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_URL) throw new Error('Public API URL is not configured for this deployment.')
  const token = localStorage.getItem('bloodlink_access')
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(`${API_URL}/api/v1${path}`, {
    ...init,
    headers,
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.detail || `Request failed (${response.status})`)
  }
  return response.json() as Promise<T>
}

function useLive() {
  return useContext(LiveContext)
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/forgot-password" element={<ComingSoonPage title="Password recovery" />} />
        <Route path="/donors" element={<DonorsPage />} />
        <Route path="/requests" element={<RequestsPage />} />
        <Route path="/messages" element={<MessagesPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/help" element={<HelpPage />} />
        <Route path="/admin" element={<ComingSoonPage title="Admin Dashboard" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

function LandingPage() {
  return (
    <main className="landing">
      <header className="landing-nav">
        <Link className="landing-brand" to="/"><span><Droplets size={22} /></span>BLOODLINK</Link>
        <nav><Link to="/login">Sign in</Link><Link className="landing-cta" to="/register">Become a donor</Link></nav>
      </header>
      <section className="landing-hero">
        <div>
          <p className="landing-kicker">ONE CONNECTION CAN MAKE A DIFFERENCE</p>
          <h1>Every donation starts with a human connection.</h1>
          <p>Find verified donors, coordinate urgent blood requests, and connect with hospitals and blood banks through one secure platform.</p>
          <div className="landing-actions"><Link className="primary-button" to="/register"><HeartHandshake size={18} /> Join BLOODLINK</Link><Link className="secondary-button" to="/dashboard">View dashboard</Link></div>
        </div>
        <div className="landing-card"><div className="landing-card-icon"><Droplets size={34} /></div><strong>24/7</strong><span>Community support network</span></div>
      </section>
    </main>
  )
}

function LoginPage() {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLoading(true)
    const form = new FormData(event.currentTarget)
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Sign in failed')
      localStorage.setItem('bloodlink_access', data.access_token)
      localStorage.setItem('bloodlink_refresh', data.refresh_token)
      navigate('/dashboard')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Sign in failed')
    } finally {
      setLoading(false)
    }
  }

  return <AuthPage mode="login" onSubmit={submit} error={error} loading={loading} />
}

function RegisterPage() {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLoading(true)
    const form = new FormData(event.currentTarget)
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: form.get('fullName'), email: form.get('email'), password: form.get('password'), role: form.get('role') }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Registration failed')
      navigate('/login')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  return <AuthPage mode="register" onSubmit={submit} error={error} loading={loading} />
}

function AuthPage({ mode, onSubmit, error, loading }: { mode: 'login' | 'register'; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void; error: string; loading: boolean }) {
  const register = mode === 'register'
  return (
    <main className="auth-shell">
      <section className="auth-brand-panel">
        <Link className="landing-brand auth-brand" to="/"><span><Droplets size={22} /></span>BLOODLINK</Link>
        <div><h2>One connection can make a difference.</h2><p>Securely connect with a trusted donation network.</p></div>
      </section>
      <section className="auth-form-panel">
        <form className="auth-form" onSubmit={onSubmit}>
          <p className="eyebrow">{register ? 'CREATE YOUR ACCOUNT' : 'WELCOME BACK'}</p>
          <h1>{register ? 'Join BLOODLINK' : 'Sign in'}</h1>
          {register && <label>Full name<input name="fullName" type="text" required minLength={2} placeholder="Alex Kumar" /></label>}
          <label>Email address<input name="email" type="email" required placeholder="you@example.com" /></label>
          {register && <label>Account role<select name="role" defaultValue="donor"><option value="donor">Donor</option><option value="requester">Blood Requester</option><option value="hospital">Hospital Representative</option><option value="blood_bank">Blood Bank Representative</option></select></label>}
          <label>Password<input name="password" type="password" required minLength={register ? 10 : 1} placeholder={register ? 'At least 10 characters' : 'Enter your password'} /></label>
          {!register && <Link className="forgot-link" to="/forgot-password">Forgot password?</Link>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="auth-submit" type="submit" disabled={loading}>{loading ? 'Please wait...' : register ? 'Create account' : 'Sign in'}</button>
          <p className="auth-switch">{register ? 'Already have an account?' : 'New to BLOODLINK?'} <Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create account'}</Link></p>
        </form>
      </section>
    </main>
  )
}

function ComingSoonPage({ title }: { title: string }) {
  return (
    <main className="coming-soon">
      <Link className="landing-brand" to="/dashboard"><span><Droplets size={22} /></span>BLOODLINK</Link>
      <section><Droplets size={34} /><h1>{title}</h1><p>This module is under active implementation and is not a simulated working feature.</p><Link className="primary-button" to="/dashboard">Return to dashboard</Link></section>
    </main>
  )
}

type RequestItem = { id: string; blood_group: string; units_required: number; hospital_name: string; city: string; district: string; required_by: string; urgency: string; status: string }
type DonorItem = { id: string; user_id: string; blood_group: string; city: string; district: string; is_available: boolean; is_verified: boolean }
type NotificationItem = { id: string; kind: string; title: string; preview: string; read: boolean; created_at: string }
type ConversationItem = { id: string; participant_id: string; participant_name: string; created_at: string }
type MessageItem = { id: string; conversation_id: string; sender_id: string; content: string; created_at: string }
type AppUser = { id: string; full_name: string; email: string; role: string }

function WorkspaceLayout({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [connection, setConnection] = useState<LiveContextValue['connection']>('connecting')
  const [events, setEvents] = useState<LiveEvent[]>([])
  const [user, setUser] = useState<AppUser | null>(null)

  useEffect(() => {
    let stopped = false
    let socket: WebSocket | undefined
    let reconnectTimer: number | undefined
    let pingTimer: number | undefined
    let retries = 0
    if (!API_URL) {
      setConnection('unconfigured')
      return
    }
    if (localStorage.getItem('bloodlink_live_notifications') === 'false') {
      setConnection('disconnected')
      return
    }
    const token = localStorage.getItem('bloodlink_access')
    if (!token) {
      setConnection('signed-out')
      return
    }

    apiFetch<AppUser>('/auth/me').then(setUser).catch(() => setUser(null))

    const connect = (accessToken: string) => {
      if (stopped) return
      setConnection('connecting')
      const url = new URL('/api/v1/events/ws', API_URL)
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
      url.searchParams.set('token', accessToken)
      socket = new WebSocket(url)
      socket.onopen = () => {
        retries = 0
        setConnection('connected')
        pingTimer = window.setInterval(() => socket?.send(JSON.stringify({ type: 'ping' })), 25000)
      }
      socket.onmessage = (message) => {
        try {
          const event = JSON.parse(message.data) as LiveEvent
          if (event.type !== 'pong') setEvents((current) => [...current.slice(-99), event])
        } catch {
          setEvents((current) => [...current, { type: 'connection.error' }].slice(-100))
        }
      }
      socket.onclose = async (event) => {
        if (pingTimer !== undefined) window.clearInterval(pingTimer)
        if (stopped) return
        setConnection('disconnected')
        if (event.code === 4401) {
          const refreshToken = localStorage.getItem('bloodlink_refresh')
          if (!refreshToken) {
            setConnection('signed-out')
            return
          }
          try {
            const response = await fetch(`${API_URL}/api/v1/auth/refresh`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ refresh_token: refreshToken }),
            })
            if (!response.ok) throw new Error('Session expired')
            const refreshed = await response.json()
            localStorage.setItem('bloodlink_access', refreshed.access_token)
            localStorage.setItem('bloodlink_refresh', refreshed.refresh_token)
            connect(refreshed.access_token)
            return
          } catch {
            localStorage.removeItem('bloodlink_access')
            localStorage.removeItem('bloodlink_refresh')
            setUser(null)
            setConnection('signed-out')
            return
          }
        }
        retries += 1
        if (retries <= 5) reconnectTimer = window.setTimeout(() => connect(localStorage.getItem('bloodlink_access') || ''), Math.min(1000 * 2 ** (retries - 1), 15000))
      }
    }
    connect(token)
    return () => {
      stopped = true
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer)
      if (pingTimer !== undefined) window.clearInterval(pingTimer)
      socket?.close()
    }
  }, [])

  const context = { events, connection, user }
  return (
    <LiveContext.Provider value={context}>
      <div className="app-shell">
        <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
          <div className="brand">
            <div className="brand-mark"><Droplets size={24} strokeWidth={2.5} /></div>
            <span>BLOODLINK</span>
            <button className="close-menu" type="button" aria-label="Close navigation" onClick={() => setMenuOpen(false)}><X size={20} /></button>
          </div>
          <nav className="navigation" aria-label="Primary navigation">
            <p className="nav-heading">MAIN MENU</p>
            {navItems.map(({ label, icon: Icon, to }) => (
              <NavLink className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`} to={to} onClick={() => setMenuOpen(false)} key={label}>
                <Icon size={19} /><span>{label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <p className="nav-heading">ACCOUNT</p>
            <NavLink className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`} to="/profile" onClick={() => setMenuOpen(false)}><UserRound size={19} /><span>My Profile</span></NavLink>
            <NavLink className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`} to="/settings" onClick={() => setMenuOpen(false)}><Settings size={19} /><span>Settings</span></NavLink>
            <NavLink className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`} to="/help" onClick={() => setMenuOpen(false)}><CircleHelp size={19} /><span>Help &amp; Support</span></NavLink>
          </div>
        </aside>
        {menuOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
        <main className="main">
          <header className="topbar">
            <button className="menu-button" type="button" aria-label="Open navigation" onClick={() => setMenuOpen(true)}><Menu size={22} /></button>
            <div className="search-box"><Search size={18} /><input aria-label="Search" placeholder="Search donors, requests, or hospitals" /><kbd>⌘ K</kbd></div>
            <div className="topbar-actions">
              <div className={`live-pill ${connection}`} title={connection === 'connected' ? 'Real-time connection active' : 'Real-time connection status'}>
                <Wifi size={14} />{connection === 'connected' ? 'Live' : connection === 'connecting' ? 'Connecting' : connection === 'signed-out' ? 'Sign in for live' : connection === 'unconfigured' ? 'API needed' : 'Reconnecting'}
              </div>
              <NavLink className="icon-button" to="/notifications" aria-label="Notifications"><Bell size={20} /></NavLink>
              <NavLink className="profile-button" to={user ? '/profile' : '/login'} aria-label="Open profile">
                <div className="avatar">{user ? user.full_name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() : 'BL'}</div>
                <div className="profile-copy"><strong>{user?.full_name || 'Sign in'}</strong><span>{user?.role.replace('_', ' ') || 'Account'}</span></div>
                <ChevronDown size={16} />
              </NavLink>
            </div>
          </header>
          <div className="content">{children}</div>
        </main>
      </div>
    </LiveContext.Provider>
  )
}

function Dashboard() {
  return <WorkspaceLayout><DashboardContent /></WorkspaceLayout>
}

function DashboardContent() {
  const { events, user, connection } = useLive()
  const [requests, setRequests] = useState<RequestItem[]>([])
  const [donorCount, setDonorCount] = useState(0)
  const [loadError, setLoadError] = useState('')

  async function loadDashboard() {
    try {
      const [requestData, donorData] = await Promise.all([
        apiFetch<{ items: RequestItem[] }>('/blood-requests?page_size=5'),
        apiFetch<{ total: number }>('/donors?page_size=1'),
      ])
      setRequests(requestData.items)
      setDonorCount(donorData.total)
      setLoadError('')
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load dashboard')
    }
  }

  useEffect(() => { void loadDashboard() }, [])
  useEffect(() => {
    const latest = events[events.length - 1]
    if (latest?.type.startsWith('blood_request.')) void loadDashboard()
  }, [events])

  const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())
  return (
    <>
      <section className="welcome-row">
        <div><p className="eyebrow">{dateLabel.toUpperCase()}</p><h1>Good morning{user ? `, ${user.full_name.split(' ')[0]}` : ''}</h1><p className="subtext">Your blood donation network, updated live.</p></div>
        <Link className="primary-button" to="/requests"><HeartHandshake size={18} /> Create Blood Request</Link>
      </section>
      {connection === 'signed-out' && <div className="inline-notice">Sign in to enable live messaging, notifications, and online status. <Link to="/login">Sign in</Link></div>}
      {connection === 'unconfigured' && <div className="inline-notice">This web preview is public, but its API isn’t connected yet. Authentication and live features will work after a hosted API URL is configured.</div>}
      {loadError && <p className="form-error" role="alert">{loadError}</p>}
      <section className="stats-grid" aria-label="Platform overview">
        <article className="stat-card"><div className="stat-icon red"><Droplets size={21} /></div><div><p>Available Donors</p><strong>{donorCount}</strong><span>From registered profiles</span></div></article>
        <article className="stat-card"><div className="stat-icon blue"><UsersRound size={21} /></div><div><p>Active Requests</p><strong>{requests.filter((request) => !['cancelled', 'fulfilled', 'expired'].includes(request.status)).length}</strong><span>Recently listed</span></div></article>
        <article className="stat-card"><div className="stat-icon green"><Wifi size={21} /></div><div><p>Real-time status</p><strong className="status-value">{connection === 'connected' ? 'Live' : connection === 'unconfigured' ? 'Pending' : 'Offline'}</strong><span>{connection === 'connected' ? 'Updates connected' : connection === 'unconfigured' ? 'API setup required' : 'Connect after sign-in'}</span></div></article>
        <article className="stat-card"><div className="stat-icon amber"><ShieldCheck size={21} /></div><div><p>Safety first</p><strong className="status-value">Verified</strong><span>Medical checks by professionals</span></div></article>
      </section>
      <section className="dashboard-grid">
        <article className="panel requests-panel">
          <div className="panel-heading"><div><h2>Recent Blood Requests</h2><p>Live updates from the request network</p></div><Link className="text-button" to="/requests">View all</Link></div>
          <div className="request-list">
            {requests.length ? requests.map((request) => (
              <Link className="request-row" to="/requests" key={request.id}>
                <div className="blood-type">{request.blood_group}</div>
                <div className="request-info"><div className="request-title"><strong>{request.hospital_name}</strong>{request.urgency !== 'normal' && <span>{request.urgency}</span>}</div><p><MapPin size={13} /> {request.city} · {request.units_required} units needed</p></div>
                <time>{request.status}</time>
              </Link>
            )) : <p className="empty-state">No blood requests are listed yet.</p>}
          </div>
        </article>
        <article className="panel activity-panel">
          <div className="panel-heading"><div><h2>Live activity</h2><p>Updates in this session</p></div></div>
          <div className="activity-list">
            {events.slice(-4).reverse().map((event, index) => <div className="activity-item" key={`${event.type}-${index}`}><div className={`activity-icon ${event.type.startsWith('message') ? 'blue' : event.type.startsWith('notification') ? 'green' : 'red'}`}><Bell size={17} /></div><div><strong>{event.type.replaceAll('.', ' ')}</strong><p>{event.type.startsWith('presence') ? 'A member status changed.' : event.type.startsWith('message') ? 'A new message arrived.' : 'The network has a new update.'}</p><time>Just now</time></div></div>)}
            {!events.length && <p className="empty-state">Live events will appear here while you are connected.</p>}
          </div>
        </article>
      </section>
      <section className="safety-banner"><div className="safety-icon"><ShieldCheck size={22} /></div><div><strong>Safety reminder</strong><p>BLOODLINK connects people but does not determine donation eligibility. A qualified professional makes all compatibility decisions.</p></div><Link className="text-button" to="/help">Learn about safety</Link></section>
    </>
  )
}

function PageHeading({ kicker, title, description, action }: { kicker: string; title: string; description: string; action?: ReactNode }) {
  return <section className="page-heading"><div><p className="eyebrow">{kicker}</p><h1>{title}</h1><p className="subtext">{description}</p></div>{action}</section>
}

function DonorsPage() {
  return <WorkspaceLayout><DonorsContent /></WorkspaceLayout>
}

function DonorsContent() {
  const [bloodGroup, setBloodGroup] = useState('')
  const [city, setCity] = useState('')
  const [donors, setDonors] = useState<DonorItem[]>([])
  const [onlineUsers, setOnlineUsers] = useState<Record<string, boolean>>({})
  const { events } = useLive()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  async function search(event?: React.FormEvent) {
    event?.preventDefault()
    setLoading(true)
    setError('')
    const query = new URLSearchParams()
    if (bloodGroup) query.set('blood_group', bloodGroup)
    if (city) query.set('city', city)
    query.set('available', 'true')
    try {
      const data = await apiFetch<{ items: DonorItem[] }>(`/donors?${query}`)
      setDonors(data.items)
      const token = localStorage.getItem('bloodlink_access')
      if (token && data.items.length) {
        const ids = new URLSearchParams()
        data.items.forEach((donor) => ids.append('ids', donor.user_id))
        try {
          const presence = await apiFetch<{ online: Record<string, boolean> }>(`/users/presence?${ids}`)
          setOnlineUsers(presence.online)
        } catch {
          setOnlineUsers({})
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not search donors')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { void search() }, [])
  useEffect(() => {
    const event = events[events.length - 1]
    if (event?.type === 'presence.changed' && event.user_id) setOnlineUsers((current) => ({ ...current, [event.user_id as string]: Boolean(event.online) }))
  }, [events])
  return <><PageHeading kicker="DONOR NETWORK" title="Find Donors" description="Search public donor profiles by blood group and area. Medical eligibility must be confirmed by professionals." />
    <form className="filter-bar" onSubmit={search}><label>Blood group<select value={bloodGroup} onChange={(event) => setBloodGroup(event.target.value)}><option value="">All groups</option>{['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((group) => <option key={group}>{group}</option>)}</select></label><label>City<input value={city} onChange={(event) => setCity(event.target.value)} placeholder="Enter city" /></label><button className="primary-button" disabled={loading}><Search size={16} />{loading ? 'Searching...' : 'Search'}</button></form>
    {error && <p className="form-error">{error}</p>}
    <section className="donor-grid">{donors.map((donor) => <article className="panel donor-card" key={donor.id}><div className="blood-type">{donor.blood_group}</div><div><h2>Donor in {donor.city}</h2><p>{donor.district}</p><span className={donor.is_available ? 'availability available' : 'availability'}>{donor.is_available ? 'Available' : 'Unavailable'}</span><span className={`online-label ${onlineUsers[donor.user_id] ? 'online' : ''}`}>{onlineUsers[donor.user_id] ? 'Online now' : 'Offline'}</span>{donor.is_verified && <span className="verified-label"><ShieldCheck size={13} /> Verified</span>}</div><Link className="secondary-button" to={`/messages?participantId=${encodeURIComponent(donor.user_id)}`}>Message</Link></article>)}</section>
    {!loading && donors.length === 0 && !error && <p className="empty-state panel">No public donor profiles match these filters.</p>}
  </>
}

function RequestsPage() {
  return <WorkspaceLayout><RequestsContent /></WorkspaceLayout>
}

function RequestsContent() {
  const { events } = useLive()
  const [requests, setRequests] = useState<RequestItem[]>([])
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [creating, setCreating] = useState(false)
  async function load() {
    try {
      const data = await apiFetch<{ items: RequestItem[] }>('/blood-requests?page_size=100')
      setRequests(data.items)
      setError('')
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not load requests') }
  }
  useEffect(() => { void load() }, [])
  useEffect(() => {
    if (events.length && events[events.length - 1].type.startsWith('blood_request.')) void load()
  }, [events])
  async function createRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    setCreating(true)
    setError('')
    setSuccess('')
    const form = new FormData(formElement)
    try {
      await apiFetch('/blood-requests', { method: 'POST', body: JSON.stringify({
        blood_group: form.get('blood_group'), units_required: Number(form.get('units_required')), hospital_name: form.get('hospital_name'),
        city: form.get('city'), district: form.get('district'), required_by: form.get('required_by'), urgency: form.get('urgency'), notes: form.get('notes'),
      }) })
      formElement.reset()
      setSuccess('Blood request created and nearby donors notified.')
      await load()
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not create request') }
    finally { setCreating(false) }
  }
  return <><PageHeading kicker="REQUEST NETWORK" title="Blood Requests" description="Requests refresh live as the network changes. Medical staff must verify clinical details and compatibility." />
    <div className="request-page-grid"><form className="panel request-form" onSubmit={createRequest}><h2>Create a request</h2><label>Blood group<select name="blood_group" required defaultValue="A+">{['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((group) => <option key={group}>{group}</option>)}</select></label><div className="form-two"><label>Units<input name="units_required" type="number" min="1" max="20" required defaultValue="1" /></label><label>Urgency<select name="urgency" defaultValue="normal"><option value="normal">Normal</option><option value="urgent">Urgent</option><option value="critical">Critical</option></select></label></div><label>Hospital or blood bank<input name="hospital_name" required minLength={2} /></label><div className="form-two"><label>City<input name="city" required minLength={2} /></label><label>District<input name="district" required minLength={2} /></label></div><label>Required by<input name="required_by" type="date" required /></label><label>Additional notes<textarea name="notes" rows={3} maxLength={2000} /></label>{success && <p className="success-message">{success}</p>}{error && <p className="form-error">{error}</p>}<button className="primary-button" disabled={creating}>{creating ? 'Creating...' : 'Publish request'}</button></form>
      <section className="panel requests-panel"><div className="panel-heading"><div><h2>Current requests</h2><p>{requests.length} listed · live updates enabled</p></div><span className="connection-label"><Wifi size={14} /> {events.length ? 'Receiving updates' : 'Listening'}</span></div><div className="request-list">{requests.map((request) => <article className="request-row request-row-static" key={request.id}><div className="blood-type">{request.blood_group}</div><div className="request-info"><div className="request-title"><strong>{request.hospital_name}</strong><span>{request.status}</span></div><p><MapPin size={13} /> {request.city} · {request.units_required} units · by {request.required_by}</p></div></article>)}{!requests.length && <p className="empty-state">No requests yet. You can create one using the form.</p>}</div></section>
    </div>
  </>
}

function MessagesPage() {
  return <WorkspaceLayout><MessagesContent /></WorkspaceLayout>
}

function MessagesContent() {
  const { events, user, connection } = useLive()
  const [searchParams] = useSearchParams()
  const [conversations, setConversations] = useState<ConversationItem[]>([])
  const [selected, setSelected] = useState('')
  const [messages, setMessages] = useState<MessageItem[]>([])
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')

  async function loadConversations() {
    try {
      const data = await apiFetch<ConversationItem[]>('/messages/conversations')
      setConversations(data)
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not load conversations') }
  }
  useEffect(() => {
    if (user) void loadConversations()
  }, [user])
  useEffect(() => {
    const participantId = searchParams.get('participantId')
    if (!participantId || !user) return
    let cancelled = false
    apiFetch<{ id: string }>('/messages/conversations', { method: 'POST', body: JSON.stringify({ participant_id: participantId }) })
      .then((conversation) => { if (!cancelled) { setSelected(conversation.id); void loadConversations() } })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Could not start conversation'))
    return () => { cancelled = true }
  }, [searchParams, user])
  useEffect(() => {
    if (!selected) return
    apiFetch<MessageItem[]>(`/messages/${selected}`).then(setMessages).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Could not load messages'))
  }, [selected])
  useEffect(() => {
    const event = events[events.length - 1]
    const message = event?.type === 'message.created' ? event.data : undefined
    if (message && message.conversation_id === selected) {
      setMessages((current) => current.some((item) => item.id === message.id) ? current : [...current, message as unknown as MessageItem])
    }
  }, [events, selected])

  async function send(event: React.FormEvent) {
    event.preventDefault()
    if (!selected || !draft.trim()) return
    const content = draft.trim()
    setDraft('')
    try {
      const message = await apiFetch<MessageItem>('/messages', { method: 'POST', body: JSON.stringify({ conversation_id: selected, content }) })
      setMessages((current) => current.some((item) => item.id === message.id) ? current : [...current, message])
    } catch (caught) {
      setDraft(content)
      setError(caught instanceof Error ? caught.message : 'Could not send message')
    }
  }
  return <><PageHeading kicker="PRIVATE MESSAGES" title="Messages" description={connection === 'connected' ? 'Live messages are connected. Conversations are visible only to their members.' : 'Sign in to connect to live private messaging.'} />
    {!user && <div className="inline-notice">Sign in to view and send private messages. <Link to="/login">Sign in</Link></div>}
    {error && user && <p className="form-error">{error}</p>}
    <section className="chat-layout panel"><aside className="conversation-list"><div className="chat-list-title"><h2>Conversations</h2><button className="text-button" type="button" onClick={() => void loadConversations()}>Refresh</button></div>{conversations.map((conversation) => <button className={`conversation-item ${selected === conversation.id ? 'selected' : ''}`} type="button" key={conversation.id} onClick={() => setSelected(conversation.id)}><div className="avatar">{conversation.participant_name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</div><div><strong>{conversation.participant_name}</strong><span>Private conversation</span></div></button>)}{!conversations.length && <p className="empty-state">Start a conversation from a donor’s profile.</p>}</aside>
      <div className="chat-thread">{selected ? <><div className="thread-messages">{messages.map((message) => <div className={`chat-bubble ${message.sender_id === user?.id ? 'mine' : ''}`} key={message.id}><p>{message.content}</p><time>{new Date(message.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time></div>)}{!messages.length && <p className="empty-state">Say hello to start the conversation.</p>}</div><form className="chat-compose" onSubmit={send}><input aria-label="Message" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write a message..." maxLength={4000} /><button className="primary-button" disabled={!draft.trim()} aria-label="Send message"><Send size={17} /></button></form></> : <div className="chat-empty"><MessageCircle size={28} /><h2>Select a conversation</h2><p>Choose an existing conversation or contact a donor from Find Donors.</p><Link className="secondary-button" to="/donors">Find donors</Link></div>}</div>
    </section>
  </>
}

function NotificationsPage() {
  return <WorkspaceLayout><NotificationsContent /></WorkspaceLayout>
}

function NotificationsContent() {
  const { events, user } = useLive()
  const [items, setItems] = useState<NotificationItem[]>([])
  const [error, setError] = useState('')
  async function load() {
    try {
      const data = await apiFetch<{ items: NotificationItem[] }>('/notifications')
      setItems(data.items)
      setError('')
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not load notifications') }
  }
  useEffect(() => { if (user) void load() }, [user])
  useEffect(() => {
    const event = events[events.length - 1]
    if (event?.type === 'notification.created' && event.data) setItems((current) => [event.data as unknown as NotificationItem, ...current])
    if (event?.type === 'notifications.read_all') setItems((current) => current.map((item) => ({ ...item, read: true })))
    if (event?.type === 'notification.read' && event.data?.id) setItems((current) => current.map((item) => item.id === event.data?.id ? { ...item, read: true } : item))
  }, [events])
  async function markAllRead() {
    try {
      await apiFetch('/notifications/read-all', { method: 'POST' })
      setItems((current) => current.map((item) => ({ ...item, read: true })))
    }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not update notifications') }
  }
  return <><PageHeading kicker="YOUR UPDATES" title="Notifications" description="New nearby requests and account updates appear here in real time." action={user ? <button className="secondary-button" type="button" onClick={markAllRead}>Mark all read</button> : undefined} />
    {!user && <div className="inline-notice">Sign in to see private notifications. <Link to="/login">Sign in</Link></div>}
    {error && user && <p className="form-error">{error}</p>}<section className="panel notification-list">{items.map((item) => <article className={`notification-item ${item.read ? '' : 'unread'}`} key={item.id}><div className="activity-icon red"><Bell size={17} /></div><div><strong>{item.title}</strong><p>{item.preview}</p><time>{new Date(item.created_at).toLocaleString()}</time></div>{!item.read && <span className="unread-dot" />}</article>)}{!items.length && <p className="empty-state">No notifications yet.</p>}</section>
  </>
}

function ProfilePage() {
  return <WorkspaceLayout><ProfileContent /></WorkspaceLayout>
}

function ProfileContent() {
  const { user } = useLive()
  const [profile, setProfile] = useState<{ blood_group: string; city: string; district: string; is_available: boolean } | null>(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    if (!user) return
    apiFetch<typeof profile>('/donors/me')
      .then((current) => setProfile(current || { blood_group: 'A+', city: '', district: '', is_available: true }))
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Could not load profile'))
  }, [user])
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      if (!profile) throw new Error('Sign in before saving your donor profile.')
      const updated = await apiFetch<NonNullable<typeof profile>>('/donors/me', { method: 'PUT', body: JSON.stringify(profile) })
      setProfile(updated)
      setSaved(true)
      setError('')
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save profile') }
  }
  return <><PageHeading kicker="ACCOUNT" title="My Profile" description="Manage your donor profile and availability. Contact details remain private." />
    {!user && <div className="inline-notice">Sign in to manage your donor availability. <Link to="/login">Sign in</Link></div>}
    {error && <p className="form-error">{error}</p>}{user && <form className="panel profile-form" onSubmit={save}><label>Blood group<select name="blood_group" value={profile?.blood_group || 'A+'} onChange={(event) => setProfile((current) => ({ ...(current || { city: '', district: '', is_available: true }), blood_group: event.target.value }))}>{['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((group) => <option key={group}>{group}</option>)}</select></label><label>City<input name="city" required value={profile?.city || ''} onChange={(event) => setProfile((current) => ({ ...(current || { blood_group: 'A+', district: '', is_available: true }), city: event.target.value }))} /></label><label>District<input name="district" required value={profile?.district || ''} onChange={(event) => setProfile((current) => ({ ...(current || { blood_group: 'A+', city: '', is_available: true }), district: event.target.value }))} /></label><label className="availability-toggle"><input type="checkbox" name="is_available" checked={profile?.is_available ?? false} onChange={(event) => setProfile((current) => ({ ...(current || { blood_group: 'A+', city: '', district: '' }), is_available: event.target.checked }))} /><span>Available to be contacted about donation requests</span></label>{saved && <p className="success-message">Profile saved.</p>}<button className="primary-button">Save profile</button></form>}
  </>
}

function SettingsPage() {
  const [enabled, setEnabled] = useState(localStorage.getItem('bloodlink_live_notifications') !== 'false')
  function toggle() {
    const next = !enabled
    setEnabled(next)
    localStorage.setItem('bloodlink_live_notifications', String(next))
  }
  return <WorkspaceLayout key={String(enabled)}><SettingsContent enabled={enabled} onToggle={toggle} /></WorkspaceLayout>
}

function SettingsContent({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) {
  return <><PageHeading kicker="ACCOUNT" title="Settings" description="Adjust local app preferences." /><section className="panel settings-card"><div><h2>In-app real-time updates</h2><p>Connect live messages, nearby request updates, and online status while BLOODLINK is open.</p></div><button className={`toggle ${enabled ? 'on' : ''}`} type="button" aria-pressed={enabled} onClick={onToggle}><span /></button></section><div className="safety-banner"><div className="safety-icon"><ShieldCheck size={22} /></div><div><strong>Privacy</strong><p>Phone numbers, email addresses, and precise home addresses are not displayed in donor search results.</p></div></div></>
}

function HelpPage() {
  return <WorkspaceLayout><HelpContent /></WorkspaceLayout>
}

function HelpContent() {
  return <><PageHeading kicker="SUPPORT" title="Help & Support" description="BLOODLINK connects donors and requesters. It does not provide medical advice." /><section className="panel help-card"><h2>Using the platform safely</h2><ul><li>Confirm request information with the listed hospital or blood bank.</li><li>Never share passwords, login codes, or payment information in chat.</li><li>Let qualified medical professionals check donor eligibility and blood compatibility.</li><li>Use the notification and message menus to follow network updates.</li></ul><p>If you suspect misuse, stop the conversation and contact the verified institution directly.</p></section></>
}

export default App
