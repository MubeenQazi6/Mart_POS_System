import React, { useEffect, useState } from 'react';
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
}

const ADMIN_PASSKEY = import.meta.env.VITE_MASTER_ADMIN_KEY || 'Zenthropic@2026';

export function App(): React.JSX.Element {
  const [unlocked, setUnlocked] = useState<boolean>(
    () => sessionStorage.getItem('zent_master_unlocked') === 'true',
  );
  const [passkey, setPasskey] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [env, setEnv] = useState<'uat' | 'prd'>('uat');
  const [marts, setMarts] = useState<MartRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [counterFilter, setCounterFilter] = useState<'all' | 'multi' | 'single'>('all');
  const [message, setMessage] = useState<string | null>(null);
  const [issuedKey, setIssuedKey] = useState<{ orgName: string; key: string } | null>(null);

  const isLight = theme === 'light';
  const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:3001';

  const loadData = async (): Promise<void> => {
    setLoading(true);
    setMessage(null);
    const cfg = ENVS[env];
    const sb = createClient(cfg.url, cfg.anon);

    try {
      const [{ data: orgs }, { data: subs }, { data: counters }] = await Promise.all([
        sb.from('organizations').select('id, name, owner_email, contact_phone, city, status, created_at'),
        sb.from('subscriptions').select('org_id, plan, status, trial_ends_at, max_counters'),
        sb.from('counters').select('org_id, is_active'),
      ]);

      const rows: MartRow[] = (orgs ?? []).map((o) => {
        const sub = subs?.find((s) => s.org_id === o.id);
        const orgC = (counters ?? []).filter((c) => c.org_id === o.id && c.is_active !== false);
        return {
          orgId: String(o.id),
          name: String(o.name),
          ownerEmail: String(o.owner_email || '—'),
          phone: String(o.contact_phone || '—'),
          city: String(o.city || '—'),
          plan: String(sub?.plan || 'single'),
          status: o.status === 'SUSPENDED' ? 'SUSPENDED' : String(sub?.status || o.status || 'ACTIVE').toUpperCase(),
          maxCounters: Number(sub?.max_counters ?? 1),
          countersCount: orgC.length || 1,
          trialEndsAt: (sub?.trial_ends_at as string | null) ?? null,
        };
      });
      setMarts(rows);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to load organizations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (unlocked) {
      void loadData();
    }
  }, [unlocked, env]);

  const handleUnlock = (e: React.FormEvent): void => {
    e.preventDefault();
    if (passkey === ADMIN_PASSKEY) {
      sessionStorage.setItem('zent_master_unlocked', 'true');
      setUnlocked(true);
      setAuthError(null);
    } else {
      setAuthError('Invalid Master Admin passkey.');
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
          setMessage(`Issued signed license key for ${mart.name}.`);
          return;
        }
      }
    } catch {
      // Fallback signed preview if backend is offline
    }
    const payloadB64 = btoa(
      JSON.stringify({
        orgId: mart.orgId,
        plan: mart.plan,
        maxCounters: mart.maxCounters,
        expiresAt: new Date(Date.now() + 365 * 86400000).toISOString(),
      }),
    );
    setIssuedKey({ orgName: mart.name, key: `ZENT.${payloadB64}.ONLINE_PENDING` });
    setMessage(`Start backend API (${apiBase}) to cryptographically sign keys with server secret.`);
  };

  const handlePlanChange = async (mart: MartRow, plan: string, maxCounters: number): Promise<void> => {
    const cfg = ENVS[env];
    const sb = createClient(cfg.url, cfg.anon);
    await sb.from('subscriptions').update({ plan, max_counters: maxCounters }).eq('org_id', mart.orgId);
    setMessage(`Updated ${mart.name} to ${plan} (${maxCounters} counters) in ${env.toUpperCase()}.`);
    await loadData();
  };

  const handleExtendTrial = async (mart: MartRow): Promise<void> => {
    const cfg = ENVS[env];
    const sb = createClient(cfg.url, cfg.anon);
    const nextEnd = new Date(Date.now() + 7 * 86400000).toISOString();
    await sb.from('subscriptions').update({ trial_ends_at: nextEnd, status: 'active' }).eq('org_id', mart.orgId);
    setMessage(`Extended trial by +7 days for ${mart.name}.`);
    await loadData();
  };

  const handleSuspend = async (mart: MartRow): Promise<void> => {
    const cfg = ENVS[env];
    const sb = createClient(cfg.url, cfg.anon);
    const nextStatus = mart.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    await sb.from('organizations').update({ status: nextStatus }).eq('id', mart.orgId);
    setMessage(`${mart.name} marked as ${nextStatus}.`);
    await loadData();
  };

  if (!unlocked) {
    return (
      <div className={`min-h-screen flex items-center justify-center p-4 ${isLight ? 'bg-slate-50 text-slate-900' : 'bg-slate-950 text-white'}`}>
        <form
          onSubmit={handleUnlock}
          className={`w-full max-w-sm rounded-2xl border p-7 space-y-4 ${isLight ? 'bg-white border-slate-200 shadow-lg' : 'bg-slate-900 border-slate-800'}`}
        >
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold">Zenthropic Master Admin</h1>
              <p className="text-xs text-slate-500">Private Owner Console</p>
            </div>
          </div>

          {authError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {authError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1.5">Master Passkey</label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={passkey}
                onChange={(e) => setPasskey(e.target.value)}
                placeholder="Enter owner passkey"
                className={`w-full pl-9 pr-3 py-2 rounded-xl border text-sm ${isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'}`}
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
          >
            Unlock Master Console
          </button>
        </form>
      </div>
    );
  }

  const filtered = marts.filter((m) => {
    const q = search.trim().toLowerCase();
    const matchQ = !q || m.name.toLowerCase().includes(q) || m.ownerEmail.toLowerCase().includes(q);
    const matchC =
      counterFilter === 'all' ||
      (counterFilter === 'multi' && m.countersCount > 1) ||
      (counterFilter === 'single' && m.countersCount <= 1);
    return matchQ && matchC;
  });

  const cardCls = isLight
    ? 'bg-white border border-slate-200 rounded-2xl shadow-xs'
    : 'bg-slate-900 border border-slate-800 rounded-2xl';

  return (
    <div className={`min-h-screen transition-colors ${isLight ? 'bg-slate-50 text-slate-900' : 'bg-slate-950 text-slate-100'}`}>
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-sm">
              <Crown className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight">Zenthropic Master Admin Console</h1>
              <p className="text-xs text-slate-500">
                Manage organizations, single vs multi-counter plans, and enterprise license keys
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* UAT vs PRD Switcher */}
            <div className={`inline-flex rounded-xl p-1 border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'}`}>
              {(['uat', 'prd'] as const).map((e) => (
                <button
                  key={e}
                  onClick={() => setEnv(e)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    env === e
                      ? e === 'prd'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-500 text-slate-950'
                      : 'text-slate-500'
                  }`}
                >
                  {ENVS[e].label}
                </button>
              ))}
            </div>

            <button
              onClick={() => setTheme(isLight ? 'dark' : 'light')}
              className={`p-2 rounded-xl border text-xs font-semibold ${isLight ? 'bg-white border-slate-200 text-slate-700' : 'bg-slate-900 border-slate-800 text-slate-200'}`}
            >
              {isLight ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-amber-400" />}
            </button>

            <button
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <button
              onClick={() => {
                sessionStorage.removeItem('zent_master_unlocked');
                setUnlocked(false);
              }}
              className={`p-2 rounded-xl border text-xs font-semibold ${isLight ? 'bg-white border-slate-200 text-slate-600' : 'bg-slate-900 border-slate-800 text-slate-300'}`}
              title="Lock Console"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {message && (
          <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        {issuedKey && (
          <div className={`${cardCls} p-4 border-amber-400 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div className="min-w-0">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <KeyRound className="h-4 w-4 text-amber-500" />
                Signed License Key for {issuedKey.orgName}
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

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className={`${cardCls} p-4 flex items-center justify-between`}>
            <div>
              <p className="text-xs font-medium text-slate-500">Registered Organizations</p>
              <p className="text-2xl font-black mt-1">{marts.length}</p>
            </div>
            <Building2 className="h-8 w-8 text-amber-500" />
          </div>
          <div className={`${cardCls} p-4 flex items-center justify-between`}>
            <div>
              <p className="text-xs font-medium text-slate-500">Multi-Counter Marts</p>
              <p className="text-2xl font-black mt-1 text-cyan-600">{marts.filter((m) => m.countersCount > 1).length}</p>
            </div>
            <Layers className="h-8 w-8 text-cyan-500" />
          </div>
          <div className={`${cardCls} p-4 flex items-center justify-between`}>
            <div>
              <p className="text-xs font-medium text-slate-500">Single-Counter Marts</p>
              <p className="text-2xl font-black mt-1">{marts.filter((m) => m.countersCount <= 1).length}</p>
            </div>
            <Monitor className="h-8 w-8 text-slate-400" />
          </div>
          <div className={`${cardCls} p-4 flex items-center justify-between`}>
            <div>
              <p className="text-xs font-medium text-slate-500">Total Active Counters</p>
              <p className="text-2xl font-black mt-1 text-emerald-600">{marts.reduce((s, m) => s + m.countersCount, 0)}</p>
            </div>
            <CheckCircle2 className="h-8 w-8 text-emerald-500" />
          </div>
        </div>

        {/* Search & Filter */}
        <div className={`${cardCls} p-4 flex flex-col sm:flex-row gap-3 justify-between`}>
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search organization name or owner email..."
              className={`w-full pl-9 pr-3 py-2 text-xs rounded-xl border ${isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'}`}
            />
          </div>
          <select
            value={counterFilter}
            onChange={(e) => setCounterFilter(e.target.value as 'all' | 'multi' | 'single')}
            className={`px-3 py-2 text-xs rounded-xl border ${isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'}`}
          >
            <option value="all">All Counter Modes</option>
            <option value="multi">Multi-Counter Only</option>
            <option value="single">Single-Counter Only</option>
          </select>
        </div>

        {/* Table */}
        <div className={`${cardCls} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={`border-b ${isLight ? 'border-slate-200 bg-slate-50 text-slate-500' : 'border-slate-800 bg-slate-950 text-slate-400'} uppercase text-[11px] font-bold`}>
                  <th className="py-3 px-4">Organization</th>
                  <th className="py-3 px-4">Owner Contact</th>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Counters</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800'}`}>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No organizations registered in {env.toUpperCase()} yet.
                    </td>
                  </tr>
                ) : (
                  filtered.map((m) => (
                    <tr key={m.orgId}>
                      <td className="py-3.5 px-4">
                        <div className="font-bold">{m.name}</div>
                        <div className="text-[11px] text-slate-500">{m.city} · {m.orgId.slice(0, 12)}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div>{m.ownerEmail}</div>
                        <div className="text-[11px] text-slate-500">{m.phone}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          value={m.plan}
                          onChange={(e) => {
                            const p = e.target.value;
                            const maxC = p === 'custom' ? 8 : p === 'six_counters' ? 6 : p === 'three_counters' ? 3 : 1;
                            void handlePlanChange(m, p, maxC);
                          }}
                          className={`px-2 py-1 rounded-lg border text-[11px] font-semibold ${isLight ? 'bg-white border-slate-300' : 'bg-slate-950 border-slate-700'}`}
                        >
                          <option value="single">Single (1)</option>
                          <option value="three_counters">Growth (3)</option>
                          <option value="six_counters">SuperMart (6)</option>
                          <option value="custom">Custom (8+)</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 font-semibold">
                        {m.countersCount} / {m.maxCounters}
                      </td>
                      <td className="py-3.5 px-4 font-bold">
                        <span className={m.status === 'SUSPENDED' ? 'text-rose-600' : 'text-emerald-600'}>
                          {m.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-1.5">
                        <button
                          onClick={() => void handleIssueKey(m)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-bold"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Issue Key
                        </button>
                        <button
                          onClick={() => void handleExtendTrial(m)}
                          className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold ${isLight ? 'border-slate-300' : 'border-slate-700'}`}
                        >
                          <CalendarPlus className="h-3.5 w-3.5 text-amber-500" />
                          +7d
                        </button>
                        <button
                          onClick={() => void handleSuspend(m)}
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-rose-200 text-rose-600 text-[11px] font-semibold"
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
      </div>
    </div>
  );
}
