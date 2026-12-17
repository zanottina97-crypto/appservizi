import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Map as MapIcon,
  TrendingUp,
  ClipboardList,
  Users,
  Download,
  Sparkles,
  Loader2,
  CheckCircle2,
  Ban,
  Route,
  AlertCircle,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatEuro } from '../lib/pricingEngine';
import { exportBookingsToCsv } from '../lib/pricingEngine';
import { BERGAMO_MUNICIPALITIES } from '../lib/logisticsEngine';
import { BookingStatus, PillarId } from '../types/marketplace';

type AdminTab = 'panoramica' | 'mappa' | 'guadagni' | 'ordini' | 'partner';

export function AdminDashboard() {
  const {
    bookings,
    customers,
    providers,
    routes,
    settings,
    settlements,
    complaints,
    aiRecommendations,
    updateBookingStatus,
    reassignBookingProvider,
    reconcilePayment,
    adminUpdateProviderStatus,
    adminUpdateProviderCommission,
    adminUpdateSettings,
    adminOptimizeRoute,
    adminMarkSettlementPaid,
    adminUpdateComplaintStatus,
    adminUpdateAiRecommendation,
  } = useMarketplace();

  const [tab, setTab] = useState<AdminTab>('panoramica');
  const [filterMunicipality, setFilterMunicipality] = useState('all');
  const [filterPillar, setFilterPillar] = useState<'all' | PillarId>('all');
  const [filterProvider, setFilterProvider] = useState('all');

  // AI Insights (IA 5) & Route AI (IA 3) state
  const [aiInsightsLoading, setAiInsightsLoading] = useState(false);
  const [aiInsightsError, setAiInsightsError] = useState('');
  const [aiInsights, setAiInsights] = useState<{
    headline: string;
    topOpportunity: string;
    logisticsEfficiencyNote: string;
    recommendedActions: string[];
  } | null>(null);

  const [routeAdvice, setRouteAdvice] = useState<Record<string, string>>({});
  const [routeLoadingId, setRouteLoadingId] = useState<string | null>(null);

  // Integration readiness status
  const [integrations, setIntegrations] = useState<Record<
    string,
    { configured: boolean; label: string; mode?: string }
  > | null>(null);

  useEffect(() => {
    fetch('/api/integrations/status')
      .then((r) => r.json())
      .then((data) => setIntegrations(data))
      .catch(() => setIntegrations(null));
  }, []);

  // Compute live metrics strictly from active bookings array
  const metrics = useMemo(() => {
    const validBookings = bookings.filter((b) => b.status !== 'cancellato');
    const pending = bookings.filter((b) => b.status === 'in_attesa').length;
    const confirmed = bookings.filter((b) => b.status === 'confermato' || b.status === 'in_corso').length;
    const completed = bookings.filter((b) => b.status === 'completato').length;
    const cancelled = bookings.filter((b) => b.status === 'cancellato').length;

    const totalCustomerPaid = validBookings.reduce((a, b) => a + b.financialSnapshot.customerTotal, 0);
    const totalCommissions = validBookings.reduce((a, b) => a + b.financialSnapshot.commissionAmount, 0);
    const totalLogistics = validBookings.reduce((a, b) => a + b.financialSnapshot.logisticsRevenue, 0);
    const totalPlatformGross = validBookings.reduce((a, b) => a + b.financialSnapshot.platformGrossRevenue, 0);
    const totalPartnerPayout = validBookings.reduce((a, b) => a + b.financialSnapshot.providerPayout, 0);
    const totalOperatingCosts = validBookings.reduce(
      (a, b) => a + b.financialSnapshot.estimatedOperatingCost,
      0,
    );
    const totalOperatingMargin = validBookings.reduce(
      (a, b) => a + b.financialSnapshot.estimatedOperatingMargin,
      0,
    );

    const toReconcile = validBookings.filter(
      (b) =>
        b.paymentStatus === 'da_incassare_operatore' ||
        b.paymentStatus === 'incassato_da_riconciliare',
    );

    const activeProviders = providers.filter((p) => p.status === 'attivo').length;
    const giaInZonaCount = validBookings.filter((b) => b.usedGiaInZona).length;

    // Breakdown by category
    const byCategory = (['pet', 'persona', 'casa', 'sanita'] as PillarId[]).map((pid) => {
      const catOrders = validBookings.filter((b) => b.pillar === pid);
      return {
        id: pid,
        name: settings.categories[pid].name,
        ordersCount: catOrders.length,
        commissions: catOrders.reduce((a, b) => a + b.financialSnapshot.commissionAmount, 0),
        logistics: catOrders.reduce((a, b) => a + b.financialSnapshot.logisticsRevenue, 0),
        gross: catOrders.reduce((a, b) => a + b.financialSnapshot.platformGrossRevenue, 0),
      };
    });

    // Breakdown by municipality
    const byTownMap = new Map<string, { town: string; orders: number; margin: number; gross: number }>();
    for (const bk of validBookings) {
      const cur = byTownMap.get(bk.municipality) || {
        town: bk.municipality,
        orders: 0,
        margin: 0,
        gross: 0,
      };
      cur.orders += 1;
      cur.gross += bk.financialSnapshot.platformGrossRevenue;
      cur.margin += bk.financialSnapshot.estimatedOperatingMargin;
      byTownMap.set(bk.municipality, cur);
    }

    return {
      totalBookings: bookings.length,
      validCount: validBookings.length,
      pending,
      confirmed,
      completed,
      cancelled,
      totalCustomerPaid,
      totalCommissions,
      totalLogistics,
      totalPlatformGross,
      totalPartnerPayout,
      totalOperatingCosts,
      totalOperatingMargin,
      avgOrderGross: validBookings.length > 0 ? totalPlatformGross / validBookings.length : 0,
      toReconcile,
      activeProviders,
      giaInZonaCount,
      byCategory,
      byTown: Array.from(byTownMap.values()).sort((a, b) => b.gross - a.gross),
    };
  }, [bookings, providers, settings]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (filterMunicipality !== 'all' && b.municipality !== filterMunicipality) return false;
      if (filterPillar !== 'all' && b.pillar !== filterPillar) return false;
      if (filterProvider !== 'all' && b.providerId !== filterProvider) return false;
      return true;
    });
  }, [bookings, filterMunicipality, filterPillar, filterProvider]);

  const handleExportCsv = () => {
    const csv = exportBookingsToCsv(filteredBookings);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BergamoVicina-Report-Guadagni-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunAiInsights = async () => {
    setAiInsightsLoading(true);
    setAiInsightsError('');
    try {
      const res = await fetch('/api/ai/admin-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          metricsSnapshot: {
            totalBookings: metrics.totalBookings,
            platformGrossRevenue: metrics.totalPlatformGross,
            estimatedOperatingMargin: metrics.totalOperatingMargin,
            giaInZonaAdoption: `${metrics.giaInZonaCount}/${metrics.validCount}`,
            byCategory: metrics.byCategory,
            byTown: metrics.byTown,
            activeRoutes: routes.map((r) => ({
              code: r.code,
              town: r.primaryMunicipality,
              load: `${r.bookedCount}/${r.maxCapacity}`,
            })),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) setAiInsightsError(data.error || 'Errore analisi IA.');
      else setAiInsights(data);
    } catch {
      setAiInsightsError('Impossibile contattare il server per analisi IA.');
    } finally {
      setAiInsightsLoading(false);
    }
  };

  const handleOptimizeRouteWithAi = async (routeId: string) => {
    const optimized = adminOptimizeRoute(routeId);
    if (!optimized) return;
    setRouteLoadingId(routeId);
    try {
      const res = await fetch('/api/ai/optimize-route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routeCode: optimized.code,
          primaryMunicipality: optimized.primaryMunicipality,
          stops: optimized.stops,
        }),
      });
      const data = await res.json();
      if (res.ok && data.advice) {
        setRouteAdvice((prev) => ({ ...prev, [routeId]: data.advice }));
      }
    } catch {
      // keep local optimization even if AI advice fails
    } finally {
      setRouteLoadingId(null);
    }
  };

  // Map projection helper for Bergamo province towns
  const projectToSvg = (lat: number, lng: number) => {
    const minLat = 45.50;
    const maxLat = 45.73;
    const minLng = 9.56;
    const maxLng = 9.76;
    const x = ((lng - minLng) / (maxLng - minLng)) * 680 + 60;
    const y = (1 - (lat - minLat) / (maxLat - minLat)) * 340 + 40;
    return { x, y };
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar Navigation */}
      <aside className="lg:w-64 bg-slate-900 text-slate-100 p-4 lg:p-5 shrink-0">
        <div className="pb-4 mb-4 border-b border-slate-800">
          <p className="text-xs text-slate-400">Regia Proprietario</p>
          <h1 className="text-lg font-bold text-white">Centro di Controllo</h1>
        </div>
        <nav className="flex lg:flex-col gap-1.5 overflow-x-auto">
          {[
            { id: 'panoramica', label: 'Panoramica & IA', icon: LayoutDashboard },
            { id: 'mappa', label: 'Mappa Logistica', icon: MapIcon },
            { id: 'guadagni', label: 'Centro Guadagni', icon: TrendingUp },
            { id: 'ordini', label: `Ordini (${bookings.length})`, icon: ClipboardList },
            { id: 'partner', label: `Partner (${providers.length})`, icon: Users },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as AdminTab)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  tab === item.id
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Viewport */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 overflow-x-hidden">
        {/* TAB 1: PANORAMICA & IA */}
        {tab === 'panoramica' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">Panoramica Operativa Bergamo</h2>
                <p className="text-sm text-slate-600">
                  Tutti i numeri derivano in tempo reale dagli ordini e dai giri registrati nel database condiviso.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunAiInsights}
                disabled={aiInsightsLoading}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {aiInsightsLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                Analisi Strategica IA
              </button>
            </div>

            {/* KPI Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Totale Prenotazioni', value: `${metrics.totalBookings}`, sub: `${metrics.pending} in attesa · ${metrics.confirmed} attivi · ${metrics.completed} compl.` },
                { label: 'Ricavo Lordo Piattaforma', value: formatEuro(metrics.totalPlatformGross), sub: `Comm. ${formatEuro(metrics.totalCommissions)} + Log. ${formatEuro(metrics.totalLogistics)}` },
                { label: 'Margine Operativo Stimato', value: formatEuro(metrics.totalOperatingMargin), sub: `Al netto di ${formatEuro(metrics.totalOperatingCosts)} costi stimati` },
                { label: 'Spettante ai Partner', value: formatEuro(metrics.totalPartnerPayout), sub: `${metrics.activeProviders} partner attivi su ${providers.length}` },
                { label: 'Clienti Registrati', value: `${customers.length}`, sub: 'Iscrizione gratuita attiva' },
                { label: 'Giri "Già in Zona"', value: `${metrics.giaInZonaCount} ordini`, sub: `${routes.length} giri attivi su Bergamo` },
                { label: 'Da Riconciliare (Contanti/POS)', value: `${metrics.toReconcile.length}`, sub: 'Incassi in presenza da verificare' },
                { label: 'Ordini Cancellati', value: `${metrics.cancelled}`, sub: 'Slot liberati automaticamente' },
              ].map((kpi) => (
                <div key={kpi.label} className="bg-white border border-slate-200 rounded-2xl p-4">
                  <p className="text-xs text-slate-500">{kpi.label}</p>
                  <p className="text-2xl font-bold tabular-nums text-slate-900 mt-1">{kpi.value}</p>
                  <p className="text-xs text-slate-500 mt-1">{kpi.sub}</p>
                </div>
              ))}
            </div>

            {/* AI Insights Output */}
            {aiInsightsError && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{aiInsightsError}</span>
              </div>
            )}
            {aiInsights && (
              <div className="bg-white border border-blue-200 rounded-2xl p-6 space-y-3">
                <div className="flex items-center gap-2 text-blue-800 text-xs font-bold">
                  <Sparkles className="w-4 h-4" />
                  ASSISTENTE AMMINISTRATIVO IA (GEMINI 4)
                </div>
                <h3 className="text-lg font-bold text-slate-900">{aiInsights.headline}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-xs font-semibold text-slate-500 mb-1">Opportunità Principale</p>
                    <p className="text-slate-800">{aiInsights.topOpportunity}</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-xs font-semibold text-slate-500 mb-1">Efficienza Giri Logistici</p>
                    <p className="text-slate-800">{aiInsights.logisticsEfficiencyNote}</p>
                  </div>
                </div>
                <ul className="space-y-1.5 text-sm text-slate-700 pt-1">
                  {aiInsights.recommendedActions.map((act, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{act}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* AI Recommendations Queue + Integration Readiness */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <h3 className="text-base font-bold text-slate-900">Proposte IA da Approvare</h3>
                {aiRecommendations.map((rec) => (
                  <div key={rec.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-blue-700 uppercase">{rec.type}</span>
                      <span className="font-semibold text-slate-700">{rec.impactLabel}</span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">{rec.title}</p>
                    <p className="text-xs text-slate-600">{rec.summary}</p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs text-slate-500">Stato: {rec.status}</span>
                      {rec.status === 'proposto' && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => adminUpdateAiRecommendation(rec.id, 'approvato')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Approva
                          </button>
                          <button
                            type="button"
                            onClick={() => adminUpdateAiRecommendation(rec.id, 'ignorato')}
                            className="px-2.5 py-1 rounded-lg border border-slate-300 text-slate-700 text-xs cursor-pointer"
                          >
                            Ignora
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <h3 className="text-base font-bold text-slate-900">Stato Integrazioni Esterne (Fase 4)</h3>
                <p className="text-xs text-slate-500">
                  Le integrazioni esterne non collegate a chiavi live operano in modalità demo dichiarata e sono pronte per le credenziali di lancio.
                </p>
                <div className="space-y-2">
                  {integrations ? (
                    Object.entries(integrations).map(([key, info]) => (
                      <div key={key} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">{info.label}</span>
                        <span
                          className={`font-semibold ${
                            info.configured ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {info.configured ? 'Attivo' : 'Predisposto (richiede credenziali)'}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-500">Verifica stato integrazioni...</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SMART LOGISTICS MAP */}
        {tab === 'mappa' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">
                Mappa Logistica Intelligente — Bergamo e Provincia
              </h2>
              <p className="text-sm text-slate-600">
                Visualizza comuni coperti, capacità residua dei mezzi e ottimizza l’ordine delle fermate per ridurre i chilometri a vuoto.
              </p>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              {/* Custom Spatial SVG Map of Bergamo Province */}
              <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900">Rete Comuni & Giri Attivi</h3>
                  <div className="flex items-center gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                      Giro Già in Zona
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                      Comune coperto
                    </span>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 overflow-hidden">
                  <svg viewBox="0 0 800 420" className="w-full h-auto">
                    {/* Draw route connections */}
                    {routes.map((rt, rIdx) => {
                      const colors = ['#15803d', '#1d4ed8', '#b45309'];
                      const color = colors[rIdx % colors.length];
                      const coords = rt.coveredMunicipalities
                        .map((name) => BERGAMO_MUNICIPALITIES.find((m) => m.name === name))
                        .filter(Boolean)
                        .map((m) => projectToSvg(m!.lat, m!.lng));
                      if (coords.length < 2) return null;
                      const points = coords.map((c) => `${c.x},${c.y}`).join(' ');
                      return (
                        <polyline
                          key={rt.id}
                          points={points}
                          fill="none"
                          stroke={color}
                          strokeWidth="2.5"
                          strokeDasharray="6 4"
                          opacity="0.7"
                        />
                      );
                    })}

                    {/* Draw Bergamo municipalities */}
                    {BERGAMO_MUNICIPALITIES.map((town) => {
                      const { x, y } = projectToSvg(town.lat, town.lng);
                      const activeRoute = routes.find((r) =>
                        r.primaryMunicipality.toLowerCase() === town.name.toLowerCase(),
                      );
                      return (
                        <g key={town.name}>
                          <circle
                            cx={x}
                            cy={y}
                            r={activeRoute ? 11 : 6}
                            fill={activeRoute ? '#15803d' : '#64748b'}
                            stroke="#ffffff"
                            strokeWidth="2"
                          />
                          {activeRoute && (
                            <text
                              x={x}
                              y={y + 3.5}
                              textAnchor="middle"
                              fill="#ffffff"
                              fontSize="10"
                              fontWeight="bold"
                            >
                              {Math.max(0, activeRoute.maxCapacity - activeRoute.bookedCount)}
                            </text>
                          )}
                          <text
                            x={x}
                            y={y - 14}
                            textAnchor="middle"
                            fill="#0f172a"
                            fontSize="11"
                            fontWeight={activeRoute ? '700' : '500'}
                          >
                            {town.name}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>

              {/* Active Logistics Routes List */}
              <div className="xl:col-span-5 space-y-4">
                {routes.map((rt) => {
                  const remaining = Math.max(0, rt.maxCapacity - rt.bookedCount);
                  return (
                    <div key={rt.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-xs font-mono font-bold text-blue-700">{rt.code}</span>
                          <h3 className="text-base font-bold text-slate-900">
                            {rt.primaryMunicipality} · {rt.dayLabel}
                          </h3>
                          <p className="text-xs text-slate-600">
                            {rt.timeSlot} · {rt.operatorName}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-bold tabular-nums px-2.5 py-1 rounded-lg ${
                            remaining > 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {remaining} / {rt.maxCapacity} liberi
                        </span>
                      </div>

                      <p className="text-xs text-slate-500">
                        Comuni raggruppati: {rt.coveredMunicipalities.join(', ')}
                      </p>

                      <div className="space-y-1.5">
                        {rt.stops.map((st) => (
                          <div
                            key={st.id}
                            className="text-xs p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between"
                          >
                            <span>
                              <strong className="tabular-nums mr-1.5">#{st.sequenceOrder}</strong>
                              {st.orderNumber} · {st.municipality} ({st.stopType})
                            </span>
                            <span className="tabular-nums text-slate-500">
                              ~{st.estimatedTravelMinutesFromPrev} min
                            </span>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOptimizeRouteWithAi(rt.id)}
                        disabled={routeLoadingId === rt.id}
                        className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                      >
                        {routeLoadingId === rt.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Route className="w-3.5 h-3.5" />
                        )}
                        Ottimizza Fermate & Analisi IA (IA 3)
                      </button>

                      {routeAdvice[rt.id] && (
                        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-950">
                          {routeAdvice[rt.id]}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: CENTRO CONTROLLO GUADAGNI */}
        {tab === 'guadagni' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">Centro Controllo Guadagni</h2>
                <p className="text-sm text-slate-600">
                  Motore economico a doppio guadagno configurabile. Gli ordini passati mantengono lo snapshot storico dei prezzi.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                Esporta Report CSV (Excel)
              </button>
            </div>

            {/* Configurable Economic Engine */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <h3 className="text-base font-bold text-slate-900">
                Configurazione Commissioni B2B e Tariffe Logistiche B2C (per nuovi ordini)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {(['pet', 'persona', 'casa', 'sanita'] as PillarId[]).map((pid) => {
                  const cat = settings.categories[pid];
                  return (
                    <div key={pid} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <p className="text-sm font-bold text-slate-900">{cat.name}</p>
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">Commissione B2B (%)</label>
                        <input
                          type="number"
                          min="0"
                          max="50"
                          value={cat.defaultCommissionRate}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(50, Number(e.target.value) || 0));
                            adminUpdateSettings((prev) => ({
                              ...prev,
                              categories: {
                                ...prev.categories,
                                [pid]: { ...prev.categories[pid], defaultCommissionRate: val },
                              },
                            }));
                          }}
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">Tariffa Logistica Base (€)</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={cat.defaultLogisticsFee}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            adminUpdateSettings((prev) => ({
                              ...prev,
                              categories: {
                                ...prev.categories,
                                [pid]: { ...prev.categories[pid], defaultLogisticsFee: val },
                              },
                            }));
                          }}
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Capacità max mezzo per giro
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={settings.defaultVehicleCapacity}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(10, Number(e.target.value) || 3));
                      adminUpdateSettings((prev) => ({ ...prev, defaultVehicleCapacity: val }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Agevolazione "Già in Zona" (€)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={settings.giaInZonaDiscountEuro}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      adminUpdateSettings((prev) => ({ ...prev, giaInZonaDiscountEuro: val }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Numero Verde Assistenza
                  </label>
                  <input
                    type="text"
                    value={settings.supportPhone}
                    onChange={(e) =>
                      adminUpdateSettings((prev) => ({ ...prev, supportPhone: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Category & Town Comparison */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <h3 className="text-base font-bold text-slate-900">Confronto Ricavi per Categoria</h3>
                <div className="space-y-3">
                  {metrics.byCategory.map((c) => {
                    const widthPct =
                      metrics.totalPlatformGross > 0
                        ? Math.round((c.gross / metrics.totalPlatformGross) * 100)
                        : 0;
                    return (
                      <div key={c.id} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold text-slate-800">
                          <span>{c.name} ({c.ordersCount} ordini)</span>
                          <span className="tabular-nums">{formatEuro(c.gross)}</span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-blue-700 rounded-full" style={{ width: `${widthPct}%` }} />
                        </div>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          Comm. B2B: {formatEuro(c.commissions)} · Logistica B2C: {formatEuro(c.logistics)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <h3 className="text-base font-bold text-slate-900">Margine per Comune & Proiezioni</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {[
                    { label: 'Media/Ordine', val: formatEuro(metrics.avgOrderGross) },
                    { label: 'Proiez. Settimanale', val: formatEuro(metrics.totalPlatformGross * 1.4) },
                    { label: 'Proiez. Mensile', val: formatEuro(metrics.totalPlatformGross * 5.2) },
                    { label: 'Proiez. Annuale', val: formatEuro(metrics.totalPlatformGross * 62) },
                  ].map((p) => (
                    <div key={p.label} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <p className="text-slate-500">{p.label}</p>
                      <p className="font-bold tabular-nums text-slate-900 mt-0.5">{p.val}</p>
                    </div>
                  ))}
                </div>
                <div className="space-y-1.5 pt-2">
                  {metrics.byTown.map((t) => (
                    <div key={t.town} className="flex justify-between text-xs py-1.5 border-b border-slate-100">
                      <span className="font-medium text-slate-800">{t.town} ({t.orders} ord.)</span>
                      <span className="tabular-nums text-slate-700">
                        Lordo: <strong>{formatEuro(t.gross)}</strong> · Margine est.:{' '}
                        <strong className="text-emerald-700">{formatEuro(t.margin)}</strong>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Individual Order Economic Breakdown Ledger */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 overflow-x-auto">
              <h3 className="text-base font-bold text-slate-900">
                Dettaglio Doppio Guadagno per Singolo Ordine (Snapshot Storico)
              </h3>
              <table className="w-full text-left text-xs min-w-[820px]">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Ordine</th>
                    <th className="py-2 pr-3">Comune</th>
                    <th className="py-2 pr-3 text-right">Tot. Cliente</th>
                    <th className="py-2 pr-3 text-right">Servizio</th>
                    <th className="py-2 pr-3 text-right">Logistica</th>
                    <th className="py-2 pr-3 text-right">Comm. % / €</th>
                    <th className="py-2 pr-3 text-right">Partner Netto</th>
                    <th className="py-2 pr-3 text-right">Ricavo Lordo</th>
                    <th className="py-2 text-right">Margine Est.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bookings.map((b) => {
                    const f = b.financialSnapshot;
                    return (
                      <tr key={b.id} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3 font-mono font-semibold text-slate-800">{b.orderNumber}</td>
                        <td className="py-2.5 pr-3">{b.municipality}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums font-bold">{formatEuro(f.customerTotal)}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">{formatEuro(f.servicePrice)}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">{formatEuro(f.logisticsFee)}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">
                          {f.commissionRate}% ({formatEuro(f.commissionAmount)})
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">{formatEuro(f.providerPayout)}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums font-bold text-blue-700">
                          {formatEuro(f.platformGrossRevenue)}
                        </td>
                        <td className="py-2.5 text-right tabular-nums font-semibold text-emerald-700">
                          {formatEuro(f.estimatedOperatingMargin)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Settlements */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-900">Regolamenti Economici Fornitori</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {settlements.map((s) => (
                  <div key={s.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                    <div className="text-xs space-y-0.5">
                      <p className="font-bold text-sm text-slate-900">{s.providerName}</p>
                      <p className="text-slate-600">{s.periodLabel}</p>
                      <p className="text-slate-700 tabular-nums">
                        Netto da bonificare: <strong>{formatEuro(s.netTransferDue)}</strong> (incassato in contanti: {formatEuro(s.cashCollectedByProvider)})
                      </p>
                    </div>
                    {s.status === 'da_saldare' ? (
                      <button
                        type="button"
                        onClick={() => adminMarkSettlementPaid(s.id)}
                        className="px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                      >
                        Segna Saldato
                      </button>
                    ) : (
                      <span className="text-xs font-bold text-emerald-700">SALDATO</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: GESTIONE ORDINI */}
        {tab === 'ordini' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-bold text-slate-900">Gestione Ordini & Riconciliazione</h2>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filterMunicipality}
                  onChange={(e) => setFilterMunicipality(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium"
                >
                  <option value="all">Tutti i Comuni</option>
                  {BERGAMO_MUNICIPALITIES.map((m) => (
                    <option key={m.name} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <select
                  value={filterPillar}
                  onChange={(e) => setFilterPillar(e.target.value as 'all' | PillarId)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium"
                >
                  <option value="all">Tutte le Categorie</option>
                  <option value="pet">Mondo Pet</option>
                  <option value="persona">Assistenza Persona</option>
                  <option value="casa">Assistenza Casa</option>
                  <option value="sanita">Cliniche</option>
                </select>
                <select
                  value={filterProvider}
                  onChange={(e) => setFilterProvider(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium"
                >
                  <option value="all">Tutti i Partner</option>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.businessName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-3">
              {filteredBookings.map((bk) => (
                <div key={bk.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-slate-900">{bk.orderNumber}</span>
                        <span>·</span>
                        <span>{bk.dayLabel} ({bk.timeSlot})</span>
                        <span>·</span>
                        <span>{bk.municipality}</span>
                        <span>·</span>
                        <span>Cliente: {bk.customerName}</span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mt-1">{bk.serviceTitle}</h3>
                      <p className="text-xs text-slate-600">
                        Pagamento: {bk.paymentMethod.replace('_', ' ')} ({bk.paymentStatus.replace(/_/g, ' ')}) ·{' '}
                        Incarichi generati: {bk.assignments.length}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={bk.status}
                        onChange={(e) => updateBookingStatus(bk.id, e.target.value as BookingStatus)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                      >
                        <option value="in_attesa">In attesa</option>
                        <option value="confermato">Confermato</option>
                        <option value="in_corso">In corso</option>
                        <option value="completato">Completato</option>
                        <option value="cancellato">Cancellato</option>
                      </select>

                      <select
                        value={bk.providerId}
                        onChange={(e) => reassignBookingProvider(bk.id, e.target.value)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      >
                        {providers.map((p) => (
                          <option key={p.id} value={p.id}>
                            Partner: {p.businessName}
                          </option>
                        ))}
                      </select>

                      {bk.paymentStatus === 'incassato_da_riconciliare' && (
                        <button
                          type="button"
                          onClick={() =>
                            reconcilePayment(
                              bk.id,
                              bk.collectedAmount ?? bk.financialSnapshot.customerTotal,
                              true,
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Riconcilia Incasso
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {complaints.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <h3 className="text-base font-bold text-slate-900">Ticket Assistenza e Reclami</h3>
                {complaints.map((c) => (
                  <div key={c.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                    <div className="text-xs">
                      <p className="font-bold text-slate-900">{c.subject} ({c.orderNumber})</p>
                      <p className="text-slate-600">{c.customerName}: {c.description}</p>
                    </div>
                    <select
                      value={c.status}
                      onChange={(e) =>
                        adminUpdateComplaintStatus(c.id, e.target.value as typeof c.status)
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    >
                      <option value="aperto">Aperto</option>
                      <option value="in_gestione">In gestione</option>
                      <option value="risolto">Risolto</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: GESTIONE PARTNER */}
        {tab === 'partner' && (
          <div className="space-y-4">
            <h2 className="text-2xl font-bold text-slate-900">Gestione & Approvazione Partner B2B</h2>
            <div className="space-y-4">
              {providers.map((p) => (
                <div key={p.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                        <span
                          className={`font-bold uppercase ${
                            p.status === 'attivo'
                              ? 'text-emerald-700'
                              : p.status === 'in_verifica'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}
                        >
                          {p.status.replace('_', ' ')}
                        </span>
                        <span>·</span>
                        <span>P.IVA/CF: {p.vatOrTaxCode}</span>
                        <span>·</span>
                        <span>Sede: {p.municipality}</span>
                        <span>·</span>
                        <span>Rating: {p.rating.toFixed(1)}/5 · Puntualità {p.punctualityScore}%</span>
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 mt-1">{p.businessName}</h3>
                      <p className="text-xs text-slate-600">
                        Referente: {p.contactName} ({p.email}) · Zone: {p.servedMunicipalities.join(', ')}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        Documenti: {p.documents.map((d) => `${d.title} (${d.status})`).join(' · ')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1.5 mr-2">
                        <label className="text-xs text-slate-600">Comm. %:</label>
                        <input
                          type="number"
                          min="0"
                          max="50"
                          placeholder="Default"
                          value={p.customCommissionRate ?? ''}
                          onChange={(e) => {
                            const val = e.target.value === '' ? undefined : Number(e.target.value);
                            adminUpdateProviderCommission(p.id, val);
                          }}
                          className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs tabular-nums"
                        />
                      </div>

                      {p.status !== 'attivo' && (
                        <button
                          type="button"
                          onClick={() => adminUpdateProviderStatus(p.id, 'attivo')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Approva e Attiva
                        </button>
                      )}
                      {p.status !== 'sospeso' && (
                        <button
                          type="button"
                          onClick={() => adminUpdateProviderStatus(p.id, 'sospeso')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-300 text-amber-900 text-xs font-semibold hover:bg-amber-50 cursor-pointer"
                        >
                          <Ban className="w-4 h-4" />
                          Sospendi
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
