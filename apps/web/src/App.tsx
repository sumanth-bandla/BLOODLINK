import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Bell,
  ChevronDown,
  CircleHelp,
  Droplets,
  Eye,
  EyeOff,
  HeartHandshake,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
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

const API_URL = (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://127.0.0.1:8000' : '')).replace(/\/+$/, '')
type LiveEvent = { type: string; data?: Record<string, unknown>; user_id?: string; online?: boolean; available?: boolean }
type AppUser = { id: string; full_name: string; email: string; role: string }
type SessionStatus = 'loading' | 'authenticated' | 'anonymous' | 'unconfigured' | 'unavailable'
type ApiStatus = 'checking' | 'available' | 'unconfigured' | 'unavailable'
type SocialProvider = 'google' | 'facebook' | 'linkedin'
type AuthContextValue = {
  user: AppUser | null
  status: SessionStatus
  apiStatus: ApiStatus
  apiError: string
  accessToken: string | null
  setSession: (token: string) => Promise<void>
  refreshSession: () => Promise<boolean>
  signOut: () => Promise<void>
}

function SocialProviderIcon({ provider }: { provider: SocialProvider }) {
  if (provider === 'google') {
    return (
      <svg aria-hidden="true" className="provider-icon google" viewBox="0 0 24 24">
        <path fill="#4285f4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.05 5.05 0 0 1-2.22 3.31v2.77h3.58c2.1-1.93 3.28-4.77 3.28-8.09Z" />
        <path fill="#34a853" d="M12 23c2.97 0 5.46-.99 7.28-2.66l-3.58-2.77c-.99.66-2.25 1.06-3.7 1.06-2.84 0-5.25-1.91-6.11-4.48H2.2v2.84C4.01 20.53 7.7 23 12 23Z" />
        <path fill="#fbbc05" d="M5.89 14.15a6.96 6.96 0 0 1 0-4.3V7.01H2.2a11 11 0 0 0 0 9.98l3.69-2.84Z" />
        <path fill="#ea4335" d="M12 5.37c1.62 0 3.08.56 4.23 1.67l3.17-3.17C17.45 2.15 14.97 1 12 1 7.7 1 4.01 3.47 2.2 7.01l3.69 2.84C6.75 7.28 9.16 5.37 12 5.37Z" />
      </svg>
    )
  }
  if (provider === 'facebook') {
    return (
      <svg aria-hidden="true" className="provider-icon facebook" viewBox="0 0 24 24">
        <path fill="currentColor" d="M15.12 2H12.5C9.91 2 8.2 3.66 8.2 6.3v2.2H5.7v3.2h2.5V22h3.5V11.7h2.9l.46-3.2H11.7V6.6c0-.92.26-1.55 1.6-1.55h1.82V2Z" />
      </svg>
    )
  }
  return (
    <svg aria-hidden="true" className="provider-icon linkedin" viewBox="0 0 24 24">
      <path fill="currentColor" d="M5.2 7.2a2.1 2.1 0 1 0 0-4.2 2.1 2.1 0 0 0 0 4.2ZM3.4 9h3.6v12H3.4zM9.4 9h3.45v1.64h.05c.48-.9 1.65-1.84 3.4-1.84 3.64 0 4.32 2.4 4.32 5.52V21h-3.6v-5.92c0-1.41-.03-3.23-1.97-3.23-1.97 0-2.27 1.54-2.27 3.13V21H9.2V9z" />
    </svg>
  )
}
type LiveContextValue = { events: LiveEvent[]; connection: 'connected' | 'connecting' | 'disconnected' | 'signed-out' | 'unconfigured'; user: AppUser | null }

let accessToken: string | null = null
let refreshInFlight: Promise<string | null> | null = null
let onSessionExpired = () => {}
const AuthContext = createContext<AuthContextValue | null>(null)
const LiveContext = createContext<LiveContextValue>({ events: [], connection: 'signed-out', user: null })

function setMemoryAccessToken(token: string | null) {
  accessToken = token
}

function apiErrorMessage(detail: unknown, fallback: string): string {
  if (typeof detail === 'string' && detail.trim()) return detail
  if (Array.isArray(detail)) {
    const messages = detail.flatMap((issue) => {
      if (typeof issue !== 'object' || issue === null) return []
      const rawMessage = 'msg' in issue && typeof issue.msg === 'string' ? issue.msg : ''
      if (!rawMessage) return []
      const location = 'loc' in issue && Array.isArray(issue.loc)
        ? issue.loc.filter((part: unknown): part is string => typeof part === 'string' && part !== 'body').join(' ')
        : ''
      const fieldName = location.replace(/_/g, ' ')
      const field = fieldName ? `${fieldName}: ` : ''
      const message = rawMessage.startsWith('value is not a valid email address')
        ? 'Enter a valid email address.'
        : rawMessage === 'Field required'
          ? 'This field is required.'
          : rawMessage
      return [`${field}${message}`]
    })
    if (messages.length) return messages.join('; ')
  }
  return fallback
}

function refreshAccessToken(): Promise<string | null> {
  if (!API_URL) return Promise.resolve(null)
  if (refreshInFlight) return refreshInFlight
  refreshInFlight = (async () => {
    try {
      const response = await fetch(`${API_URL}/api/v1/auth/refresh`, { method: 'POST', credentials: 'include' })
      if (response.status === 401) {
        setMemoryAccessToken(null)
        return null
      }
      if (!response.ok) throw new Error(`Session refresh failed (${response.status}).`)
      const data = await response.json() as { access_token?: string }
      if (!data.access_token) throw new Error('The session response did not include an access token.')
      setMemoryAccessToken(data.access_token)
      return data.access_token
    } finally {
      refreshInFlight = null
    }
  })()
  return refreshInFlight
}

async function apiFetch<T>(path: string, init: RequestInit = {}, canRefresh = true): Promise<T> {
  if (!API_URL) throw new Error('Public API URL is not configured for this deployment.')
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  let response: Response
  try {
    response = await fetch(`${API_URL}/api/v1${path}`, {
      ...init,
      headers,
      credentials: 'include',
    })
  } catch (caught) {
    if (caught instanceof TypeError) {
      throw new Error('Cannot connect to the BLOODLINK API. Check its URL and availability.')
    }
    throw caught
  }
  if (response.status === 401 && canRefresh && accessToken && !path.startsWith('/auth/')) {
    const refreshed = await refreshAccessToken()
    if (refreshed) return apiFetch<T>(path, init, false)
    onSessionExpired()
  }
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null)
    const detail = typeof body === 'object' && body !== null && 'detail' in body ? body.detail : undefined
    throw new Error(apiErrorMessage(detail, `Request failed (${response.status})`))
  }
  return response.json() as Promise<T>
}

