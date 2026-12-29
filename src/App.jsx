import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity, ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, Bell,
  BriefcaseBusiness, CalendarDays, Check, ChevronDown, CircleHelp, CreditCard,
  FileText, Filter, LayoutDashboard, LogOut, Menu, Moon, Plus, Search, Settings,
  ShieldCheck, Sparkles, Sun, Tag, Trash2, TrendingDown, TrendingUp, Wallet, X,
} from 'lucide-react'
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import './App.css'

const categories = ['Food', 'Shopping', 'Education', 'Transportation', 'Entertainment', 'Healthcare', 'Bills', 'Rent', 'Salary', 'Other']
const paymentMethods = ['Card', 'Cash', 'Bank transfer', 'Digital wallet', 'Other']
const colors = ['#7b6df0', '#39b98a', '#f4a64e', '#e87979', '#58a7d8', '#b77add', '#e5c454', '#5bc1bb', '#7794df', '#9296a4']
const navigation = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', icon: CreditCard },
  { id: 'analytics', label: 'Analytics', icon: Activity },
  { id: 'insights', label: 'AI insights', icon: Sparkles },
  { id: 'budgets', label: 'Budgets', icon: Wallet },
]
const blankTransaction = {
  title: '', amount: '', type: 'expense', category: 'Food',
  transaction_date: new Date().toISOString().slice(0, 10), description: '', payment_method: 'Card',
}

function money(value, compact = false) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: compact ? 0 : 2,
    notation: compact ? 'compact' : 'standard',
  }).format(Number(value) || 0)
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function displayDate(value, options) {
  return new Date(value).toLocaleDateString(undefined, options)
}

function getMonths(transactions, now) {
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1)
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    const value = transactions.filter((item) => item.type === 'expense' && item.transaction_date?.startsWith(key))
      .reduce((sum, item) => sum + Number(item.amount), 0)
    return { month: date.toLocaleDateString(undefined, { month: 'short' }), amount: value }
  })
}

