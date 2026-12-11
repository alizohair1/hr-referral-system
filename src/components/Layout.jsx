import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { LayoutDashboard, FilePlus2, Inbox, Users, LogOut, ListChecks, TableProperties, PlusCircle, SlidersHorizontal } from 'lucide-react'
import { Pot } from './Mascot'

const navByRole = {
  bl: [
    { to: '/bl',           label: 'Dashboard',       short: 'Home',  icon: LayoutDashboard, end: true },
    { to: '/bl/refer',     label: 'Refer candidate', short: 'Refer', icon: FilePlus2 },
    { to: '/bl/referrals', label: 'My referrals',    short: 'Mine',  icon: ListChecks },
    { to: '/bl/inbox',     label: 'OJE Inbox',       short: 'OJE',   icon: Inbox },
  ],
  hr: [
    { to: '/hr',               label: 'Dashboard',          short: 'Home',   icon: LayoutDashboard, end: true },
    { to: '/hr/board',         label: 'Pipeline',           short: 'Board',  icon: Inbox },
    { to: '/hr/applications',  label: 'All applications',   short: 'All',    icon: TableProperties },
    { to: '/hr/create',  label: 'Create application', short: 'Create', icon: PlusCircle },
    { to: '/hr/forms',   label: 'Form fields',        short: 'Forms',  icon: SlidersHorizontal },
  ],
  ol: [
    { to: '/ol',        label: 'My candidates',      short: 'Mine',   icon: ListChecks, end: true },
    { to: '/ol/create', label: 'Create application', short: 'Create', icon: PlusCircle },
  ],
  admin: [
    { to: '/admin',            label: 'Admin',              short: 'Admin',  icon: Users,          end: true },
    { to: '/hr',               label: 'HR view',            short: 'HR',     icon: LayoutDashboard, end: true },
    { to: '/hr/board',         label: 'Pipeline',           short: 'Board',  icon: Inbox },
    { to: '/hr/applications',  label: 'All applications',   short: 'All',    icon: TableProperties },
    { to: '/hr/create',        label: 'Create application', short: 'Create', icon: PlusCircle },
    { to: '/bl',               label: 'BL view',            short: 'BL',     icon: ListChecks,      end: true },
    { to: '/bl/inbox',         label: 'OJE Inbox',          short: 'OJE',    icon: Inbox },
  ],
}

export default function Layout() {
  const { profile, signOut } = useAuth()
  const nav = useNavigate()
  const { pathname } = useLocation()
  const items = navByRole[profile?.role] || []

  async function out() { await signOut(); nav('/login') }

  const brand = (
    <div className="flex items-center gap-2">
      <Pot size={46} />
      <div className="leading-tight">
        <div className="font-display text-lg font-800">Referral Desk</div>
        <div className="text-[10px] font-600 uppercase tracking-widest text-glow">{profile?.role} workspace</div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen lg:flex">
      {/* desktop sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 m-3 mr-0 h-[calc(100vh-1.5rem)] sticky top-3 rounded-3xl bg-ink text-paper flex-col">
        <div className="px-5 py-5">{brand}</div>
        <nav className="flex-1 overflow-auto px-3 space-y-1 stagger">
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 text-sm font-600 rounded-2xl transition-all duration-200 ${
                  isActive ? 'bg-glow text-ink shadow-lg shadow-glow/25' : 'text-white/65 hover:bg-white/10 hover:text-white hover:translate-x-1'
                }`}>
              <Icon size={18} /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-white/10">
          <div className="px-3 py-2 text-sm">
            <div className="font-600 truncate">{profile?.full_name}</div>
            <div className="text-white/50 text-xs truncate">{profile?.email}</div>
          </div>
          <button onClick={out}
            className="w-full flex items-center gap-3 px-3 py-2.5 text-sm text-white/65 rounded-2xl hover:bg-white/10 hover:text-white transition">
            <LogOut size={17} /> Sign out
          </button>
        </div>
      </aside>

      {/* phone: top bar + bottom tabs */}
      <div className="lg:hidden sticky top-0 z-30 bg-ink text-paper px-4 py-2.5 flex items-center justify-between rounded-b-3xl">
        {brand}
        <button onClick={out} aria-label="Sign out" className="p-2 text-white/70"><LogOut size={20} /></button>
      </div>
      <nav className="lg:hidden fixed bottom-2 inset-x-2 z-30 flex overflow-x-auto rounded-3xl bg-ink text-paper p-1.5 shadow-2xl">
        {items.map(({ to, short, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) =>
              `flex-1 min-w-[58px] flex flex-col items-center gap-0.5 py-1.5 rounded-2xl text-[10px] font-600 transition-all ${
                isActive ? 'bg-glow text-ink' : 'text-white/60'
              }`}>
            <Icon size={19} /> {short}
          </NavLink>
        ))}
      </nav>

      <main className="flex-1 min-w-0">
        {/* key restarts the entrance animation on each page */}
        <div key={pathname} className="max-w-6xl mx-auto px-4 sm:px-8 pt-6 lg:py-8 pb-28 rise"><Outlet /></div>
      </main>
    </div>
  )
}