function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null)
  const [status, setStatus] = useState<SessionStatus>('loading')
  const [apiStatus, setApiStatus] = useState<ApiStatus>(API_URL ? 'checking' : 'unconfigured')
  const [apiError, setApiError] = useState('')
  const [currentToken, setCurrentToken] = useState<string | null>(null)

  const setSession = useCallback(async (token: string) => {
    setMemoryAccessToken(token)
    setCurrentToken(token)
    try {
      const currentUser = await apiFetch<AppUser>('/auth/me', {}, false)
      setUser(currentUser)
      setStatus('authenticated')
    } catch (error) {
      setMemoryAccessToken(null)
      setCurrentToken(null)
      setUser(null)
      setStatus('anonymous')
      throw error
    }
  }, [])

  const refreshSession = useCallback(async () => {
    if (!API_URL) {
      setMemoryAccessToken(null)
      setCurrentToken(null)
      setUser(null)
      setStatus('unconfigured')
      setApiStatus('unconfigured')
      setApiError('Set VITE_API_URL to the deployed HTTPS API origin.')
      return false
    }
    try {
      const token = await refreshAccessToken()
      if (!token) {
        setCurrentToken(null)
        setUser(null)
        setStatus('anonymous')
        return false
      }
      setCurrentToken(token)
      const currentUser = await apiFetch<AppUser>('/auth/me', {}, false)
      setUser(currentUser)
      setStatus('authenticated')
      return true
    } catch (error) {
      setMemoryAccessToken(null)
      setCurrentToken(null)
      setUser(null)
      setStatus('anonymous')
      throw error
    }
  }, [])

  const signOut = useCallback(async () => {
    try {
      if (API_URL) {
        const response = await fetch(`${API_URL}/api/v1/auth/logout`, { method: 'POST', credentials: 'include' })
        if (!response.ok) throw new Error('The server could not revoke this session.')
      }
    } finally {
      setMemoryAccessToken(null)
      setCurrentToken(null)
      setUser(null)
      setStatus(API_URL ? 'anonymous' : 'unconfigured')
    }
  }, [])

  useEffect(() => {
    const expire = () => {
      setMemoryAccessToken(null)
      setCurrentToken(null)
      setUser(null)
      setStatus('anonymous')
    }
    onSessionExpired = expire
    return () => {
      if (onSessionExpired === expire) onSessionExpired = () => {}
    }
  }, [])

  useEffect(() => {
    let active = true
    async function initializeSession() {
      if (!API_URL) {
        setStatus('unconfigured')
        setApiError('Set VITE_API_URL to the deployed HTTPS API origin.')
        return
      }
      try {
        const response = await fetch(`${API_URL}/api/v1/health`, { cache: 'no-store' })
        if (!response.ok) {
          const body: unknown = await response.json().catch(() => null)
          const detail = typeof body === 'object' && body !== null && 'detail' in body ? body.detail : undefined
          throw new Error(typeof detail === 'string' ? detail : `API health check failed (${response.status}).`)
        }
        const health = await response.json() as { status?: string; database?: string }
        if (health.status !== 'healthy' || health.database !== 'connected') {
          throw new Error('The API is reachable, but its database health check did not pass.')
        }
        if (!active) return
        setApiStatus('available')
        setApiError('')
        await refreshSession()
      } catch (error) {
        if (!active) return
        setMemoryAccessToken(null)
        setCurrentToken(null)
        setUser(null)
        setStatus('unavailable')
        setApiStatus('unavailable')
        setApiError(error instanceof TypeError
          ? 'Cannot reach the API. Verify its HTTPS URL and CORS configuration.'
          : error instanceof Error ? error.message : 'The API health check failed.')
      }
    }
    void initializeSession()
    return () => { active = false }
  }, [refreshSession])

  return <AuthContext.Provider value={{ user, status, apiStatus, apiError, accessToken: currentToken, setSession, refreshSession, signOut }}>{children}</AuthContext.Provider>
}