function App() {
  const [session, setSession] = useState(null)
  const [today] = useState(() => new Date())
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured)
  const [authMode, setAuthMode] = useState('landing')
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' })
  const [recovery, setRecovery] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [page, setPage] = useState('dashboard')
  const [transactions, setTransactions] = useState([])
  const [budgets, setBudgets] = useState([])
  const [insights, setInsights] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState('')
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(blankTransaction)
  const [budgetForm, setBudgetForm] = useState(() => ({ category: 'Food', monthly_limit: '', month: monthKey(new Date()) }))
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [aiBusy, setAiBusy] = useState(false)
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('smart-expense-theme') === 'dark')
  const [mobileNav, setMobileNav] = useState(false)

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light'
    localStorage.setItem('smart-expense-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) setError(sessionError.message)
      setSession(data?.session ?? null)
      setAuthLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      setAuthLoading(false)
    })
    return () => subscription.unsubscribe()
  }, [])

  const loadData = useCallback(async () => {
    if (!session?.user) return
    await Promise.resolve()
    setLoading(true)
    setError('')
    const results = await Promise.all([
      supabase.from('transactions').select('*').order('transaction_date', { ascending: false }),
      supabase.from('budgets').select('*').order('month', { ascending: false }),
      supabase.from('ai_insights').select('*').order('created_at', { ascending: false }).limit(30),
    ])
    const failed = results.find((result) => result.error)
    if (failed) setError(failed.error.message)
    else {
      setTransactions(results[0].data ?? [])
      setBudgets(results[1].data ?? [])
      setInsights(results[2].data ?? [])
    }
    setLoading(false)
  }, [session])

  useEffect(() => {
    const task = window.setTimeout(() => { void loadData() }, 0)
    return () => window.clearTimeout(task)
  }, [loadData])

  const currentMonthKey = monthKey(today)
  const monthTransactions = useMemo(
    () => transactions.filter((item) => item.transaction_date?.startsWith(currentMonthKey)),
    [transactions, currentMonthKey],
  )
  const income = transactions.filter((item) => item.type === 'income').reduce((sum, item) => sum + Number(item.amount), 0)
  const expenses = transactions.filter((item) => item.type === 'expense').reduce((sum, item) => sum + Number(item.amount), 0)
  const monthIncome = monthTransactions.filter((item) => item.type === 'income').reduce((sum, item) => sum + Number(item.amount), 0)
  const monthExpenses = monthTransactions.filter((item) => item.type === 'expense').reduce((sum, item) => sum + Number(item.amount), 0)
  const chartData = getMonths(transactions, today)
  const categoryData = categories.map((name, index) => ({
    name,
    value: monthTransactions.filter((item) => item.type === 'expense' && item.category === name)
      .reduce((sum, item) => sum + Number(item.amount), 0),
    color: colors[index],
  })).filter((item) => item.value > 0)

  async function submitAuth(event) {
    event.preventDefault()
    setError(''); setNotice(''); setAuthBusy(true)
    let result
    if (authMode === 'signup') {
      result = await supabase.auth.signUp({ email: authForm.email, password: authForm.password, options: { data: { full_name: authForm.name } } })
    } else if (authMode === 'reset') {
      result = await supabase.auth.resetPasswordForEmail(authForm.email, { redirectTo: window.location.origin })
    } else {
      result = await supabase.auth.signInWithPassword({ email: authForm.email, password: authForm.password })
    }
    if (result.error) setError(result.error.message)
    else if (authMode === 'reset') setNotice('Password reset instructions are on their way.')
    else if (authMode === 'signup' && !result.data.session) setNotice('Check your email to confirm your account.')
    setAuthBusy(false)
  }

  async function updatePassword(event) {
    event.preventDefault()
    if (newPassword.length < 6) { setError('Use at least 6 characters for your new password.'); return }
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
    if (updateError) setError(updateError.message)
    else { setRecovery(false); setNewPassword(''); setNotice('Your password has been updated.'); setPage('settings') }
  }

  async function signOut() {
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) setError(signOutError.message)
    else { setTransactions([]); setBudgets([]); setInsights([]); setPage('dashboard') }
  }

  function openTransaction(item = null) {
    setEditing(item)
    setForm(item ? {
      title: item.title, amount: String(item.amount), type: item.type, category: item.category,
      transaction_date: item.transaction_date, description: item.description ?? '',
      payment_method: item.payment_method ?? 'Card',
    } : { ...blankTransaction, transaction_date: new Date().toISOString().slice(0, 10) })
    setModal('transaction')
  }

  async function saveTransaction(event) {
    event.preventDefault()
    const amount = Number(form.amount)
    if (!form.title.trim() || !Number.isFinite(amount) || amount <= 0) {
      setError('Enter a title and an amount greater than zero.')
      return
    }
    const payload = {
      user_id: session.user.id, title: form.title.trim(), amount, type: form.type,
      category: form.category, transaction_date: form.transaction_date,
      description: form.description.trim() || null, payment_method: form.payment_method,
    }
    const result = editing
      ? await supabase.from('transactions').update(payload).eq('id', editing.id)
      : await supabase.from('transactions').insert(payload)
    if (result.error) setError(result.error.message)
    else { setModal(''); setNotice(editing ? 'Transaction updated.' : 'Transaction added.'); await loadData() }
  }

  async function deleteTransaction(item) {
    if (!window.confirm(`Delete "${item.title}"? This can't be undone.`)) return
    const { error: deleteError } = await supabase.from('transactions').delete().eq('id', item.id)
    if (deleteError) setError(deleteError.message)
    else { setNotice('Transaction deleted.'); await loadData() }
  }

  async function saveBudget(event) {
    event.preventDefault()
    const amount = Number(budgetForm.monthly_limit)
    if (!Number.isFinite(amount) || amount <= 0) { setError('Enter a budget greater than zero.'); return }
    const { error: budgetError } = await supabase.from('budgets').upsert({
      user_id: session.user.id, category: budgetForm.category,
      monthly_limit: amount, month: `${budgetForm.month}-01`,
    }, { onConflict: 'user_id,category,month' })
    if (budgetError) setError(budgetError.message)
    else { setModal(''); setNotice('Budget saved.'); await loadData() }
  }

  async function runAi(action) {
    setAiBusy(true); setError('')
    const body = action === 'categorize'
      ? { action, description: `${form.title}. ${form.description}`.trim() }
      : { action, transactions: monthTransactions.map(({ title, amount, type, category, transaction_date }) => ({ title, amount, type, category, transaction_date })) }
    const { data, error: aiError } = await supabase.functions.invoke('financial-assistant', { body })
    if (aiError) setError(aiError.message || 'AI request failed. Check that the Edge Function is deployed and configured.')
    else if (action === 'categorize') {
      if (categories.includes(data?.category)) setForm((current) => ({ ...current, category: data.category }))
      else setError('AI did not return a valid category.')
    } else {
      setNotice(data?.message || 'Insight generated.')
      await loadData()
      setPage('insights')
    }
    setAiBusy(false)
  }

  if (!isSupabaseConfigured) return <SetupScreen />
  if (authLoading) return <div className="loading-screen"><div className="brand-mark"><Wallet size={21} /></div><span className="spinner" />Connecting securely</div>
  if (recovery) return <PasswordRecovery password={newPassword} setPassword={setNewPassword} submit={updatePassword} error={error} notice={notice} dismiss={() => { setError(''); setNotice('') }} />
  if (!session && authMode === 'landing') return <Landing setMode={setAuthMode} />
  if (!session) return <AuthScreen
    mode={authMode} setMode={setAuthMode} form={authForm} setForm={setAuthForm}
    submit={submitAuth} busy={authBusy} error={error} notice={notice}
    dismiss={() => { setError(''); setNotice('') }}
  />

  const filtered = transactions.filter((item) => (
    `${item.title} ${item.category} ${item.description ?? ''}`.toLowerCase().includes(query.toLowerCase())
    && (filter === 'all' || item.type === filter)
  ))
  return <div className="app-shell">
    {mobileNav && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <Brand />
      <div className="workspace-label">WORKSPACE</div>
      <nav className="side-nav" aria-label="Main navigation">
        {navigation.map(({ id, label, icon: Icon }) => <button key={id} className={`nav-link ${page === id ? 'active' : ''}`} onClick={() => { setPage(id); setMobileNav(false) }}><Icon size={18} /><span>{label}</span>{id === 'insights' && <span className="nav-ai"><i />AI</span>}</button>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-help"><span className="help-icon"><CircleHelp size={17} /></span><div><strong>Need a hand?</strong><small>Explore your money guide</small></div><ArrowRight size={15} /></div>
        <button className={`nav-link ${page === 'settings' ? 'active' : ''}`} onClick={() => setPage('settings')}><Settings size={18} /><span>Settings</span></button>
        <div className="profile-row"><div className="avatar">{(session.user.user_metadata?.full_name || session.user.email || 'U').slice(0, 1).toUpperCase()}</div><div className="profile-copy"><strong>{session.user.user_metadata?.full_name || 'Your account'}</strong><small>{session.user.email}</small></div><button className="icon-button" aria-label="Sign out" onClick={signOut}><LogOut size={16} /></button></div>
      </div>
    </aside>
    <main className="main-area">
      <header className="topbar"><button className="icon-button mobile-menu" aria-label="Open menu" onClick={() => setMobileNav(true)}><Menu size={19} /></button><div className="breadcrumb"><span>Workspace</span><span>/</span><strong>{navigation.find((item) => item.id === page)?.label || 'Settings'}</strong></div><div className="topbar-actions"><span className="secure-label"><ShieldCheck size={15} /> Your finances are private</span><button className="icon-button" aria-label="Toggle theme" onClick={() => setDarkMode(!darkMode)}>{darkMode ? <Sun size={18} /> : <Moon size={18} />}</button><button className="icon-button" aria-label="Notifications"><Bell size={18} /></button></div></header>
      {(error || notice) && <div className={`toast ${error ? 'toast-error' : ''}`} role="status"><span>{error || notice}</span><button aria-label="Dismiss" onClick={() => { setError(''); setNotice('') }}><X size={15} /></button></div>}
      <div className="page-content">{loading && <div className="data-loading"><span className="spinner" />Syncing your account</div>}
        {page === 'dashboard' && <Dashboard transactions={transactions} categoryData={categoryData} chartData={chartData} income={income} expenses={expenses} monthIncome={monthIncome} monthExpenses={monthExpenses} today={today} onAdd={() => openTransaction()} onPage={setPage} onAi={() => runAi('analyze')} aiBusy={aiBusy} />}
        {page === 'transactions' && <TransactionsPage items={filtered} query={query} setQuery={setQuery} filter={filter} setFilter={setFilter} onAdd={() => openTransaction()} onEdit={openTransaction} onDelete={deleteTransaction} />}
        {page === 'analytics' && <AnalyticsPage chartData={chartData} categoryData={categoryData} monthIncome={monthIncome} monthExpenses={monthExpenses} transactions={monthTransactions} />}
        {page === 'insights' && <InsightsPage insights={insights} onGenerate={runAi} busy={aiBusy} hasTransactions={transactions.length > 0} />}
        {page === 'budgets' && <BudgetsPage budgets={budgets} transactions={monthTransactions} today={today} currentMonthKey={currentMonthKey} onAdd={() => { setBudgetForm({ category: 'Food', monthly_limit: '', month: currentMonthKey }); setModal('budget') }} />}
        {page === 'settings' && <SettingsPage user={session.user} darkMode={darkMode} setDarkMode={setDarkMode} signOut={signOut} />}
      </div>
    </main>
    {modal === 'transaction' && <TransactionModal form={form} setForm={setForm} editing={editing} onClose={() => setModal('')} onSubmit={saveTransaction} onCategorize={() => runAi('categorize')} aiBusy={aiBusy} />}
    {modal === 'budget' && <BudgetModal form={budgetForm} setForm={setBudgetForm} onClose={() => setModal('')} onSubmit={saveBudget} />}
  </div>
}

function Brand({ light = false }) {
  return <div className={`brand ${light ? 'brand-light' : ''}`}><span className="brand-mark"><Wallet size={20} /></span><span>pennywise</span></div>
}

function SetupScreen() {
  return <div className="setup-screen"><section className="setup-card"><Brand /><span className="setup-icon"><ShieldCheck size={25} /></span><span className="eyebrow">ONE QUICK SETUP</span><h1>Connect your private workspace</h1><p>Add your Supabase project's public URL and anon key to a local <code>.env.local</code> file to continue.</p><pre>VITE_SUPABASE_URL=https://your-project.supabase.co<br />VITE_SUPABASE_ANON_KEY=your-public-anon-key</pre><div className="setup-note"><ShieldCheck size={17} /><span>Never use a service-role key in the browser. The public anon key is protected by database Row Level Security.</span></div><div className="setup-foot">Restart the dev server after setting the environment values.</div></section></div>
}

function Landing({ setMode }) {
  return <div className="landing-page"><header className="landing-header"><Brand /><nav><a href="#features">How it helps</a><button className="text-button" onClick={() => setMode('login')}>Sign in</button><button className="primary-button" onClick={() => setMode('signup')}>Get started <ArrowRight size={15} /></button></nav></header><main><section className="landing-hero"><div className="landing-copy"><span className="eyebrow"><Sparkles size={13} /> A CALMER WAY TO MANAGE MONEY</span><h1>Make room for<br /><em>money clarity.</em></h1><p>Keep track of spending, understand your habits, and make your next money decision with a little more confidence.</p><div className="landing-cta"><button className="primary-button" onClick={() => setMode('signup')}>Create your account <ArrowRight size={16} /></button><button className="landing-login" onClick={() => setMode('login')}>Already have an account? <strong>Sign in</strong></button></div><div className="landing-trust"><ShieldCheck size={15} /> Private by design <i /> Your data stays yours</div></div><div className="landing-art" aria-hidden="true"><div className="art-glow" /><div className="art-card"><div className="art-card-head">YOUR MONEY, IN FOCUS <span>•••</span></div><h2>A clearer picture,<br />one day at a time.</h2><div className="art-chart">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ height: `${27 + ((i * 17 + 21) % 66)}%` }} />)}</div><div className="art-legend"><span>Income</span><span>Spending</span></div></div><div className="art-float"><Sparkles size={17} /><span><strong>Helpful insights</strong><small>When you need them</small></span></div></div></section><section id="features" className="landing-features"><article><span><Activity size={18} /></span><strong>Understand your spending</strong><p>Clear charts from your own transactions.</p></article><article><span><Wallet size={18} /></span><strong>Plan without pressure</strong><p>Set flexible budgets and track your progress.</p></article><article><span><Sparkles size={18} /></span><strong>Thoughtful AI insights</strong><p>Helpful observations, never financial guarantees.</p></article></section><footer className="landing-footer">Smart Expense Tracker <span>Secure, personal, and yours.</span></footer></main></div>
}

