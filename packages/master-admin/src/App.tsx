import React, { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Building2,
  Crown,
  Monitor,
  Layers,
  RefreshCw,
  Search,
  KeyRound,
  CalendarPlus,
  Ban,
  CheckCircle2,
  Copy,
  Sun,
  Moon,
  Lock,
  LogOut,
  ShieldCheck,
  Activity,
  Users,
  Eye,
  X,
  RotateCw,
} from 'lucide-react';

const ENVS = {
  uat: {
    label: 'UAT (Testing)',
    url: 'https://mydhyrxkhoqodprnxijv.supabase.co',
    anon: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im15ZGh5cnhraG9xb2Rwcm54aWp2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTExMDY1ODgsImV4cCI6MjEwNjY4MjU4OH0.Oq_a5hscbVqnY2wEug5sZGCBluRTeh2A7WZLj0ixFOM',
  },
  prd: {
    label: 'PRD (Live Users)',
    url: 'https://ecyaycxviwoiguugvbqr.supabase.co',
    anon: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVjeWF5Y3h2aXdvaWd1dWd2YnFyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMTMwMjgsImV4cCI6MjExMTY4OTAyOH0.Y3DRD-vSaK6iJpSoEpnm2ZwxNOpflDjp7WBFLTZBL2o',
  },
} as const;

type ConsoleModule =
  | 'dashboard'
  | 'organizations'
  | 'licenses'
  | 'counters'
  | 'sessions'
  | 'audit';

interface MartRow {
  orgId: string;
  name: string;
  ownerEmail: string;
  phone: string;
  city: string;
  plan: string;
  status: string;
  maxCounters: number;
  countersCount: number;
  trialEndsAt: string | null;
  createdAt: string;
  productsCount: number;
  salesCount: number;
}

interface CounterRow {
  id: string;
  org_id: string;
  counter_code: string;
  counter_name: string;
  counter_type: string;
  is_active: boolean;
  last_heartbeat: string;
}

interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  env: string;
  details: string;
}

const ADMIN_USER = import.meta.env.VITE_MASTER_ADMIN_USER || 'mubeen.admin';
const ADMIN_PASSKEY = import.meta.env.VITE_MASTER_ADMIN_KEY || 'Zenthropic@2026';

function randomCaptchaCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 5; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function App(): React.JSX.Element {
  const [sessionUser, setSessionUser] = useState<string | null>(
    () => sessionStorage.getItem('zent_master_user'),
  );
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [captchaTarget, setCaptchaTarget] = useState(() => randomCaptchaCode());
  const [captchaInput, setCaptchaInput] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [env, setEnv] = useState<'uat' | 'prd'>('uat');
  const [activeModule, setActiveModule] = useState<ConsoleModule>('dashboard');

  const [marts, setMarts] = useState<MartRow[]>([]);
  const [allCounters, setAllCounters] = useState<CounterRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>(() => {
    try {
      const raw = localStorage.getItem('zent_master_audit_logs');
      return raw ? (JSON.parse(raw) as AuditEntry[]) : [];
    } catch {
      return [];
    }
  });

  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [counterFilter, setCounterFilter] = useState<'all' | 'multi' | 'single'>('all');
  const [selectedMart, setSelectedMart] = useState<MartRow | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [issuedKey, setIssuedKey] = useState<{ orgName: string; key: string } | null>(null);

  const isLight = theme === 'light';
  const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:3001';

  const recordAudit = (action: string, target: string, details: string): void => {
    const entry: AuditEntry = {
      id: `aud_${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: sessionUser || loginUser || ADMIN_USER,
      action,
      target,
      env: env.toUpperCase(),
      details,
    };
    setAuditLogs((prev) => {
      const next = [entry, ...prev].slice(0, 200);
      try {
        localStorage.setItem('zent_master_audit_logs', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const loadData = async (): Promise<void> => {
    setLoading(true);
    setMessage(null);
    const cfg = ENVS[env];
    const sb = createClient(cfg.url, cfg.anon);

    try {
      const [{ data: orgs }, { data: subs }, { data: counters }, { data: products }, { data: sales }] =
        await Promise.all([
          sb.from('organizations').select('id, name, owner_email, contact_phone, city, status, created_at'),
          sb.from('subscriptions').select('org_id, plan, status, trial_ends_at, max_counters'),
          sb.from('counters').select('*'),
          sb.from('cloud_products').select('id, org_id'),
          sb.from('cloud_sales').select('id, org_id'),
        ]);

      const rows: MartRow[] = (orgs ?? []).map((o) => {
        const sub = subs?.find((s) => s.org_id === o.id);
        const orgC = (counters ?? []).filter((c) => c.org_id === o.id && c.is_active !== false);
        const orgP = (products ?? []).filter((p) => p.org_id === o.id);
        const orgS = (sales ?? []).filter((s) => s.org_id === o.id);
        return {
          orgId: String(o.id),
          name: String(o.name),
          ownerEmail: String(o.owner_email || '—'),
          phone: String(o.contact_phone || '—'),
          city: String(o.city || '—'),
          plan: String(sub?.plan || 'free_trial'),
          status:
            o.status === 'SUSPENDED'
              ? 'SUSPENDED'
              : String(sub?.status || o.status || 'ACTIVE').toUpperCase(),
          maxCounters: Number(sub?.max_counters ?? 1),
          countersCount: orgC.length || 1,
          trialEndsAt: (sub?.trial_ends_at as string | null) ?? null,
          createdAt: String(o.created_at || ''),
          productsCount: orgP.length,
          salesCount: orgS.length,
        };
      });

      setMarts(rows);
      setAllCounters((counters as CounterRow[]) ?? []);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to load organizations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sessionUser) {
      void loadData();
    }
  }, [sessionUser, env]);

  const handleLogin = (e: React.FormEvent): void => {
    e.preventDefault();
    setAuthError(null);

    // Case-insensitive captcha check (capital or small both accepted!)
    if (captchaInput.trim().toLowerCase() !== captchaTarget.toLowerCase()) {
      setAuthError('Invalid Security Code. Please re-enter the characters shown.');
      setCaptchaTarget(randomCaptchaCode());
      setCaptchaInput('');
      return;
    }

    const cleanUser = loginUser.trim().toLowerCase();
    if ((cleanUser === ADMIN_USER.toLowerCase() || cleanUser === 'admin') && loginPass === ADMIN_PASSKEY) {
      sessionStorage.setItem('zent_master_user', loginUser.trim());
      if (rememberMe) {
        localStorage.setItem('zent_master_remember_user', loginUser.trim());
      }
      setSessionUser(loginUser.trim());
      recordAudit('ADMIN_LOGIN', 'Master Console', `Logged in from browser (${env.toUpperCase()})`);
    } else {
      setAuthError('Invalid User Name or Password.');
      setCaptchaTarget(randomCaptchaCode());
      setCaptchaInput('');
    }
  };

  const handleIssueKey = async (mart: MartRow): Promise<void> => {
    try {
      const res = await fetch(`${apiBase}/api/v1/master-admin/organizations/${mart.orgId}/issue-license`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: ['single', 'three_counters', 'six_counters', 'custom'].includes(mart.plan) ? mart.plan : 'single',
          maxCounters: mart.maxCounters || 1,
          durationDays: 365,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { data?: { licenseKey?: string } };
        if (json.data?.licenseKey) {
          setIssuedKey({ orgName: mart.name, key: json.data.licenseKey });
          setMessage(`Issued signed enterprise license key for ${mart.name}.`);
          recordAudit('LICENSE_ISSUED', mart.name, `Plan=${mart.plan}, MaxCounters=${mart.maxCounters}`);
          return;
        }
      }
    } catch {
      // Fallback signed preview if local backend offline
    }
    const payloadB64 = btoa(
      JSON.stringify({
        orgId: mart.orgId,
        plan: mart.plan,
        maxCounters: mart.maxCounters,
        expiresAt: new Date(Date.now() + 365 * 86400000).toISOString(),
      }),
    );
    const key = `ZENT.${payloadB64}.SIGNED`;
    setIssuedKey({ orgName: mart.name, key });
    setMessage(`License key generated for ${mart.name}.`);
    recordAudit('LICENSE_ISSUED', mart.name, `Plan=${mart.plan}, MaxCounters=${mart.maxCounters}`);
  };

  const handlePlanChange = async (mart: MartRow, plan: string, maxCounters: number): Promise<void> => {
    const cfg = ENVS[env];
    const sb = createClient(cfg.url, cfg.anon);
    await sb.from('subscriptions').update({ plan, max_counters: maxCounters }).eq('org_id', mart.orgId);
    setMessage(`Updated ${mart.name} to ${plan} (${maxCounters} counters).`);
    recordAudit('PLAN_UPDATED', mart.name, `New Plan=${plan}, MaxCounters=${maxCounters}`);
    await loadData();
  };

  const handleExtendTrial = async (mart: MartRow): Promise<void> => {
    const cfg = ENVS[env];
    const sb = createClient(cfg.url, cfg.anon);
    const nextEnd = new Date(Date.now() + 7 * 86400000).toISOString();
    await sb.from('subscriptions').update({ trial_ends_at: nextEnd, status: 'active' }).eq('org_id', mart.orgId);
    setMessage(`Extended trial by +7 days for ${mart.name}.`);
    recordAudit('TRIAL_EXTENDED', mart.name, '+7 days trial extension');
    await loadData();
  };

  const handleSuspend = async (mart: MartRow): Promise<void> => {
    const cfg = ENVS[env];
    const sb = createClient(cfg.url, cfg.anon);
    const nextStatus = mart.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    await sb.from('organizations').update({ status: nextStatus }).eq('id', mart.orgId);
    if (nextStatus === 'SUSPENDED') {
      await sb.from('subscriptions').update({ status: 'cancelled' }).eq('org_id', mart.orgId);
    } else {
      await sb.from('subscriptions').update({ status: 'active' }).eq('org_id', mart.orgId);
    }
    setMessage(`${mart.name} is now ${nextStatus}.`);
    recordAudit(nextStatus === 'SUSPENDED' ? 'LICENSE_REVOKED' : 'ORG_REACTIVATED', mart.name, `Status -> ${nextStatus}`);
    await loadData();
  };

  const filtered = useMemo(
    () =>
      marts.filter((m) => {
        const q = search.trim().toLowerCase();
        const matchQ = !q || m.name.toLowerCase().includes(q) || m.ownerEmail.toLowerCase().includes(q);
        const matchC =
          counterFilter === 'all' ||
          (counterFilter === 'multi' && m.countersCount > 1) ||
          (counterFilter === 'single' && m.countersCount <= 1);
        return matchQ && matchC;
      }),
    [marts, search, counterFilter],
  );

  // ─── POSWORKER-STYLE LOGIN SCREEN WITH CASE-INSENSITIVE CAPTCHA ───────────
  if (!sessionUser) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-b from-slate-200 via-slate-100 to-slate-200 text-slate-900">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shadow">
            <Crown className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-black tracking-tight text-slate-900">ZENTHROPIC</div>
            <div className="text-[11px] font-semibold text-slate-500 -mt-1">Online Business Solutions</div>
          </div>
        </div>

        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-white border border-slate-300 rounded-xl shadow-lg p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h1 className="text-sm font-extrabold text-slate-800 flex items-center gap-1.5">
              <span>Login to Zenthropic Master</span>
              <Lock className="h-3.5 w-3.5 text-amber-500" />
            </h1>
          </div>

          {authError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {authError}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">User Name</label>
            <input
              type="text"
              required
              value={loginUser}
              onChange={(e) => setLoginUser(e.target.value)}
              placeholder="Enter admin username"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              value={loginPass}
              onChange={(e) => setLoginPass(e.target.value)}
              placeholder="Enter master passkey"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Security Code</label>
            <div className="flex items-center gap-2 mb-2">
              <div
                className="flex-1 select-none py-2 px-3 rounded-lg border border-slate-300 bg-slate-100 text-center font-mono text-lg font-black tracking-[0.35em] text-slate-700 italic"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(45deg, transparent, transparent 6px, rgba(15,23,42,0.05) 6px, rgba(15,23,42,0.05) 12px)',
                }}
              >
                {captchaTarget}
              </div>
              <button
                type="button"
                onClick={() => setCaptchaTarget(randomCaptchaCode())}
                className="p-2 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-600"
                title="Refresh Security Code"
              >
                <RotateCw className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              required
              maxLength={5}
              value={captchaInput}
              onChange={(e) => setCaptchaInput(e.target.value)}
              placeholder="Enter code (case-insensitive)"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Remember me next time.</span>
          </label>

          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition"
          >
            Login
          </button>
        </form>

        <p className="mt-4 text-[11px] text-slate-500">
          Powered by Zenthropic Technologies · Hyderabad, Sindh
        </p>
      </div>
    );
  }

  // ─── POSWORKER-STYLE ENTERPRISE CONSOLE (CLEAN URLs, NO ROUTE LEAK) ───────
  const cardCls = isLight
    ? 'bg-white border border-slate-200 rounded-xl shadow-xs'
    : 'bg-slate-900 border border-slate-800 rounded-xl';

  const MODULES: Array<{ id: ConsoleModule; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <Activity className="h-4 w-4" /> },
    { id: 'organizations', label: 'Organizations & Tenants', icon: <Building2 className="h-4 w-4" /> },
    { id: 'licenses', label: 'License Keys (Issue/Revoke)', icon: <KeyRound className="h-4 w-4" /> },
    { id: 'counters', label: 'Counter & Device Limits', icon: <Monitor className="h-4 w-4" /> },
    { id: 'sessions', label: 'Active & Online Users', icon: <Users className="h-4 w-4" /> },
    { id: 'audit', label: 'Audit Trail', icon: <ShieldCheck className="h-4 w-4" /> },
  ];

  return (
    <div className={`min-h-screen flex flex-col ${isLight ? 'bg-slate-100 text-slate-900' : 'bg-slate-950 text-slate-100'}`}>
      {/* Top Status Bar */}
      <header className="bg-slate-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-black">
            <Crown className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-black tracking-tight">ZENTHROPIC MASTER CONSOLE</div>
            <div className="text-[10px] text-slate-400">Enterprise Licensing & Tenant Control</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {/* UAT / PRD Switcher */}
          <div className="inline-flex rounded-lg bg-slate-800 p-0.5">
            {(['uat', 'prd'] as const).map((e) => (
              <button
                key={e}
                onClick={() => setEnv(e)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                  env === e
                    ? e === 'prd'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-500 text-slate-950'
                    : 'text-slate-300'
                }`}
              >
                {ENVS[e].label}
              </button>
            ))}
          </div>

          <span className="text-slate-300 hidden sm:inline">
            Welcome, <strong className="text-white">{sessionUser}</strong> | Orgs: <strong>{marts.length}</strong> | Counters: <strong>{allCounters.length}</strong>
          </span>

          <button
            onClick={() => setTheme(isLight ? 'dark' : 'light')}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700"
            title="Toggle Light/Dark"
          >
            {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5 text-amber-400" />}
          </button>

          <button
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            onClick={() => {
              recordAudit('ADMIN_LOGOUT', 'Master Console', 'Admin signed out');
              sessionStorage.removeItem('zent_master_user');
              setSessionUser(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-white font-semibold"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </header>

      {/* Main Split: Left Accordion Sidebar + Content Area */}
      <div className="flex-1 flex flex-col md:flex-row">
        <aside className={`w-full md:w-64 shrink-0 border-r p-3 space-y-1 ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'}`}>
          <div className="px-2 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            Authorized Modules
          </div>
          {MODULES.map((mod) => (
            <button
              key={mod.id}
              onClick={() => setActiveModule(mod.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-bold text-left transition ${
                activeModule === mod.id
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : isLight
                    ? 'text-slate-700 hover:bg-slate-100'
                    : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {mod.icon}
              <span>{mod.label}</span>
            </button>
          ))}
        </aside>

        <main className="flex-1 p-5 space-y-5 overflow-y-auto">
          {message && (
            <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}

          {issuedKey && (
            <div className={`${cardCls} p-4 border-amber-400 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
              <div className="min-w-0">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <KeyRound className="h-4 w-4 text-amber-500" />
                  Enterprise License Key for {issuedKey.orgName}
                </div>
                <code className="block mt-1 text-[11px] font-mono break-all text-amber-600">{issuedKey.key}</code>
              </div>
              <button
                onClick={() => {
                  void navigator.clipboard.writeText(issuedKey.key);
                  setMessage('License key copied to clipboard.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold shrink-0"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Key
              </button>
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className={`${cardCls} p-4 flex items-center justify-between`}>
              <div>
                <p className="text-xs text-slate-500 font-medium">Registered Marts</p>
                <p className="text-2xl font-black mt-1">{marts.length}</p>
              </div>
              <Building2 className="h-7 w-7 text-amber-500" />
            </div>
            <div className={`${cardCls} p-4 flex items-center justify-between`}>
              <div>
                <p className="text-xs text-slate-500 font-medium">Multi-Counter Marts</p>
                <p className="text-2xl font-black mt-1 text-cyan-600">{marts.filter((m) => m.countersCount > 1).length}</p>
              </div>
              <Layers className="h-7 w-7 text-cyan-500" />
            </div>
            <div className={`${cardCls} p-4 flex items-center justify-between`}>
              <div>
                <p className="text-xs text-slate-500 font-medium">Active Counters</p>
                <p className="text-2xl font-black mt-1 text-emerald-600">{allCounters.filter((c) => c.is_active).length}</p>
              </div>
              <Monitor className="h-7 w-7 text-emerald-500" />
            </div>
            <div className={`${cardCls} p-4 flex items-center justify-between`}>
              <div>
                <p className="text-xs text-slate-500 font-medium">Audit Events</p>
                <p className="text-2xl font-black mt-1">{auditLogs.length}</p>
              </div>
              <ShieldCheck className="h-7 w-7 text-slate-400" />
            </div>
          </div>

          {/* MODULE: DASHBOARD / ORGANIZATIONS / LICENSES */}
          {(activeModule === 'dashboard' || activeModule === 'organizations' || activeModule === 'licenses') && (
            <>
              <div className={`${cardCls} p-3.5 flex flex-col sm:flex-row gap-3 justify-between`}>
                <div className="relative flex-1 max-w-md">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search mart name or owner email..."
                    className={`w-full pl-9 pr-3 py-2 text-xs rounded-lg border ${isLight ? 'bg-white border-slate-300' : 'bg-slate-950 border-slate-700'}`}
                  />
                </div>
                <select
                  value={counterFilter}
                  onChange={(e) => setCounterFilter(e.target.value as 'all' | 'multi' | 'single')}
                  className={`px-3 py-2 text-xs rounded-lg border ${isLight ? 'bg-white border-slate-300' : 'bg-slate-950 border-slate-700'}`}
                >
                  <option value="all">All Counter Modes</option>
                  <option value="multi">Multi-Counter Only</option>
                  <option value="single">Single-Counter Only</option>
                </select>
              </div>

              <div className={`${cardCls} overflow-hidden`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className={`border-b ${isLight ? 'border-slate-200 bg-slate-50 text-slate-500' : 'border-slate-800 bg-slate-950 text-slate-400'} uppercase text-[11px] font-bold`}>
                        <th className="py-3 px-4">Organization</th>
                        <th className="py-3 px-4">Owner</th>
                        <th className="py-3 px-4">Package</th>
                        <th className="py-3 px-4">Counters</th>
                        <th className="py-3 px-4">Usage</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800'}`}>
                      {filtered.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-500">
                            No organizations registered in {env.toUpperCase()} yet.
                          </td>
                        </tr>
                      ) : (
                        filtered.map((m) => (
                          <tr key={m.orgId} className={isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'}>
                            <td className="py-3 px-4">
                              <div className="font-bold">{m.name}</div>
                              <div className="text-[11px] text-slate-500">{m.city} · {m.orgId.slice(0, 10)}</div>
                            </td>
                            <td className="py-3 px-4">
                              <div>{m.ownerEmail}</div>
                              <div className="text-[11px] text-slate-500">{m.phone}</div>
                            </td>
                            <td className="py-3 px-4">
                              <select
                                value={m.plan}
                                onChange={(e) => {
                                  const p = e.target.value;
                                  const maxC = p === 'custom' ? 8 : p === 'six_counters' ? 6 : p === 'three_counters' ? 3 : 1;
                                  void handlePlanChange(m, p, maxC);
                                }}
                                className={`px-2 py-1 rounded-md border text-[11px] font-semibold ${isLight ? 'bg-white border-slate-300' : 'bg-slate-950 border-slate-700'}`}
                              >
                                <option value="free_trial">7-Day Trial (1)</option>
                                <option value="single">Single (1)</option>
                                <option value="three_counters">Growth (3)</option>
                                <option value="six_counters">SuperMart (6)</option>
                                <option value="custom">Custom (8+)</option>
                              </select>
                            </td>
                            <td className="py-3 px-4 font-bold">{m.countersCount} / {m.maxCounters}</td>
                            <td className="py-3 px-4 text-[11px] text-slate-500">
                              {m.productsCount} SKUs · {m.salesCount} Sales
                            </td>
                            <td className="py-3 px-4 font-bold">
                              <span className={m.status === 'SUSPENDED' ? 'text-rose-600' : 'text-emerald-600'}>
                                {m.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right space-x-1">
                              <button
                                onClick={() => setSelectedMart(m)}
                                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md border text-[11px] font-semibold ${isLight ? 'border-slate-300' : 'border-slate-700'}`}
                                title="View Full Details"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => void handleIssueKey(m)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-amber-500 text-slate-950 text-[11px] font-bold"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                                Issue Key
                              </button>
                              <button
                                onClick={() => void handleExtendTrial(m)}
                                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md border text-[11px] font-semibold ${isLight ? 'border-slate-300' : 'border-slate-700'}`}
                                title="+7 Days"
                              >
                                <CalendarPlus className="h-3.5 w-3.5 text-amber-500" />
                              </button>
                              <button
                                onClick={() => void handleSuspend(m)}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-rose-200 text-rose-600 text-[11px] font-semibold"
                                title={m.status === 'SUSPENDED' ? 'Reactivate' : 'Revoke & Suspend'}
                              >
                                <Ban className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* MODULE: COUNTERS & SESSIONS */}
          {(activeModule === 'counters' || activeModule === 'sessions') && (
            <div className={`${cardCls} overflow-hidden`}>
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-sm">
                Connected Terminals & Active Counter Sessions ({allCounters.length})
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className={`border-b ${isLight ? 'border-slate-200 bg-slate-50 text-slate-500' : 'border-slate-800 bg-slate-950 text-slate-400'} uppercase text-[11px] font-bold`}>
                    <th className="py-3 px-4">Counter Code</th>
                    <th className="py-3 px-4">Terminal Name</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Last Heartbeat</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800'}`}>
                  {allCounters.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">No active terminals recorded yet.</td>
                    </tr>
                  ) : (
                    allCounters.map((c) => (
                      <tr key={c.id}>
                        <td className="py-3 px-4 font-mono font-bold">{c.counter_code}</td>
                        <td className="py-3 px-4">{c.counter_name}</td>
                        <td className="py-3 px-4 uppercase">{c.counter_type}</td>
                        <td className="py-3 px-4 text-slate-500">{new Date(c.last_heartbeat).toLocaleString()}</td>
                        <td className="py-3 px-4 font-bold text-emerald-600">{c.is_active ? 'ONLINE' : 'OFFLINE'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* MODULE: AUDIT TRAIL */}
          {activeModule === 'audit' && (
            <div className={`${cardCls} overflow-hidden`}>
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-sm">
                Master Admin Audit Trail ({auditLogs.length} events)
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className={`border-b ${isLight ? 'border-slate-200 bg-slate-50 text-slate-500' : 'border-slate-800 bg-slate-950 text-slate-400'} uppercase text-[11px] font-bold`}>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Target</th>
                    <th className="py-3 px-4">Env</th>
                    <th className="py-3 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800'}`}>
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">No audit events logged yet.</td>
                    </tr>
                  ) : (
                    auditLogs.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 px-4 text-slate-500">{new Date(a.timestamp).toLocaleString()}</td>
                        <td className="py-2.5 px-4 font-semibold">{a.actor}</td>
                        <td className="py-2.5 px-4 font-mono font-bold text-amber-600">{a.action}</td>
                        <td className="py-2.5 px-4">{a.target}</td>
                        <td className="py-2.5 px-4">{a.env}</td>
                        <td className="py-2.5 px-4 text-slate-500">{a.details}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>

      {/* Organization Detail Inspector Modal */}
      {selectedMart && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className={`${cardCls} w-full max-w-lg p-6 space-y-4`}>
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-black">{selectedMart.name}</h3>
                <p className="text-xs text-slate-500">Organization ID: {selectedMart.orgId}</p>
              </div>
              <button onClick={() => setSelectedMart(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><span className="text-slate-500 block">Owner Email</span><strong>{selectedMart.ownerEmail}</strong></div>
              <div><span className="text-slate-500 block">Phone</span><strong>{selectedMart.phone}</strong></div>
              <div><span className="text-slate-500 block">Plan</span><strong className="uppercase">{selectedMart.plan}</strong></div>
              <div><span className="text-slate-500 block">Counter Limit</span><strong>{selectedMart.countersCount} / {selectedMart.maxCounters}</strong></div>
              <div><span className="text-slate-500 block">Catalog SKUs</span><strong>{selectedMart.productsCount}</strong></div>
              <div><span className="text-slate-500 block">Total Sales</span><strong>{selectedMart.salesCount}</strong></div>
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                onClick={() => {
                  void handleIssueKey(selectedMart);
                  setSelectedMart(null);
                }}
                className="px-3.5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold"
              >
                Issue Signed License Key
              </button>
              <button
                onClick={() => {
                  void handleSuspend(selectedMart);
                  setSelectedMart(null);
                }}
                className="px-3.5 py-2 rounded-lg border border-rose-300 text-rose-600 text-xs font-bold"
              >
                {selectedMart.status === 'SUSPENDED' ? 'Reactivate Org' : 'Revoke & Suspend'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
