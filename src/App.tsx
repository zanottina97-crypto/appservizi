import React, { useState } from 'react';
import {
  RotateCcw,
  LogIn,
  LogOut,
  Cloud,
  UserPlus,
  Building2,
  ShieldCheck,
  Store,
  Briefcase,
} from 'lucide-react';
import { MarketplaceProvider, useMarketplace } from './context/MarketplaceContext';
import { CustomerStorefront } from './components/CustomerStorefront';
import { PartnerPortal } from './components/PartnerPortal';
import { AdminDashboard } from './components/AdminDashboard';
import { RegistrationModal } from './components/AuthModals';
import { ErrorBoundary } from './components/ErrorBoundary';

function AppShell() {
  const {
    activePanel,
    setActivePanel,
    resetDemo,
    firebaseUser,
    signInGoogle,
    signOutGoogle,
    cloudSyncStatus,
    notifications,
  } = useMarketplace();

  const [registerModal, setRegisterModal] = useState<'customer' | 'partner' | null>(null);
  const [authError, setAuthError] = useState('');

  const unreadCount = notifications.filter(
    (n) => !n.read && (n.targetRole === activePanel || n.targetRole === 'all'),
  ).length;

  const handleGoogleAuth = async () => {
    setAuthError('');
    try {
      await signInGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Accesso Google annullato o bloccato dal browser.',
      );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActivePanel('customer')}
            className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer font-display"
          >
            BergamoVicina
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActivePanel('customer')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePanel === 'customer' ? 'text-slate-900 font-semibold underline underline-offset-4' : ''
              }`}
            >
              Servizi Clienti
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('partner')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePanel === 'partner' ? 'text-slate-900 font-semibold underline underline-offset-4' : ''
              }`}
            >
              Portale Partner
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('admin')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePanel === 'admin' ? 'text-slate-900 font-semibold underline underline-offset-4' : ''
              }`}
            >
              Regia Admin
            </button>
            <button
              type="button"
              onClick={() => setRegisterModal('partner')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lavora con Noi
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {firebaseUser ? (
              <button
                type="button"
                onClick={signOutGoogle}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs sm:text-sm font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Cloud className="w-4 h-4 text-emerald-600" />
                <span className="max-w-[130px] truncate">{firebaseUser.displayName || firebaseUser.email}</span>
                <LogOut className="w-3.5 h-3.5 text-slate-500" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleAuth}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-700 text-white text-xs sm:text-sm font-semibold hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                Accedi con Google
              </button>
            )}
          </div>
        </div>
      </header>

      {/* DEMO MODE BAR (Below Header) */}
      <div className="bg-slate-900 text-white px-4 sm:px-6 py-2.5 border-b border-slate-800">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-amber-300 mr-1">
              MODALITÀ DEMO INTERATTIVA:
            </span>
            <button
              type="button"
              onClick={() => setActivePanel('customer')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePanel === 'customer'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              1. SITO CLIENTE B2C
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('partner')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePanel === 'partner'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              2. PORTALE PARTNER B2B
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('admin')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePanel === 'admin'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              3. REGIA PROPRIETARIO ADMIN
              {unreadCount > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRegisterModal('customer')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Registrati Cliente
            </button>
            <button
              type="button"
              onClick={() => setRegisterModal('partner')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5" />
              Registrati Partner
            </button>
            <button
              type="button"
              onClick={resetDemo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              RIPRISTINA DEMO
            </button>
          </div>
        </div>
        {(authError || cloudSyncStatus === 'synced') && (
          <div className="max-w-7xl mx-auto mt-1.5 text-[11px] flex items-center justify-between">
            {authError ? (
              <span className="text-red-300">{authError}</span>
            ) : (
              <span className="text-emerald-300">
                Sincronizzazione Cloud Firestore attiva per il tuo account verificato.
              </span>
            )}
          </div>
        )}
      </div>

      {/* Main Active Panel */}
      <div className="flex-1">
        {activePanel === 'customer' && (
          <CustomerStorefront onOpenRegister={(mode) => setRegisterModal(mode)} />
        )}
        {activePanel === 'partner' && <PartnerPortal />}
        {activePanel === 'admin' && <AdminDashboard />}
      </div>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-slate-200 px-4 sm:px-6 py-5 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>
            © 2026 BergamoVicina · Marketplace B2C2B per Bergamo e Provincia · Ambiente dimostrativo isolato
          </p>
          <p>
            Conformità GDPR · Dati IBAN e indirizzi protetti da regole di accesso per ruolo
          </p>
        </div>
      </footer>

      <RegistrationModal mode={registerModal} onClose={() => setRegisterModal(null)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MarketplaceProvider>
        <AppShell />
      </MarketplaceProvider>
    </ErrorBoundary>
  );
}