function AuthScreen({ mode, setMode, form, setForm, submit, busy, error, notice, dismiss }) {
  const signup = mode === 'signup'
  const reset = mode === 'reset'
  return <div className="auth-page"><section className="auth-side"><Brand light /><div className="auth-message"><Sparkles size={21} /><h2>Money feels better<br />when it's in focus.</h2><p>A calmer way to see where your money goes, and where it can take you.</p></div><small>© 2025 Smart Expense Tracker</small></section><section className="auth-form-side"><div className="auth-form-wrap"><button className="back-link" onClick={() => setMode('landing')}><ArrowLeft size={14} /> Back</button><span className="eyebrow">{signup ? 'GET STARTED' : reset ? 'ACCOUNT RECOVERY' : 'WELCOME BACK'}</span><h1>{signup ? 'Create your account' : reset ? 'Reset your password' : 'Good to see you again'}</h1><p className="auth-subtitle">{signup ? 'Your finances, all in one peaceful place.' : reset ? 'We’ll email you a secure password reset link.' : 'Sign in to pick up right where you left off.'}</p>{(error || notice) && <div className={`auth-alert ${error ? 'toast-error' : ''}`}>{error || notice}<button onClick={dismiss} aria-label="Dismiss"><X size={14} /></button></div>}<form onSubmit={submit} className="auth-form">{signup && <label>Full name<input required autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="How should we call you?" /></label>}<label>Email address<input required type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></label>{!reset && <label><span className="label-line">Password {!signup && <button type="button" className="text-button" onClick={() => setMode('reset')}>Forgot password?</button>}</span><input required type="password" minLength={6} autoComplete={signup ? 'new-password' : 'current-password'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="At least 6 characters" /></label>}<button className="primary-button auth-submit" disabled={busy}>{busy ? 'Please wait…' : reset ? 'Send reset link' : signup ? 'Create account' : 'Sign in'} <ArrowRight size={15} /></button></form><div className="auth-switch">{signup ? 'Already have an account?' : 'New to Pennywise?'} <button className="text-button" onClick={() => { setMode(signup ? 'login' : 'signup'); dismiss() }}>{signup ? 'Sign in' : 'Create an account'}</button></div><div className="auth-safe"><ShieldCheck size={15} />Your data is encrypted and private</div></div></section></div>
}