function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('Authentication context is missing.')
  return context
}

function useLive() {
  return useContext(LiveContext)
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider><Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/auth/callback" element={<OAuthCallbackPage />} />
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/donors" element={<ProtectedRoute><DonorsPage /></ProtectedRoute>} />
        <Route path="/requests" element={<ProtectedRoute><RequestsPage /></ProtectedRoute>} />
        <Route path="/messages" element={<ProtectedRoute><MessagesPage /></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
        <Route path="/help" element={<ProtectedRoute><HelpPage /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute requiredRole="administrator"><ComingSoonPage title="Admin Dashboard" /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes></AuthProvider>
    </BrowserRouter>
  )
}

function ProtectedRoute({ children, requiredRole }: { children: ReactNode; requiredRole?: string }) {
  const { status, user } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <main className="auth-loading" aria-live="polite">Checking your session…</main>
  if (status !== 'authenticated' || (requiredRole && user?.role !== requiredRole)) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }
  return children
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
  const location = useLocation()
  const { setSession } = useAuth()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLoading(true)
    const form = new FormData(event.currentTarget)
    try {
      const data = await apiFetch<{ access_token: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      }, false)
      await setSession(data.access_token)
      const target = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/dashboard'
      navigate(target, { replace: true })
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
    const password = String(form.get('password') || '')
    const confirmPassword = String(form.get('confirmPassword') || '')
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      setLoading(false)
      return
    }
    if (!form.get('termsAccepted')) {
      setError('Please accept the Terms of Service and Privacy Policy.')
      setLoading(false)
      return
    }
    try {
      await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ full_name: form.get('fullName'), email: form.get('email'), password, role: form.get('role') }),
      })
      navigate('/login?registered=1')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  return <AuthPage mode="register" onSubmit={submit} error={error} loading={loading} />
}

