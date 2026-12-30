import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Calculator,
  QrCode,
  ShieldCheck,
  Smartphone,
  ArrowRight,
  RotateCcw,
  Menu,
  X,
} from 'lucide-react';
import type { StoreRecord } from '../types/ledger';
import { QrCodeCard } from './QrCodeCard';

const HERO_IMAGE = '/src/assets/images/hero_sarisari_store_1798668605438.jpg';
const OWNER_PORTRAIT = '/src/assets/images/store_owner_portrait_1798668604143.jpg';

export type AuthMode = 'landing' | 'login' | 'register_store' | 'register_customer' | 'download';

interface LandingAndAuthProps {
  stores: StoreRecord[];
  initialMode?: AuthMode;
  initialConnectCode?: string;
  onLogin: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onRegisterStore: (payload: {
    ownerName: string;
    storeName: string;
    address: string;
    contactNumber: string;
    email: string;
    username: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string; connectionCode?: string }>;
  onRegisterCustomer: (payload: {
    fullName: string;
    contactNumber: string;
    email: string;
    username: string;
    password: string;
    storeConnectionCode: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onResetDemoData: () => Promise<void>;
}

export const LandingAndAuth: React.FC<LandingAndAuthProps> = ({
  stores,
  initialMode = 'landing',
  initialConnectCode = '',
  onLogin,
  onRegisterStore,
  onRegisterCustomer,
  onResetDemoData,
}) => {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Login form
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');
  const [busy, setBusy] = useState(false);

  // Store Owner registration form
  const [ownerName, setOwnerName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [storeAddress, setStoreAddress] = useState('');
  const [storePhone, setStorePhone] = useState('');
  const [storeEmail, setStoreEmail] = useState('');
  const [storeUsername, setStoreUsername] = useState('');
  const [storePass, setStorePass] = useState('');
  const [storePassConfirm, setStorePassConfirm] = useState('');
  const [storeMsg, setStoreMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // Customer registration form
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custUsername, setCustUsername] = useState('');
  const [custPass, setCustPass] = useState('');
  const [custPassConfirm, setCustPassConfirm] = useState('');
  const [custStoreCode, setCustStoreCode] = useState(initialConnectCode);
  const [custMsg, setCustMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [portraitImgFailed, setPortraitImgFailed] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialConnectCode) {
      setCustStoreCode(initialConnectCode.toUpperCase());
    }
  }, [initialConnectCode]);

  const approvedStores = stores.filter((s) => s.status === 'approved');
  const matchedStore = approvedStores.find(
    (s) => s.connectionCode.toUpperCase() === custStoreCode.trim().toUpperCase()
  );

  const appBaseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://storeledger.app';
  const downloadUrl = `${appBaseUrl}/?view=download`;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!loginUser.trim() || !loginPass) {
      setLoginError('Please enter both your username and password.');
      return;
    }
    setBusy(true);
    const res = await onLogin(loginUser.trim(), loginPass);
    setBusy(false);
    if (!res.ok) setLoginError(res.error || 'Invalid username or password.');
  };

  const quickLogin = async (username: string, password: string) => {
    setLoginUser(username);
    setLoginPass(password);
    setLoginError('');
    setBusy(true);
    const res = await onLogin(username, password);
    setBusy(false);
    if (!res.ok) setLoginError(res.error || 'Unable to sign in.');
  };