function PasswordRecovery({ password, setPassword, submit, error, notice, dismiss }) {
  return <div className="auth-page"><section className="auth-side"><Brand light /><div className="auth-message"><ShieldCheck size={21} /><h2>Secure your account.</h2><p>Choose a new password to get back to your money overview.</p></div></section><section className="auth-form-side"><div className="auth-form-wrap"><span className="eyebrow">ACCOUNT RECOVERY</span><h1>Choose a new password</h1>{(error || notice) && <div className={`auth-alert ${error ? 'toast-error' : ''}`}>{error || notice}<button onClick={dismiss} aria-label="Dismiss"><X size={14} /></button></div>}<form onSubmit={submit} className="auth-form"><label>New password<input required type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" /></label><button className="primary-button auth-submit"><Check size={15} /> Update password</button></form></div></section></div>
}

function PageTitle({ eyebrow, title, description, action }) {
  return <div className="page-title"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action}</div>
}

function SummaryCard({ title, value, icon: Icon, tone, meta }) {
  return <article className="summary-card"><div className="summary-head"><span>{title}</span><i className={`summary-icon ${tone}`}><Icon size={17} /></i></div><strong>{value}</strong><small>{meta}</small></article>
}

function Dashboard({ transactions, categoryData, chartData, income, expenses, monthIncome, monthExpenses, today, onAdd, onPage, onAi, aiBusy }) {
  const recent = transactions.slice(0, 5)
  return <>
    <PageTitle eyebrow={displayDate(today, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()} title="Your money, at a glance." description="A little clarity goes a long way." action={<button className="primary-button" onClick={onAdd}><Plus size={16} /> Add transaction</button>} />
    <section className="summary-grid"><SummaryCard title="Total balance" value={money(income - expenses, true)} icon={Wallet} tone="violet" meta="Income minus expenses" /><SummaryCard title="Total income" value={money(income, true)} icon={ArrowDownLeft} tone="green" meta={`${money(monthIncome, true)} this month`} /><SummaryCard title="Total expenses" value={money(expenses, true)} icon={ArrowUpRight} tone="orange" meta={`${money(monthExpenses, true)} this month`} /><SummaryCard title="Monthly savings" value={money(monthIncome - monthExpenses, true)} icon={TrendingUp} tone="blue" meta={monthIncome ? `${Math.round((monthIncome - monthExpenses) / monthIncome * 100)}% of monthly income` : 'No income recorded this month'} /></section>
    <section className="dashboard-grid"><div className="panel"><div className="panel-heading"><div><h2>Spending overview</h2><p>Your expenses over the last 6 months</p></div><button className="select-pill" onClick={() => onPage('analytics')}>Last 6 months <ChevronDown size={13} /></button></div>{chartData.some((item) => item.amount) ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}><defs><linearGradient id="spendingFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8071ef" stopOpacity={0.19} /><stop offset="100%" stopColor="#8071ef" stopOpacity={0.01} /></linearGradient></defs><CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 5" /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} dy={10} /><YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} tickFormatter={(value) => money(value, true)} /><Tooltip formatter={(value) => [money(value), 'Expenses']} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10 }} /><Area type="monotone" dataKey="amount" stroke="#8071ef" strokeWidth={2.5} fill="url(#spendingFill)" /></AreaChart></ResponsiveContainer></div> : <EmptyState icon={Activity} title="Your spending story starts here" message="Add your first transaction to see monthly trends." compact />}</div>
      <div className="panel category-panel"><div className="panel-heading"><div><h2>Where it goes</h2><p>Spending by category this month</p></div><button className="icon-button" aria-label="View analytics" onClick={() => onPage('analytics')}><ArrowRight size={16} /></button></div>{categoryData.length ? <><div className="donut-area"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={62} outerRadius={82} paddingAngle={3} stroke="none">{categoryData.map((item) => <Cell key={item.name} fill={item.color} />)}</Pie><Tooltip formatter={(value) => money(value)} /></PieChart></ResponsiveContainer><div className="donut-center"><strong>{money(monthExpenses, true)}</strong><span>this month</span></div></div><div className="category-legend">{categoryData.slice(0, 4).map((item) => <div key={item.name}><span><i style={{ background: item.color }} />{item.name}</span><strong>{money(item.value, true)}</strong></div>)}</div></> : <EmptyState icon={Tag} title="No categories yet" message="Categories appear as you add expenses." compact />}</div></section>
    <section className="panel recent-panel"><div className="panel-heading"><div><h2>Recent transactions</h2><p>Your latest money movements</p></div><button className="link-button" onClick={() => onPage('transactions')}>View all <ArrowRight size={14} /></button></div>{recent.length ? <TransactionTable items={recent} compact /> : <EmptyState icon={CreditCard} title="A fresh start" message="You don't have transactions yet. Add one to see it here." action={<button className="secondary-button" onClick={onAdd}><Plus size={14} /> Add your first transaction</button>} />}</section>
    <section className="ai-banner"><span className="ai-orb"><Sparkles size={19} /></span><div className="ai-copy"><small>YOUR PERSONAL MONEY ASSISTANT</small><h3>A little insight can make a big difference.</h3><p>Get a clear, personalized read on your spending this month.</p></div><button className="secondary-button" disabled={!transactions.length || aiBusy} onClick={onAi}><Sparkles size={15} />{aiBusy ? 'Thinking…' : 'Get my insights'}<ArrowRight size={14} /></button></section>
  </>
}

function TransactionsPage({ items, query, setQuery, filter, setFilter, onAdd, onEdit, onDelete }) {
  return <><PageTitle eyebrow="YOUR ACTIVITY" title="Transactions" description="Every little detail, all in one place." action={<button className="primary-button" onClick={onAdd}><Plus size={16} /> Add transaction</button>} /><section className="panel transactions-panel"><div className="transaction-toolbar"><div className="search-box"><Search size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search transactions" /></div><div className="filter-group"><Filter size={14} /><select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter transaction type"><option value="all">All activity</option><option value="income">Income</option><option value="expense">Expenses</option></select></div></div>{items.length ? <TransactionTable items={items} onEdit={onEdit} onDelete={onDelete} /> : <EmptyState icon={Search} title="No transactions found" message={query || filter !== 'all' ? 'Try another search or clear the filter.' : 'Your transactions will show up here once you add them.'} action={!query && filter === 'all' && <button className="secondary-button" onClick={onAdd}><Plus size={14} /> Add transaction</button>} />}</section></>
}

function TransactionTable({ items, onEdit, onDelete, compact = false }) {
  return <div className="table-scroll"><table className="transaction-table"><thead><tr><th>TRANSACTION</th><th>CATEGORY</th><th>DATE</th><th>PAYMENT</th><th className="amount-cell">AMOUNT</th>{!compact && <th />}</tr></thead><tbody>{items.map((item, index) => <tr key={item.id}><td><div className="transaction-name"><span className={`transaction-icon icon-${index % 5}`}>{item.type === 'income' ? <ArrowDownLeft size={15} /> : <CreditCard size={15} />}</span><span><strong>{item.title}</strong><small>{item.description || (item.type === 'income' ? 'Money received' : 'Expense')}</small></span></div></td><td><span className="category-chip">{item.category}</span></td><td className="muted-cell">{displayDate(`${item.transaction_date}T12:00:00`, { month: 'short', day: 'numeric' })}</td><td className="muted-cell">{item.payment_method || '—'}</td><td className={`amount-cell ${item.type === 'income' ? 'income-value' : ''}`}>{item.type === 'income' ? '+' : '−'}{money(item.amount)}</td>{!compact && <td><div className="row-actions"><button title="Edit transaction" aria-label={`Edit ${item.title}`} onClick={() => onEdit(item)}><Settings size={14} /></button><button title="Delete transaction" aria-label={`Delete ${item.title}`} onClick={() => onDelete(item)}><Trash2 size={14} /></button></div></td>}</tr>)}</tbody></table></div>
}

function AnalyticsPage({ chartData, categoryData, monthIncome, monthExpenses, transactions }) {
  const previous = chartData.at(-2)?.amount || 0
  const change = previous ? Math.round((monthExpenses - previous) / previous * 100) : null
  return <><PageTitle eyebrow="YOUR MONEY, IN PERSPECTIVE" title="Analytics" description="Patterns and progress, without the spreadsheets." /><section className="summary-grid analytics-summary"><SummaryCard title="Income this month" value={money(monthIncome)} icon={ArrowDownLeft} tone="green" meta="Recorded transactions" /><SummaryCard title="Expenses this month" value={money(monthExpenses)} icon={ArrowUpRight} tone="orange" meta="Recorded transactions" /><SummaryCard title="Month-over-month" value={change === null ? '—' : `${change > 0 ? '+' : ''}${change}%`} icon={change > 0 ? TrendingUp : TrendingDown} tone="violet" meta="Expense change vs last month" /></section><section className="panel"><div className="panel-heading"><div><h2>Monthly spending</h2><p>Expense totals over the last 6 months</p></div></div>{chartData.some((item) => item.amount) ? <div className="analytics-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData}><defs><linearGradient id="analyticsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8071ef" stopOpacity={0.2} /><stop offset="100%" stopColor="#8071ef" stopOpacity={0.01} /></linearGradient></defs><CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 5" /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} tickFormatter={(value) => money(value, true)} /><Tooltip formatter={(value) => [money(value), 'Expenses']} /><Area type="monotone" dataKey="amount" stroke="#8071ef" strokeWidth={2.5} fill="url(#analyticsFill)" /></AreaChart></ResponsiveContainer></div> : <EmptyState icon={Activity} title="Nothing to chart just yet" message="A few transactions will bring your monthly trends to life." />}</section><section className="analytics-lower"><div className="panel"><div className="panel-heading"><div><h2>Category breakdown</h2><p>Where this month's expenses went</p></div></div>{categoryData.length ? categoryData.map((item) => <div className="breakdown-row" key={item.name}><div className="breakdown-label"><i style={{ background: item.color }} />{item.name}<strong>{money(item.value)}</strong></div><div className="progress-track"><span style={{ width: `${Math.round(item.value / monthExpenses * 100)}%`, background: item.color }} /></div></div>) : <EmptyState icon={Tag} title="No expense categories yet" message="Your breakdown appears after you record expenses." compact />}</div><div className="panel analytics-note"><CalendarDays size={20} /><span className="eyebrow">YOUR MONTH SO FAR</span><h3>{transactions.length ? `${transactions.length} transaction${transactions.length === 1 ? '' : 's'} recorded` : 'A clean slate'}</h3><p>{transactions.length ? 'Keep logging transactions for a more complete picture.' : 'Record your first transaction to understand your money.'}</p></div></section></>
}

function InsightsPage({ insights, onGenerate, busy, hasTransactions }) {
  return <><PageTitle eyebrow="A FRESH PERSPECTIVE" title="AI insights" description="Observations based on your transactions—not financial advice." action={<div className="insight-actions"><button className="secondary-button" disabled={!hasTransactions || busy} onClick={() => onGenerate('monthly-report')}><FileText size={14} /> Monthly report</button><button className="secondary-button" disabled={!hasTransactions || busy} onClick={() => onGenerate('alerts')}><Bell size={14} /> Check changes</button><button className="primary-button" disabled={!hasTransactions || busy} onClick={() => onGenerate('analyze')}><Sparkles size={14} /> Analyze spending</button></div>} /><div className="ai-disclaimer"><ShieldCheck size={15} />AI observations are informational suggestions, not guaranteed financial advice.</div>{insights.length ? <div className="insight-list">{insights.map((item) => <article className="panel insight-card" key={item.id}><div className="insight-heading"><span><Sparkles size={14} />{item.insight_type || 'Spending summary'}</span><time>{displayDate(item.created_at, { month: 'long', day: 'numeric' })}</time></div><p>{item.insight_text}</p></article>)}</div> : <section className="panel"><EmptyState icon={Sparkles} title={hasTransactions ? 'Your first insight is one click away' : 'Start with a few transactions'} message={hasTransactions ? 'Ask Pennywise to look for helpful patterns in your spending.' : 'Once you have transactions, you can get a personalized AI summary.'} action={hasTransactions && <button className="secondary-button" onClick={() => onGenerate('analyze')}><Sparkles size={14} /> Generate my first insight</button>} /></section>}</>
}

function BudgetsPage({ budgets, transactions, today, currentMonthKey, onAdd }) {
  const current = budgets.filter((item) => item.month?.startsWith(currentMonthKey))
  const spent = transactions.filter((item) => item.type === 'expense').reduce((result, item) => ({ ...result, [item.category]: (result[item.category] || 0) + Number(item.amount) }), {})
  return <><PageTitle eyebrow="PLAN WITH INTENTION" title="Monthly budgets" description="Set a gentle limit for the categories that matter to you." action={<button className="primary-button" onClick={onAdd}><Plus size={15} /> Set a budget</button>} /><div className="budget-month"><CalendarDays size={15} />{displayDate(today, { month: 'long', year: 'numeric' })}</div>{current.length ? <div className="budget-grid">{current.map((item) => { const used = spent[item.category] || 0; const limit = Number(item.monthly_limit); const percent = limit ? Math.min(100, Math.round(used / limit * 100)) : 0; const over = used > limit; return <article className="panel budget-card" key={item.id}><div className="budget-top"><span className="budget-icon"><Tag size={16} /></span><span className={`budget-status ${over ? 'over' : ''}`}>{over ? 'Over budget' : `${percent}% used`}</span></div><h3>{item.category}</h3><div className="budget-figures"><strong>{money(used)}</strong><span>of {money(limit)}</span></div><div className="progress-track"><span className={over ? 'over' : ''} style={{ width: `${percent}%` }} /></div><small>{over ? `${money(used - limit)} over your limit` : `${money(Math.max(0, limit - used))} left to spend`}</small></article> })}</div> : <section className="panel"><EmptyState icon={Wallet} title="Give your money a little direction" message="Create a monthly category budget to keep spending on track." action={<button className="secondary-button" onClick={onAdd}><Plus size={14} /> Create a budget</button>} /></section>}<div className="budget-tip"><Sparkles size={16} /><p><strong>A budget is a guide, not a rule.</strong> Adjust your limits as you learn what works for you.</p></div></>
}

function SettingsPage({ user, darkMode, setDarkMode, signOut }) {
  return <><PageTitle eyebrow="YOUR SPACE" title="Settings" description="Your account and preferences." /><div className="settings-layout"><section className="panel settings-panel"><div className="settings-section-head"><span><BriefcaseBusiness size={17} /></span><div><h2>Account details</h2><p>Your sign-in information</p></div></div><div className="settings-detail"><span>Full name</span><strong>{user.user_metadata?.full_name || 'Not set'}</strong></div><div className="settings-detail"><span>Email address</span><strong>{user.email}</strong></div><div className="settings-detail"><span>Account created</span><strong>{displayDate(user.created_at)}</strong></div></section><section className="panel settings-panel"><div className="settings-section-head"><span><Sun size={17} /></span><div><h2>Appearance</h2><p>Make Pennywise feel like yours</p></div></div><div className="settings-toggle-row"><div><strong>Dark mode</strong><small>Use a softer palette in low light</small></div><button className={`toggle ${darkMode ? 'toggle-on' : ''}`} role="switch" aria-checked={darkMode} aria-label="Toggle dark mode" onClick={() => setDarkMode(!darkMode)}><span /></button></div></section><section className="panel settings-panel"><div className="settings-section-head"><span><ShieldCheck size={17} /></span><div><h2>Privacy & security</h2><p>Your financial data belongs to you</p></div></div><p className="privacy-copy">Your account is protected by Supabase authentication and row-level security. Only you can access your transaction records.</p><button className="secondary-button" onClick={signOut}><LogOut size={14} /> Sign out</button></section></div></>
}

function TransactionModal({ form, setForm, editing, onClose, onSubmit, onCategorize, aiBusy }) {
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  return <Modal onClose={onClose} title={editing ? 'Edit transaction' : 'Add a transaction'} subtitle="A little money moment"><form className="modal-form" onSubmit={onSubmit}><label>Transaction title<input required maxLength={100} value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Weekly groceries" /></label><div className="form-grid"><label>Amount<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => set('amount', e.target.value)} placeholder="0.00" /></label><label>Type<select value={form.type} onChange={(e) => set('type', e.target.value)}><option value="expense">Expense</option><option value="income">Income</option></select></label></div><div className="form-grid"><label>Category<div className="input-action"><select value={form.category} onChange={(e) => set('category', e.target.value)}>{categories.map((category) => <option key={category}>{category}</option>)}</select>{form.type === 'expense' && <button type="button" title="Suggest category with AI" disabled={aiBusy || !`${form.title}${form.description}`.trim()} onClick={onCategorize}><Sparkles size={15} /></button>}</div></label><label>Date<input required type="date" value={form.transaction_date} onChange={(e) => set('transaction_date', e.target.value)} /></label></div><label>Description <span className="optional">(optional)</span><textarea rows="3" maxLength={500} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="Add a note…" /></label><label>Payment method<select value={form.payment_method} onChange={(e) => set('payment_method', e.target.value)}>{paymentMethods.map((method) => <option key={method}>{method}</option>)}</select></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button">{editing ? <Check size={15} /> : <Plus size={15} />}{editing ? 'Save changes' : 'Add transaction'}</button></div></form></Modal>
}

function BudgetModal({ form, setForm, onClose, onSubmit }) {
  return <Modal onClose={onClose} title="Set a monthly budget" subtitle="A plan that feels right"><form className="modal-form" onSubmit={onSubmit}><label>Category<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{categories.filter((item) => item !== 'Salary').map((item) => <option key={item}>{item}</option>)}</select></label><label>Monthly limit<input required type="number" min="0.01" step="0.01" value={form.monthly_limit} onChange={(e) => setForm({ ...form, monthly_limit: e.target.value })} placeholder="0.00" /></label><label>Month<input required type="month" value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} /></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button"><Check size={15} /> Save budget</button></div></form></Modal>
}

function Modal({ title, subtitle, children, onClose }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><div className="modal-card" role="dialog" aria-modal="true"><div className="modal-heading"><div><span className="eyebrow">{subtitle}</span><h2>{title}</h2></div><button className="icon-button" aria-label="Close" onClick={onClose}><X size={17} /></button></div>{children}</div></div>
}

function EmptyState({ icon: Icon, title, message, action, compact = false }) {
  return <div className={`empty-state ${compact ? 'empty-compact' : ''}`}><span><Icon size={18} /></span><h3>{title}</h3><p>{message}</p>{action}</div>
}

export default App