function AuthPage({ mode, onSubmit, error, loading }: { mode: 'login' | 'register'; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void; error: string; loading: boolean }) {
  const { apiStatus, apiError } = useAuth()
  const register = mode === 'register'
  const [providers, setProviders] = useState<Record<string, boolean>>({})
  const [providerError, setProviderError] = useState('')
  const [providerLoading, setProviderLoading] = useState<SocialProvider | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [searchParams] = useSearchParams()
  useEffect(() => {
    if (apiStatus !== 'available') return
    let active = true
    void apiFetch<{ providers?: Record<string, boolean> }>('/auth/providers', {}, false)
      .then((data) => {
        if (active) {
          const available = data.providers || {}
          setProviders(available)
          setProviderError(Object.values(available).some(Boolean) ? '' : 'Social sign-in is unavailable until provider credentials are configured.')
        }
      })
      .catch((caught: unknown) => {
        if (active) setProviderError(caught instanceof Error ? caught.message : 'Could not load sign-in providers')
      })
    return () => { active = false }
  }, [apiStatus])

  const authErrorMessages: Record<string, string> = {
    account_exists: 'An account already uses this email. Sign in with that account instead.',
    account_unavailable: 'This account is currently unavailable.',
    logout_failed: 'The server could not confirm logout. Your local session was cleared; please sign in again.',
    provider_email_unverified: 'Verify your email with the provider before continuing.',
    provider_failed: 'The provider could not complete sign-in. Please try again.',
    provider_profile_incomplete: 'The provider did not return the required identity details.',
    provider_unavailable: 'This sign-in provider is not configured yet.',
  }
  const callbackError = searchParams.get('auth_error')
  const registered = searchParams.get('registered') === '1'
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
          <p className="auth-intro">{register ? 'Create your secure account and connect with your local donation network.' : 'Access your donor network, requests, and messages securely.'}</p>
          {register && <label>Full name<input name="fullName" type="text" autoComplete="name" required minLength={2} placeholder="Alex Kumar" /></label>}
          <label>Email address<input name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></label>
          {register && <label>Account role<select name="role" defaultValue="donor"><option value="donor">Donor</option><option value="requester">Blood Requester</option><option value="hospital">Hospital Representative</option><option value="blood_bank">Blood Bank Representative</option></select></label>}
          <label className="password-label">Password<div className="password-input-wrap"><input name="password" type={showPassword ? 'text' : 'password'} required minLength={register ? 10 : 1} maxLength={128} autoComplete={register ? 'new-password' : 'current-password'} placeholder={register ? 'At least 10 characters' : 'Enter your password'} /><button className="password-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
          {register && <label className="password-label">Confirm password<div className="password-input-wrap"><input name="confirmPassword" type={showPassword ? 'text' : 'password'} required minLength={10} maxLength={128} autoComplete="new-password" placeholder="Re-enter your password" /></div></label>}
          {register && <label className="auth-checkbox" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem', fontWeight: 400 }}><input name="termsAccepted" type="checkbox" required style={{ width: 'auto' }} /><span>I agree to the BLOODLINK Terms of Service and Privacy Policy.</span></label>}
          {!register && <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}><label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem', fontWeight: 400, margin: 0 }}><input name="rememberMe" type="checkbox" defaultChecked style={{ width: 'auto' }} /><span>Remember me</span></label><Link className="forgot-link" to="/forgot-password">Forgot password?</Link></div>}
          {!register && registered && <p className="success-message" role="status">Your account is ready. Sign in to continue.</p>}
          {callbackError && <p className="form-error" role="alert">{authErrorMessages[callbackError] || 'Sign-in could not be completed.'}</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          {apiStatus === 'checking' && <p className="auth-info" role="status">Verifying the API and database connection…</p>}
          {apiStatus === 'unconfigured' && <p className="auth-info" role="status">Authentication is unavailable because this deployment has no API URL configured.</p>}
          {apiStatus === 'unavailable' && <p className="auth-info" role="alert">Authentication is temporarily unavailable. {apiError}</p>}
          <button className="auth-submit" type="submit" disabled={loading || apiStatus !== 'available'} aria-busy={loading || apiStatus === 'checking'}>
            {(loading || apiStatus === 'checking') && <LoaderCircle className="button-spinner" size={17} aria-hidden="true" />}
            {loading ? 'Please wait…' : apiStatus === 'checking' ? 'Checking connection…' : register ? 'Create account' : 'Sign in'}
          </button>
          <div className="auth-divider"><span>OR CONTINUE WITH</span></div>
          <div className="social-options">
            {(['google', 'facebook', 'linkedin'] as const).map((provider) => {
              const label = provider === 'google' ? 'Google' : provider === 'facebook' ? 'Facebook' : 'LinkedIn'
              const isLoading = providerLoading === provider
              const enabled = Boolean(apiStatus === 'available' && providers[provider] && !providerLoading)
              return <button className={`social-button ${provider}`} type="button" key={provider} disabled={!enabled} aria-busy={isLoading} title={enabled ? `Continue with ${label}` : `${label} sign-in is not configured or the API is unavailable`} onClick={() => { setProviderLoading(provider); window.location.assign(`${API_URL}/api/v1/auth/oauth/${provider}`) }}>
                {isLoading ? <LoaderCircle className="button-spinner" size={18} aria-hidden="true" /> : <SocialProviderIcon provider={provider} />}
                <span>{isLoading ? `Connecting to ${label}…` : `Continue with ${label}`}</span>
              </button>
            })}
          </div>
          {providerError && <p className="auth-info" role="status">{providerError}</p>}
          <p className="auth-switch">{register ? 'Already have an account?' : 'New to BLOODLINK?'} <Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create account'}</Link></p>
        </form>
      </section>
    </main>
  )
}

function ForgotPasswordPage() {
  const { apiStatus, apiError } = useAuth()
  const [email, setEmail] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setLoading(true)
    try {
      const result = await apiFetch<{ message: string }>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) })
      setNotice(result.message)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not request a password reset')
    } finally {
      setLoading(false)
    }
  }
  return <AuthFrame><form className="auth-form" onSubmit={submit}><p className="eyebrow">ACCOUNT RECOVERY</p><h1>Reset your password</h1><p className="auth-description">Enter your account email and we’ll send a one-time reset link if it’s registered.</p><label>Email address<input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>{apiStatus !== 'available' && <p className="auth-info" role={apiStatus === 'unavailable' ? 'alert' : 'status'}>{apiStatus === 'checking' ? 'Verifying the API and database connection…' : apiStatus === 'unconfigured' ? 'Password recovery is unavailable because this deployment has no API URL configured.' : `Password recovery is temporarily unavailable. ${apiError}`}</p>}{error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="auth-info" role="status">{notice}</p>}<button className="auth-submit" type="submit" disabled={loading || apiStatus !== 'available'} aria-busy={loading}>{loading && <LoaderCircle className="button-spinner" size={17} aria-hidden="true" />}{loading ? 'Sending…' : 'Send reset link'}</button><p className="auth-switch"><Link to="/login">Back to sign in</Link></p></form></AuthFrame>
}