  const handleStoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStoreMsg(null);
    if (
      !ownerName.trim() ||
      !storeName.trim() ||
      !storeAddress.trim() ||
      !storePhone.trim() ||
      !storeEmail.trim() ||
      !storeUsername.trim() ||
      !storePass
    ) {
      setStoreMsg({ type: 'error', text: 'Please fill in all required fields.' });
      return;
    }
    if (storePass.length < 6) {
      setStoreMsg({ type: 'error', text: 'Password must be at least 6 characters.' });
      return;
    }
    if (storePass !== storePassConfirm) {
      setStoreMsg({ type: 'error', text: 'Passwords do not match.' });
      return;
    }
    setBusy(true);
    const res = await onRegisterStore({
      ownerName: ownerName.trim(),
      storeName: storeName.trim(),
      address: storeAddress.trim(),
      contactNumber: storePhone.trim(),
      email: storeEmail.trim(),
      username: storeUsername.trim(),
      password: storePass,
    });
    setBusy(false);
    if (!res.ok) {
      setStoreMsg({ type: 'error', text: res.error || 'Registration failed.' });
      return;
    }
    setStoreMsg({
      type: 'success',
      text: `Registration submitted! Your Store Connection Code is ${res.connectionCode}. Your account is currently Pending System Administrator approval.`,
    });
    setOwnerName('');
    setStoreName('');
    setStoreAddress('');
    setStorePhone('');
    setStoreEmail('');
    setStoreUsername('');
    setStorePass('');
    setStorePassConfirm('');
  };

  const handleCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustMsg(null);
    if (
      !custName.trim() ||
      !custPhone.trim() ||
      !custEmail.trim() ||
      !custUsername.trim() ||
      !custPass ||
      !custStoreCode.trim()
    ) {
      setCustMsg({ type: 'error', text: 'Please fill in all fields including the Store Connection Code.' });
      return;
    }
    if (custPass.length < 6) {
      setCustMsg({ type: 'error', text: 'Password must be at least 6 characters.' });
      return;
    }
    if (custPass !== custPassConfirm) {
      setCustMsg({ type: 'error', text: 'Passwords do not match.' });
      return;
    }
    setBusy(true);
    const res = await onRegisterCustomer({
      fullName: custName.trim(),
      contactNumber: custPhone.trim(),
      email: custEmail.trim(),
      username: custUsername.trim(),
      password: custPass,
      storeConnectionCode: custStoreCode.trim().toUpperCase(),
    });
    setBusy(false);
    if (!res.ok) {
      setCustMsg({ type: 'error', text: res.error || 'Registration failed.' });
      return;
    }
    setCustMsg({
      type: 'success',
      text: 'Your customer account is created and connected! You can now sign in to view your store records.',
    });
    setCustName('');
    setCustPhone('');
    setCustEmail('');
    setCustUsername('');
    setCustPass('');
    setCustPassConfirm('');
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setMobileMenuOpen(false);
    setLoginError('');
    setStoreMsg(null);
    setCustMsg(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F7FAF8] flex flex-col">
      {/* Top Bar Contract: Brand wordmark — 4 concise single-line links — 1 primary CTA */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#DFE7E2]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => switchMode('landing')}
            className="text-xl font-extrabold tracking-tight text-[#14532D] whitespace-nowrap shrink-0 cursor-pointer"
          >
            StoreLedger
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4C6256]">
            <button
              type="button"
              onClick={() => switchMode('landing')}
              className={`hover:text-[#15803D] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'landing' ? 'text-[#15803D] underline underline-offset-8 decoration-2' : ''
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => switchMode('register_store')}
              className={`hover:text-[#15803D] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'register_store' ? 'text-[#15803D] underline underline-offset-8 decoration-2' : ''
              }`}
            >
              Register Store
            </button>
            <button
              type="button"
              onClick={() => switchMode('register_customer')}
              className={`hover:text-[#15803D] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'register_customer' ? 'text-[#15803D] underline underline-offset-8 decoration-2' : ''
              }`}
            >
              Customer Signup
            </button>
            <button
              type="button"
              onClick={() => switchMode('download')}
              className={`hover:text-[#15803D] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'download' ? 'text-[#15803D] underline underline-offset-8 decoration-2' : ''
              }`}
            >
              App QR
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] rounded-lg hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2.5 rounded-lg text-[#0F2117] hover:bg-[#EFFAF3] cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-t border-[#DFE7E2] px-4 py-3 flex flex-col gap-1">
            <button
              type="button"
              onClick={() => switchMode('landing')}
              className="text-left px-3 py-3 text-base font-medium text-[#0F2117] rounded-lg hover:bg-[#EFFAF3]"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => switchMode('register_store')}
              className="text-left px-3 py-3 text-base font-medium text-[#0F2117] rounded-lg hover:bg-[#EFFAF3]"
            >
              Register Store
            </button>
            <button
              type="button"
              onClick={() => switchMode('register_customer')}
              className="text-left px-3 py-3 text-base font-medium text-[#0F2117] rounded-lg hover:bg-[#EFFAF3]"
            >
              Customer Signup
            </button>
            <button
              type="button"
              onClick={() => switchMode('download')}
              className="text-left px-3 py-3 text-base font-medium text-[#0F2117] rounded-lg hover:bg-[#EFFAF3]"
            >
              App Download QR
            </button>
          </div>
        )}
      </header>

      <main className="flex-1">
        {mode === 'landing' && (
          <>
            {/* Hero Section */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:pt-14 lg:pb-18">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                  <p className="text-sm font-semibold text-[#15803D]">
                    Your Store&apos;s Digital Utang Notebook
                  </p>
                  <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#0F2117] leading-[1.1]">
                    Simple credit records built for neighborhood stores.
                  </h1>
                  <p className="text-base sm:text-lg text-[#4C6256] leading-relaxed max-w-xl">
                    Replace worn paper utang notebooks with clear customer balances, an automatic cash change calculator, GCash payment tracking, printable receipts, and store QR codes.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="inline-flex items-center gap-2 px-6 py-3.5 text-base font-semibold text-white bg-[#15803D] rounded-xl hover:bg-[#166534] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Open StoreLedger Demo
                      <ArrowRight className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('register_store')}
                      className="px-6 py-3.5 text-base font-semibold text-[#14532D] bg-white border border-[#DFE7E2] rounded-xl hover:bg-[#EFFAF3] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Register Your Store
                    </button>
                  </div>

                  <p className="text-xs text-[#4C6256] pt-2 leading-relaxed">
                    Stage 1 Browser Demo · Data is stored temporarily in this browser so you can test Admin, Store Owner, and Customer dashboards without setting up a database yet.
                  </p>
                </div>

                <div className="lg:col-span-6 min-h-[280px] sm:min-h-[360px] lg:min-h-full">
                  <div className="relative h-full w-full rounded-2xl overflow-hidden border border-[#DFE7E2] bg-[#EFFAF3]">
                    {!heroImgFailed ? (
                      <img
                        src={HERO_IMAGE}
                        alt="Friendly neighborhood sari-sari store counter with organized shelves"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImgFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-10 text-center bg-gradient-to-br from-[#EFFAF3] to-[#D8F3E2]">
                        <BookOpen className="w-12 h-12 text-[#15803D] mb-3" />
                        <p className="text-lg font-bold text-[#14532D]">StoreLedger</p>
                        <p className="text-sm text-[#4C6256]">Digital Utang Notebook</p>
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0F2117]/80 via-[#0F2117]/35 to-transparent p-6">
                      <p className="text-white text-sm font-semibold">
                        Maria&apos;s Sari-Sari Store · Quezon City
                      </p>
                      <p className="text-white/85 text-xs mt-0.5">
                        Clear balances, digital receipts, and zero lost pages.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4-column plain metric/capability strip below hero */}
              <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-b border-[#DFE7E2] divide-y sm:divide-y-0 sm:divide-x divide-[#DFE7E2] bg-white rounded-2xl overflow-hidden">
                <div className="p-6 space-y-1.5">
                  <BookOpen className="w-5 h-5 text-[#15803D]" />
                  <h3 className="text-base font-bold text-[#0F2117]">Digital Utang Notebook</h3>
                  <p className="text-sm text-[#4C6256]">
                    Log customer debts with dates, notes, and edit audit trails.
                  </p>
                </div>
                <div className="p-6 space-y-1.5">
                  <Calculator className="w-5 h-5 text-[#15803D]" />
                  <h3 className="text-base font-bold text-[#0F2117]">Smart Cash Calculator</h3>
                  <p className="text-sm text-[#4C6256]">
                    Computes applied payment, change, and excess confirmation safely.
                  </p>
                </div>
                <div className="p-6 space-y-1.5">
                  <QrCode className="w-5 h-5 text-[#15803D]" />
                  <h3 className="text-base font-bold text-[#0F2117]">Store & App QR Codes</h3>
                  <p className="text-sm text-[#4C6256]">
                    Unique store codes connect customers straight to the right shop.
                  </p>
                </div>
                <div className="p-6 space-y-1.5">
                  <ShieldCheck className="w-5 h-5 text-[#15803D]" />
                  <h3 className="text-base font-bold text-[#0F2117]">Three Role Dashboards</h3>
                  <p className="text-sm text-[#4C6256]">
                    Dedicated views for System Admin, Store Owners, and Customers.
                  </p>
                </div>
              </div>
            </section>

            {/* Quick Start Roles & Demo Strip */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
              <div className="bg-white border border-[#DFE7E2] rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-4 flex items-center gap-4">
                  <div className="w-20 h-20 rounded-2xl overflow-hidden border border-[#DFE7E2] shrink-0 bg-[#EFFAF3]">
                    {!portraitImgFailed ? (
                      <img
                        src={OWNER_PORTRAIT}
                        alt="Smiling neighborhood store owner behind counter"
                        referrerPolicy="no-referrer"
                        onError={() => setPortraitImgFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#15803D] font-bold">
                        MS
                      </div>
                    )}
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-[#0F2117]">Try a Demo Role</h2>
                    <p className="text-sm text-[#4C6256] mt-1">
                      Jump directly into any account type with sample data.
                    </p>
                  </div>
                </div>

                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => quickLogin('maria', 'store123')}
                    className="text-left p-4 rounded-xl border border-[#DFE7E2] bg-[#F7FAF8] hover:border-[#15803D] hover:bg-[#EFFAF3] transition-colors cursor-pointer"
                  >
                    <div className="text-sm font-bold text-[#14532D]">Store Owner</div>
                    <div className="text-xs text-[#4C6256] mt-1">Maria&apos;s Sari-Sari Store</div>
                    <div className="text-xs font-mono text-[#4C6256] mt-2">maria / store123</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => quickLogin('admin', 'admin123')}
                    className="text-left p-4 rounded-xl border border-[#DFE7E2] bg-[#F7FAF8] hover:border-[#15803D] hover:bg-[#EFFAF3] transition-colors cursor-pointer"
                  >
                    <div className="text-sm font-bold text-[#14532D]">System Admin</div>
                    <div className="text-xs text-[#4C6256] mt-1">Approve stores & reports</div>
                    <div className="text-xs font-mono text-[#4C6256] mt-2">admin / admin123</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => quickLogin('elena', 'customer123')}
                    className="text-left p-4 rounded-xl border border-[#DFE7E2] bg-[#F7FAF8] hover:border-[#15803D] hover:bg-[#EFFAF3] transition-colors cursor-pointer"
                  >
                    <div className="text-sm font-bold text-[#14532D]">Customer</div>
                    <div className="text-xs text-[#4C6256] mt-1">Elena Cruz (Read-only)</div>
                    <div className="text-xs font-mono text-[#4C6256] mt-2">elena / customer123</div>
                  </button>
                </div>
              </div>
            </section>
          </>
        )}

        {mode === 'login' && (
          <section className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-6 bg-white border border-[#DFE7E2] rounded-2xl p-6 sm:p-8">
                <p className="text-xs font-semibold text-[#15803D]">Stage 1 Demo Authentication</p>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117] mt-1">
                  Sign in to StoreLedger
                </h1>
                <p className="text-sm text-[#4C6256] mt-2">
                  Enter your username and password for Administrator, Store Owner, or Customer access.
                </p>

                <form onSubmit={handleLoginSubmit} className="mt-6 space-y-5">
                  <div>
                    <label htmlFor="login-username" className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                      Username
                    </label>
                    <input
                      id="login-username"
                      type="text"
                      autoComplete="username"
                      value={loginUser}
                      onChange={(e) => setLoginUser(e.target.value)}
                      placeholder="e.g. maria, admin, or elena"
                      className="w-full h-12 px-4 text-base bg-white border border-[#DFE7E2] rounded-xl focus:border-[#15803D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="login-password" className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                      Password
                    </label>
                    <input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      value={loginPass}
                      onChange={(e) => setLoginPass(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full h-12 px-4 text-base bg-white border border-[#DFE7E2] rounded-xl focus:border-[#15803D]"
                    />
                  </div>

                  {loginError && (
                    <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm font-medium text-[#B91C1C]">
                      {loginError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-12 text-base font-semibold text-white bg-[#15803D] rounded-xl hover:bg-[#166534] transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Signing in...' : 'Sign In'}
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-[#DFE7E2] flex flex-wrap gap-x-6 gap-y-2 text-sm">
                  <button
                    type="button"
                    onClick={() => switchMode('register_store')}
                    className="font-semibold text-[#15803D] hover:underline cursor-pointer"
                  >
                    Register a Store
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('register_customer')}
                    className="font-semibold text-[#15803D] hover:underline cursor-pointer"
                  >
                    Create Customer Account
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 bg-white border border-[#DFE7E2] rounded-2xl p-6 sm:p-8 space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-[#0F2117]">Quick Demo Accounts</h2>
                  <p className="text-sm text-[#4C6256] mt-1">
                    Demo credentials are hashed with salted SHA-256 in browser storage. Real multi-user security requires a backend server and database (Stage 2–3).
                  </p>
                </div>

                <div className="divide-y divide-[#DFE7E2] border-t border-b border-[#DFE7E2]">
                  {[
                    {
                      label: 'System Administrator',
                      sub: 'Approve stores, monitor platform, audit logs',
                      user: 'admin',
                      pass: 'admin123',
                    },
                    {
                      label: "Store Owner (Approved) — Maria's Sari-Sari Store",
                      sub: 'Full utang notebook, cash & GCash demo, QR, reports',
                      user: 'maria',
                      pass: 'store123',
                    },
                    {
                      label: 'Store Owner (Pending) — Mang Jose Mini-Mart',
                      sub: 'See the pending approval gate before access',
                      user: 'jose',
                      pass: 'store123',
                    },
                    {
                      label: 'Customer — Elena Cruz',
                      sub: 'Read-only debt history, receipts & GCash demo',
                      user: 'elena',
                      pass: 'customer123',
                    },
                  ].map((acct) => (
                    <div key={acct.user} className="py-3.5 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0F2117]">{acct.label}</div>
                        <div className="text-xs text-[#4C6256] mt-0.5">{acct.sub}</div>
                        <div className="text-xs font-mono text-[#4C6256] mt-0.5">
                          {acct.user} / {acct.pass}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => quickLogin(acct.user, acct.pass)}
                        className="px-3.5 py-2 text-xs font-semibold text-[#15803D] bg-[#EFFAF3] border border-[#B2E6C7] rounded-lg hover:bg-[#D8F3E2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Sign In
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={onResetDemoData}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#4C6256] bg-[#F7FAF8] border border-[#DFE7E2] rounded-lg hover:text-[#0F2117] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Reset Demo Data to Default
                </button>
              </div>
            </div>
          </section>
        )}

        {mode === 'register_store' && (
          <section className="max-w-2xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
            <div className="bg-white border border-[#DFE7E2] rounded-2xl p-6 sm:p-8">
              <p className="text-xs font-semibold text-[#15803D]">Store Owner Registration</p>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117] mt-1">
                Register your store
              </h1>
              <p className="text-sm text-[#4C6256] mt-2">
                New store accounts start with status <strong className="text-[#B45309]">Pending</strong> and require System Administrator approval before full dashboard access.
              </p>

              <form onSubmit={handleStoreSubmit} className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                    Owner&apos;s Full Name
                  </label>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g. Rosa Dela Cruz"
                    className="w-full h-11 px-4 text-base border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                    Store Name
                  </label>
                  <input
                    type="text"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="e.g. Rosa's Neighborhood Store"
                    className="w-full h-11 px-4 text-base border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                    Store Address
                  </label>
                  <input
                    type="text"
                    value={storeAddress}
                    onChange={(e) => setStoreAddress(e.target.value)}
                    placeholder="Street, Barangay, City"
                    className="w-full h-11 px-4 text-base border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                    Contact Number
                  </label>
                  <input
                    type="tel"
                    value={storePhone}
                    onChange={(e) => setStorePhone(e.target.value)}
                    placeholder="09XX-XXX-XXXX"
                    className="w-full h-11 px-4 text-base border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={storeEmail}
                    onChange={(e) => setStoreEmail(e.target.value)}
                    placeholder="owner@example.com"
                    className="w-full h-11 px-4 text-base border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                    Username
                  </label>
                  <input
                    type="text"
                    value={storeUsername}
                    onChange={(e) => setStoreUsername(e.target.value)}
                    placeholder="Choose a login username"
                    className="w-full h-11 px-4 text-base border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                    Password
                  </label>
                  <input
                    type="password"
                    value={storePass}
                    onChange={(e) => setStorePass(e.target.value)}
                    placeholder="Min. 6 characters"
                    className="w-full h-11 px-4 text-base border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    value={storePassConfirm}
                    onChange={(e) => setStorePassConfirm(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full h-11 px-4 text-base border border-[#DFE7E2] rounded-xl"
                  />
                </div>

                {storeMsg && (
                  <div
                    className={`sm:col-span-2 p-4 rounded-xl text-sm font-medium border ${
                      storeMsg.type === 'success'
                        ? 'bg-[#EFFAF3] border-[#B2E6C7] text-[#14532D]'
                        : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                    }`}
                  >
                    {storeMsg.text}
                  </div>
                )}

                <div className="sm:col-span-2 pt-2 flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 min-w-[180px] h-12 text-base font-semibold text-white bg-[#15803D] rounded-xl hover:bg-[#166534] transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Submitting...' : 'Submit Registration'}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="px-5 h-12 text-sm font-medium text-[#0F2117] bg-white border border-[#DFE7E2] rounded-xl hover:bg-[#F7FAF8] cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </div>
              </form>
            </div>
          </section>
        )}

        {mode === 'register_customer' && (
          <section className="max-w-2xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
            <div className="bg-white border border-[#DFE7E2] rounded-2xl p-6 sm:p-8">
              <p className="text-xs font-semibold text-[#15803D]">Customer Registration</p>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2117] mt-1">
                Connect to your local store
              </h1>
              <p className="text-sm text-[#4C6256] mt-2">
                Enter your store&apos;s connection code (or scan the Store QR code at the counter) to link your account safely.
              </p>

              <form onSubmit={handleCustomerSubmit} className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 bg-[#F7FAF8] border border-[#DFE7E2] rounded-xl p-4">
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                    Store Connection Code
                  </label>
                  <input
                    type="text"
                    value={custStoreCode}
                    onChange={(e) => setCustStoreCode(e.target.value.toUpperCase())}
                    placeholder="e.g. SL-1001"
                    className="w-full h-11 px-4 font-mono text-base uppercase bg-white border border-[#DFE7E2] rounded-lg"
                  />
                  {custStoreCode.trim() ? (
                    matchedStore ? (
                      <p className="text-sm font-semibold text-[#15803D] mt-2">
                        Verified Store: {matchedStore.storeName} · {matchedStore.address}
                      </p>
                    ) : (
                      <p className="text-sm text-[#B91C1C] mt-2">
                        No approved store found with code {custStoreCode.trim()}. Try SL-1001 for Maria&apos;s Sari-Sari Store.
                      </p>
                    )
                  ) : (
                    <p className="text-xs text-[#4C6256] mt-2">
                      Demo store code available: <span className="font-mono font-semibold text-[#0F2117]">SL-1001</span> (Maria&apos;s Sari-Sari Store)
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={custName}
                    onChange={(e) => setCustName(e.target.value)}
                    placeholder="e.g. Ana Reyes"
                    className="w-full h-11 px-4 text-base border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                    Contact Number
                  </label>
                  <input
                    type="tel"
                    value={custPhone}
                    onChange={(e) => setCustPhone(e.target.value)}
                    placeholder="09XX-XXX-XXXX"
                    className="w-full h-11 px-4 text-base border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={custEmail}
                    onChange={(e) => setCustEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 px-4 text-base border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                    Username
                  </label>
                  <input
                    type="text"
                    value={custUsername}
                    onChange={(e) => setCustUsername(e.target.value)}
                    placeholder="Choose a login username"
                    className="w-full h-11 px-4 text-base border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                    Password
                  </label>
                  <input
                    type="password"
                    value={custPass}
                    onChange={(e) => setCustPass(e.target.value)}
                    placeholder="Min. 6 characters"
                    className="w-full h-11 px-4 text-base border border-[#DFE7E2] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#0F2117] mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    value={custPassConfirm}
                    onChange={(e) => setCustPassConfirm(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full h-11 px-4 text-base border border-[#DFE7E2] rounded-xl"
                  />
                </div>

                {custMsg && (
                  <div
                    className={`sm:col-span-2 p-4 rounded-xl text-sm font-medium border ${
                      custMsg.type === 'success'
                        ? 'bg-[#EFFAF3] border-[#B2E6C7] text-[#14532D]'
                        : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                    }`}
                  >
                    {custMsg.text}
                  </div>
                )}

                <div className="sm:col-span-2 pt-2 flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 min-w-[180px] h-12 text-base font-semibold text-white bg-[#15803D] rounded-xl hover:bg-[#166534] transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Creating Account...' : 'Create Customer Account'}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="px-5 h-12 text-sm font-medium text-[#0F2117] bg-white border border-[#DFE7E2] rounded-xl hover:bg-[#F7FAF8] cursor-pointer"
                  >
                    Sign In
                  </button>
                </div>
              </form>
            </div>
          </section>
        )}

        {mode === 'download' && (
          <section className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#15803D]">
                <Smartphone className="w-4 h-4" />
                Official App Access & Installation
              </div>
              <h1 className="text-3xl font-bold text-[#0F2117]">App Download QR Code</h1>
              <p className="text-base text-[#4C6256] max-w-2xl">
                Display this QR code on flyers or store counters so owners and customers can open StoreLedger right on their smartphone. Note that Store QR Codes for linking customers are separate and found inside each Store Owner&apos;s dashboard.
              </p>
            </div>

            <QrCodeCard
              title="StoreLedger App QR Code"
              subtitle="Scan with any smartphone camera to open StoreLedger"
              url={downloadUrl}
              downloadFileName="storeledger-app-qr.png"
              helperNote="This QR code points to the current published app URL. On Android Chrome tap 'Add to Home Screen', or on iPhone Safari tap Share → 'Add to Home Screen' for quick access."
              accent="green"
            />

            <div className="bg-white border border-[#DFE7E2] rounded-2xl p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-base font-bold text-[#0F2117]">Android Installation Steps</h3>
                <ol className="mt-2 space-y-1.5 text-sm text-[#4C6256] list-decimal list-inside">
                  <li>Scan the QR code above with your phone camera.</li>
                  <li>Open the link in Google Chrome.</li>
                  <li>Tap the three-dot menu and choose Add to Home screen.</li>
                </ol>
              </div>
              <div>
                <h3 className="text-base font-bold text-[#0F2117]">iPhone (iOS) Steps</h3>
                <ol className="mt-2 space-y-1.5 text-sm text-[#4C6256] list-decimal list-inside">
                  <li>Scan the QR code above and open in Safari.</li>
                  <li>Tap the Share button at the bottom of the screen.</li>
                  <li>Choose Add to Home Screen, then tap Add.</li>
                </ol>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-[#DFE7E2] bg-white py-6 px-4 sm:px-6 lg:px-8 no-print">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-[#4C6256]">
          <p>
            <strong className="text-[#0F2117]">StoreLedger</strong> · Your Store&apos;s Digital Utang Notebook
          </p>
          <p className="text-xs">
            Stage 1 Browser Demo · Local demonstration data only
          </p>
        </div>
      </footer>
    </div>
  );
};
