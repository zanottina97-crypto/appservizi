import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Plus,
  PauseCircle,
  PlayCircle,
  MapPin,
  Wallet,
  Briefcase,
  AlertTriangle,
  Star,
  ShieldAlert,
} from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { BERGAMO_MUNICIPALITIES } from '../lib/logisticsEngine';
import { formatEuro } from '../lib/pricingEngine';
import { PillarId, ProviderAssignment } from '../types/marketplace';

export function PartnerPortal() {
  const {
    providers,
    activeProvider,
    setActiveProviderId,
    bookings,
    services,
    settlements,
    reviews,
    updateAssignmentStatus,
    reconcilePayment,
    partnerAddService,
    partnerToggleService,
    partnerUpdateAvailability,
  } = useMarketplace();

  const [tab, setTab] = useState<'incarichi' | 'servizi' | 'compensi'>('incarichi');
  const [newTitle, setNewTitle] = useState('');
  const [newPillar, setNewPillar] = useState<PillarId>(activeProvider.categories[0] || 'pet');
  const [newPrice, setNewPrice] = useState('40');
  const [newDuration, setNewDuration] = useState('90');
  const [newDesc, setNewDesc] = useState('');
  const [hoursInput, setHoursInput] = useState(activeProvider.availabilityHours);
  const [cashInputs, setCashInputs] = useState<Record<string, string>>({});
  const [savedAvailability, setSavedAvailability] = useState(false);

  // Gather all assignments belonging strictly to activeProvider
  const myAssignments = useMemo(() => {
    const list: { assignment: ProviderAssignment; booking: (typeof bookings)[number] }[] = [];
    for (const bk of bookings) {
      for (const asn of bk.assignments) {
        if (asn.providerId === activeProvider.id) {
          list.push({ assignment: asn, booking: bk });
        }
      }
    }
    return list;
  }, [bookings, activeProvider.id]);

  const myServices = useMemo(
    () => services.filter((s) => s.providerId === activeProvider.id),
    [services, activeProvider.id],
  );

  const mySettlements = useMemo(
    () => settlements.filter((s) => s.providerId === activeProvider.id),
    [settlements, activeProvider.id],
  );

  const myReviews = useMemo(
    () => reviews.filter((r) => r.providerId === activeProvider.id),
    [reviews, activeProvider.id],
  );

  const stats = useMemo(() => {
    const activeAssignments = myAssignments.filter((x) => x.booking.status !== 'cancellato');
    const pendingCount = activeAssignments.filter((x) => x.assignment.status === 'da_accettare').length;
    const confirmedCount = activeAssignments.filter(
      (x) => x.assignment.status === 'accettato' || x.assignment.status === 'in_corso',
    ).length;
    const completedCount = activeAssignments.filter((x) => x.assignment.status === 'completato').length;
    const grossTotal = activeAssignments.reduce((acc, x) => acc + x.assignment.grossShare, 0);
    const commissionsTotal = activeAssignments.reduce((acc, x) => acc + x.assignment.commissionAmount, 0);
    const netTotal = activeAssignments.reduce((acc, x) => acc + x.assignment.netPayout, 0);

    return {
      pendingCount,
      confirmedCount,
      completedCount,
      grossTotal,
      commissionsTotal,
      netTotal,
    };
  }, [myAssignments]);

  const handleAddService = (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = Number(newPrice);
    const durNum = Number(newDuration);
    if (!newTitle.trim() || Number.isNaN(priceNum) || priceNum <= 0) return;

    partnerAddService({
      pillar: newPillar,
      categoryLabel: `Servizio ${activeProvider.businessName}`,
      title: newTitle.trim(),
      description: newDesc.trim() || `Servizio professionale erogato da ${activeProvider.businessName}.`,
      whatsIncluded: ['Partner verificato BergamoVicina', 'Assistenza clienti inclusa'],
      basePrice: priceNum,
      pricingMode: 'fisso',
      requiresTransport: newPillar === 'pet' || newPillar === 'persona',
      isMultiProviderPackage: false,
      durationMinutes: Number.isNaN(durNum) ? 60 : durNum,
      providerId: activeProvider.id,
      coveredMunicipalities: activeProvider.servedMunicipalities,
      supplements: [],
      active: activeProvider.status === 'attivo',
      requiresQualifiedProvider: newPillar === 'persona' || newPillar === 'sanita',
    });

    setNewTitle('');
    setNewDesc('');
  };

  const toggleMunicipality = (town: string) => {
    const next = activeProvider.servedMunicipalities.includes(town)
      ? activeProvider.servedMunicipalities.filter((t) => t !== town)
      : [...activeProvider.servedMunicipalities, town];
    partnerUpdateAvailability(activeProvider.id, hoursInput, next);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Partner Selector & Header */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-blue-700 mb-1">
              Portale Fornitori B2B · Bergamo e Provincia
            </p>
            <h1 className="text-2xl font-bold text-slate-900">{activeProvider.businessName}</h1>
            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2 mt-1">
              <span>Referente: {activeProvider.contactName}</span>
              <span>·</span>
              <span>Sede: {activeProvider.municipality}</span>
              <span>·</span>
              <span>IBAN: {activeProvider.ibanMasked}</span>
              <span>·</span>
              <span
                className={`font-bold ${
                  activeProvider.status === 'attivo'
                    ? 'text-emerald-700'
                    : activeProvider.status === 'in_verifica'
                      ? 'text-amber-700'
                      : 'text-red-700'
                }`}
              >
                Stato: {activeProvider.status.toUpperCase()}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <select
              value={activeProvider.id}
              onChange={(e) => {
                const nextProv = providers.find((p) => p.id === e.target.value);
                setActiveProviderId(e.target.value);
                if (nextProv) setHoursInput(nextProv.availabilityHours);
              }}
              aria-label="Seleziona partner dimostrativo"
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900"
            >
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.businessName} ({p.status})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Pending Verification / Suspension Warning */}
        {activeProvider.status !== 'attivo' && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex items-start gap-3 text-sm text-amber-950">
            <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>Account in stato "{activeProvider.status.replace('_', ' ')}":</strong> I tuoi servizi non sono ancora prenotabili dai clienti. Passa alla vista <strong>REGIA PROPRIETARIO ADMIN → Gestione Partner</strong> per verificare i documenti e approvare l’attivazione.
            </div>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {[
            { label: 'Da Accettare', value: String(stats.pendingCount), tone: 'text-amber-700' },
            { label: 'Confermati / In Corso', value: String(stats.confirmedCount), tone: 'text-blue-700' },
            { label: 'Completati', value: String(stats.completedCount), tone: 'text-emerald-700' },
            { label: 'Incassi Lordi Servizi', value: formatEuro(stats.grossTotal), tone: 'text-slate-900' },
            { label: 'Commissioni Piattaforma', value: formatEuro(stats.commissionsTotal), tone: 'text-slate-600' },
            { label: 'Compenso Netto Maturato', value: formatEuro(stats.netTotal), tone: 'text-emerald-700' },
          ].map((k) => (
            <div key={k.label} className="bg-white border border-slate-200 rounded-2xl p-4">
              <p className="text-xs text-slate-500 mb-1">{k.label}</p>
              <p className={`text-xl font-bold tabular-nums ${k.tone}`}>{k.value}</p>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          {[
            { id: 'incarichi', label: `Gestione Incarichi (${myAssignments.length})`, icon: Briefcase },
            { id: 'servizi', label: `Servizi & Zone (${myServices.length})`, icon: MapPin },
            { id: 'compensi', label: 'Compensi, Storico & Recensioni', icon: Wallet },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  tab === t.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: ASSIGNMENTS */}
        {tab === 'incarichi' && (
          <div className="space-y-4">
            {myAssignments.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center text-slate-600">
                Nessun incarico assegnato al momento per {activeProvider.businessName}.
              </div>
            ) : (
              myAssignments.map(({ assignment, booking }) => {
                const addressAuthorized =
                  assignment.status === 'accettato' ||
                  assignment.status === 'in_corso' ||
                  assignment.status === 'completato';
                const isInPersonPay =
                  booking.paymentMethod === 'contanti_operatore' ||
                  booking.paymentMethod === 'pos_operatore';

                return (
                  <div
                    key={assignment.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-slate-800">{assignment.orderNumber}</span>
                          <span>·</span>
                          <span>{booking.dayLabel} ({assignment.timeSlot})</span>
                          <span>·</span>
                          <span className="font-semibold text-slate-800">{assignment.municipality}</span>
                          <span>·</span>
                          <span className="text-blue-700 font-semibold">{assignment.stepTitle}</span>
                        </div>
                        <h3 className="text-lg font-bold text-slate-900">{assignment.serviceTitle}</h3>
                        <p className="text-sm text-slate-600">
                          Cliente: {booking.customerName} ·{' '}
                          {addressAuthorized ? (
                            <span className="text-slate-900 font-medium">
                              Indirizzo esecuzione: {assignment.customerAddress}
                            </span>
                          ) : (
                            <span className="text-amber-700">
                              Indirizzo completo visibile dopo accettazione incarico (protezione privacy)
                            </span>
                          )}
                        </p>
                        {assignment.operationalNotes && (
                          <p className="text-xs text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg inline-block">
                            Istruzioni: {assignment.operationalNotes}
                          </p>
                        )}
                      </div>

                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 min-w-[240px] space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-600">Quota lorda incarico</span>
                          <span className="tabular-nums font-semibold">{formatEuro(assignment.grossShare)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">Commissione ({assignment.commissionRate}%)</span>
                          <span className="tabular-nums text-red-700">-{formatEuro(assignment.commissionAmount)}</span>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-slate-200 text-sm font-bold text-emerald-700">
                          <span>Tuo Compenso Netto</span>
                          <span className="tabular-nums">{formatEuro(assignment.netPayout)}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 pt-1">
                          Stato incarico: <strong>{assignment.status.replace('_', ' ')}</strong>
                        </p>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    {booking.status !== 'cancellato' && (
                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {assignment.status === 'da_accettare' && (
                            <>
                              <button
                                type="button"
                                onClick={() => updateAssignmentStatus(booking.id, assignment.id, 'accettato')}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                ACCETTA
                              </button>
                              <button
                                type="button"
                                onClick={() => updateAssignmentStatus(booking.id, assignment.id, 'rifiutato')}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-bold hover:bg-red-50 cursor-pointer"
                              >
                                <XCircle className="w-4 h-4" />
                                RIFIUTA
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateAssignmentStatus(booking.id, assignment.id, 'modifica_richiesta')
                                }
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-50 cursor-pointer"
                              >
                                <Clock className="w-4 h-4" />
                                RICHIEDI MODIFICA
                              </button>
                            </>
                          )}

                          {assignment.status === 'accettato' && (
                            <button
                              type="button"
                              onClick={() => updateAssignmentStatus(booking.id, assignment.id, 'in_corso')}
                              className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-bold hover:bg-blue-800 cursor-pointer"
                            >
                              Avvia Servizio
                            </button>
                          )}

                          {(assignment.status === 'accettato' || assignment.status === 'in_corso') && (
                            <button
                              type="button"
                              onClick={() => updateAssignmentStatus(booking.id, assignment.id, 'completato')}
                              className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 cursor-pointer"
                            >
                              Segna come Completato
                            </button>
                          )}
                        </div>

                        {isInPersonPay && booking.paymentStatus === 'da_incassare_operatore' && (
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              step="0.01"
                              placeholder={String(booking.financialSnapshot.customerTotal)}
                              value={cashInputs[booking.id] ?? String(booking.financialSnapshot.customerTotal)}
                              onChange={(e) =>
                                setCashInputs((prev) => ({ ...prev, [booking.id]: e.target.value }))
                              }
                              className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const amt = Number(
                                  cashInputs[booking.id] ?? booking.financialSnapshot.customerTotal,
                                );
                                if (!Number.isNaN(amt)) reconcilePayment(booking.id, amt, false);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                            >
                              Registra Incasso ({booking.paymentMethod === 'pos_operatore' ? 'POS' : 'Contanti'})
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 2: SERVICES & AVAILABILITY */}
        {tab === 'servizi' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <h2 className="text-lg font-bold text-slate-900">I Tuoi Servizi a Catalogo</h2>
                <p className="text-xs text-slate-500">
                  Puoi sospendere temporaneamente un servizio senza alterare lo storico degli ordini già effettuati. Le commissioni sono gestite dalla piattaforma.
                </p>
                <div className="space-y-3">
                  {myServices.map((srv) => (
                    <div
                      key={srv.id}
                      className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-xs text-slate-500">
                          {srv.pillar.toUpperCase()} · {srv.durationMinutes} min ·{' '}
                          <span className={srv.active ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                            {srv.active ? 'Attivo e prenotabile' : 'Sospeso'}
                          </span>
                        </p>
                        <h3 className="text-base font-bold text-slate-900">{srv.title}</h3>
                        <p className="text-xs text-slate-600">{srv.description}</p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-base font-bold tabular-nums">{formatEuro(srv.basePrice)}</span>
                        <button
                          type="button"
                          onClick={() => partnerToggleService(srv.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            srv.active
                              ? 'border border-amber-300 text-amber-900 hover:bg-amber-50'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          {srv.active ? (
                            <>
                              <PauseCircle className="w-3.5 h-3.5" />
                              Sospendi
                            </>
                          ) : (
                            <>
                              <PlayCircle className="w-3.5 h-3.5" />
                              Attiva
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Add Service */}
              <form
                onSubmit={handleAddService}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
              >
                <h3 className="text-base font-bold text-slate-900">Aggiungi Nuovo Servizio</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Nome servizio (es. Taglio Pelo Estate)"
                    className="sm:col-span-2 px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                  <select
                    value={newPillar}
                    onChange={(e) => setNewPillar(e.target.value as PillarId)}
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="pet">Mondo Pet</option>
                    <option value="persona">Assistenza Persona</option>
                    <option value="casa">Assistenza Casa</option>
                    <option value="sanita">Cliniche & Sanità</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="number"
                    required
                    min="5"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    placeholder="Prezzo prestazione (€)"
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                  <input
                    type="number"
                    required
                    min="15"
                    value={newDuration}
                    onChange={(e) => setNewDuration(e.target.value)}
                    placeholder="Durata stimata (min)"
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Descrizione chiara di cosa è compreso..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Pubblica nel Catalogo Partner
                </button>
              </form>
            </div>

            {/* Availability & Towns */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 h-fit">
              <h3 className="text-base font-bold text-slate-900">Orari e Comuni Coperti</h3>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Fascia Oraria Operativa
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={hoursInput}
                    onChange={(e) => setHoursInput(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      partnerUpdateAvailability(
                        activeProvider.id,
                        hoursInput,
                        activeProvider.servedMunicipalities,
                      );
                      setSavedAvailability(true);
                      setTimeout(() => setSavedAvailability(false), 2000);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    Salva
                  </button>
                </div>
                {savedAvailability && (
                  <p className="text-xs text-emerald-700 mt-1">Disponibilità aggiornata.</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  Comuni Serviti (clicca per attivare/disattivare)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {BERGAMO_MUNICIPALITIES.map((m) => {
                    const active = activeProvider.servedMunicipalities.includes(m.name);
                    return (
                      <button
                        key={m.name}
                        type="button"
                        onClick={() => toggleMunicipality(m.name)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                          active
                            ? 'bg-blue-50 border-blue-300 text-blue-800'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        {m.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PAYOUTS & REVIEWS */}
        {tab === 'compensi' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h2 className="text-lg font-bold text-slate-900">Storico Regolamenti & Bonifici</h2>
              {mySettlements.length === 0 ? (
                <p className="text-sm text-slate-600">
                  I regolamenti periodici compariranno qui alla chiusura del ciclo quindicinale.
                </p>
              ) : (
                <div className="space-y-3">
                  {mySettlements.map((s) => (
                    <div key={s.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm space-y-1">
                      <div className="flex justify-between font-bold text-slate-900">
                        <span>{s.periodLabel}</span>
                        <span className="tabular-nums text-emerald-700">{formatEuro(s.netTransferDue)}</span>
                      </div>
                      <div className="text-xs text-slate-600 flex justify-between">
                        <span>Servizi lordi: {formatEuro(s.grossServices)} · Comm.: -{formatEuro(s.commissionsWithheld)}</span>
                        <span className="font-semibold uppercase">{s.status.replace('_', ' ')}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  Le percentuali di commissione sono impostate dall’amministrazione BergamoVicina e fissate su ogni singolo ordine alla conferma.
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">Affidabilità e Recensioni</h2>
                <span className="text-sm font-bold text-slate-900 tabular-nums">
                  {activeProvider.rating.toFixed(1)} / 5.0 · Puntualità {activeProvider.punctualityScore}%
                </span>
              </div>
              {myReviews.length === 0 ? (
                <p className="text-sm text-slate-600">Nessuna recensione registrata finora.</p>
              ) : (
                <div className="space-y-3">
                  {myReviews.map((rev) => (
                    <div key={rev.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <strong className="text-slate-900">{rev.customerName}</strong>
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                          <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                          {rev.rating}/5
                        </span>
                      </div>
                      <p className="text-sm text-slate-700">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