function ResetPasswordPage() {
  const { apiStatus, apiError } = useAuth()
  const [searchParams] = useSearchParams()
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [token] = useState(() => searchParams.get('token') || '')
  useEffect(() => {
    if (token) window.history.replaceState({}, '', window.location.pathname)
  }, [token])
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setLoading(true)
    const form = new FormData(event.currentTarget)
    try {
      const result = await apiFetch<{ message: string }>('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password: form.get('password') }) })
      setNotice(result.message)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not reset the password')
    } finally {
      setLoading(false)
    }
  }
  return <AuthFrame><form className="auth-form" onSubmit={submit}><p className="eyebrow">ACCOUNT RECOVERY</p><h1>Choose a new password</h1>{!token ? <p className="form-error" role="alert">This reset link is missing its token. Request another link.</p> : <label className="password-label">New password<div className="password-input-wrap"><input name="password" type={showPassword ? 'text' : 'password'} required minLength={10} maxLength={128} autoComplete="new-password" placeholder="At least 10 characters" /><button className="password-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>}{apiStatus !== 'available' && <p className="auth-info" role={apiStatus === 'unavailable' ? 'alert' : 'status'}>{apiStatus === 'checking' ? 'Verifying the API and database connection…' : apiStatus === 'unconfigured' ? 'Password reset is unavailable because this deployment has no API URL configured.' : `Password reset is temporarily unavailable. ${apiError}`}</p>}{error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="auth-info" role="status">{notice}</p>}<button className="auth-submit" type="submit" disabled={loading || !token || apiStatus !== 'available' || Boolean(notice)} aria-busy={loading}>{loading && <LoaderCircle className="button-spinner" size={17} aria-hidden="true" />}{loading ? 'Saving…' : 'Reset password'}</button><p className="auth-switch"><Link to="/login">Back to sign in</Link></p></form></AuthFrame>
}

function AuthFrame({ children }: { children: ReactNode }) {
  return <main className="auth-shell"><section className="auth-brand-panel"><Link className="landing-brand auth-brand" to="/"><span><Droplets size={22} /></span>BLOODLINK</Link><div><h2>One connection can make a difference.</h2><p>Securely connect with a trusted donation network.</p></div></section><section className="auth-form-panel">{children}</section></main>
}

function VerifyEmailPage() {
  const { apiStatus } = useAuth()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const [status, setStatus] = useState<'verifying' | 'verified' | 'error' | 'idle'>(token ? 'verifying' : 'idle')
  const [message, setMessage] = useState('')
  const [resendEmail, setResendEmail] = useState('')
  const [resendNotice, setResendNotice] = useState('')
  const [resendError, setResendError] = useState('')
  const [resending, setResending] = useState(false)

  useEffect(() => {
    if (!token || apiStatus !== 'available') return
    let active = true
    setStatus('verifying')
    apiFetch<{ message: string }>(`/auth/verify-email?token=${encodeURIComponent(token)}`)
      .then((res) => {
        if (!active) return
        setStatus('verified')
        setMessage(res.message)
      })
      .catch((caught) => {
        if (!active) return
        setStatus('error')
        setMessage(caught instanceof Error ? caught.message : 'This verification link is invalid or expired.')
      })
    return () => { active = false }
  }, [token, apiStatus])

  async function resend(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setResendError('')
    setResendNotice('')
    setResending(true)
    try {
      const res = await apiFetch<{ message: string }>('/auth/send-verification', {
        method: 'POST',
        body: JSON.stringify({ email: resendEmail }),
      })
      setResendNotice(res.message)
    } catch (caught) {
      setResendError(caught instanceof Error ? caught.message : 'Could not resend verification email.')
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthFrame>
      <div className="auth-form">
        <p className="eyebrow">EMAIL VERIFICATION</p>
        <h1>{status === 'verified' ? 'Email verified' : 'Verify your email'}</h1>
        {status === 'verifying' && <p className="auth-info" role="status">Verifying your email address…</p>}
        {status === 'verified' && <p className="success-message" role="status">{message}</p>}
        {status === 'error' && <p className="form-error" role="alert">{message}</p>}
        {status !== 'verified' && (
          <form onSubmit={resend} style={{ display: 'grid', gap: '12px', marginTop: '8px' }}>
            <label>Resend verification email<input type="email" required autoComplete="email" placeholder="you@example.com" value={resendEmail} onChange={(e) => setResendEmail(e.target.value)} /></label>
            {resendError && <p className="form-error" role="alert">{resendError}</p>}
            {resendNotice && <p className="auth-info" role="status">{resendNotice}</p>}
            <button className="auth-submit" type="submit" disabled={resending || apiStatus !== 'available'}>
              {resending && <LoaderCircle className="button-spinner" size={17} aria-hidden="true" />}
              {resending ? 'Sending…' : 'Resend verification link'}
            </button>
          </form>
        )}
        <p className="auth-switch"><Link to="/login">Continue to sign in</Link></p>
      </div>
    </AuthFrame>
  )
}

function OAuthCallbackPage() {
  const navigate = useNavigate()
  const { apiStatus, status } = useAuth()
  const [searchParams] = useSearchParams()
  const providerError = searchParams.get('auth_error')
  useEffect(() => {
    if (providerError) {
      navigate(`/login?auth_error=${encodeURIComponent(providerError)}`, { replace: true })
      return
    }
    if (apiStatus === 'checking' || status === 'loading') return
    navigate(status === 'authenticated' ? '/dashboard' : '/login?auth_error=provider_failed', { replace: true })
  }, [apiStatus, navigate, providerError, status])
  return <main className="auth-callback" aria-live="polite">Completing your secure sign-in…</main>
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

function WorkspaceLayout({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [connection, setConnection] = useState<LiveContextValue['connection']>('connecting')
  const [events, setEvents] = useState<LiveEvent[]>([])
  const { user, status, accessToken, setSession, signOut } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    let stopped = false
    let socket: WebSocket | undefined
    let reconnectTimer: number | undefined
    let pingTimer: number | undefined
    let retries = 0
    let activeAccessToken = accessToken
    if (status === 'loading') return
    if (!API_URL || status === 'unconfigured') {
      setConnection('unconfigured')
      return
    }
    if (localStorage.getItem('bloodlink_live_notifications') === 'false') {
      setConnection('disconnected')
      return
    }
    if (status !== 'authenticated' || !activeAccessToken) {
      setConnection('signed-out')
      return
    }

    const connect = (token: string) => {
      if (stopped) return
      setConnection('connecting')
      const url = new URL('/api/v1/events/ws', API_URL)
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
      url.searchParams.set('token', token)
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
          try {
            const refreshed = await refreshAccessToken()
            if (!refreshed) throw new Error('Session expired')
            await setSession(refreshed)
            return
          } catch {
            setConnection('signed-out')
            return
          }
        }
        retries += 1
        if (retries <= 5) reconnectTimer = window.setTimeout(() => connect(activeAccessToken || ''), Math.min(1000 * 2 ** (retries - 1), 15000))
      }
    }
    connect(activeAccessToken)
    return () => {
      stopped = true
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer)
      if (pingTimer !== undefined) window.clearInterval(pingTimer)
      socket?.close()
    }
  }, [accessToken, setSession, status])

  const context = { events, connection, user }
  async function handleSignOut() {
    try {
      await signOut()
      navigate('/login', { replace: true })
    } catch {
      navigate('/login?auth_error=logout_failed', { replace: true })
    }
  }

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
              {user && <button className="signout-button" type="button" onClick={() => void handleSignOut()} aria-label="Sign out"><LogOut size={18} /><span>Sign out</span></button>}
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
  const { events, user } = useLive()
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
      if (user && data.items.length) {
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
