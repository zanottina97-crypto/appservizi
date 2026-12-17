import React, { useMemo, useState } from 'react';
import {
  X,
  MapPin,
  Calendar,
  CreditCard,
  Banknote,
  CheckCircle2,
  Truck,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { PaymentMethod, ServiceItem, SlotAvailabilityProposal } from '../types/marketplace';
import { useMarketplace } from '../context/MarketplaceContext';
import { BERGAMO_MUNICIPALITIES, findSmartSlotProposals } from '../lib/logisticsEngine';
import { UPCOMING_DEMO_DATES } from '../data/demoData';
import { calculateDoubleRevenue, formatEuro } from '../lib/pricingEngine';

interface Props {
  service: ServiceItem | null;
  initialMunicipality?: string;
  onClose: () => void;
}

export function BookingWizardModal({ service, initialMunicipality, onClose }: Props) {
  const {
    activeCustomer,
    providers,
    routes,
    bookings,
    settings,
    promoCodes,
    createBooking,
  } = useMarketplace();

  const defaultAddr = activeCustomer.addresses.find((a) => a.isDefault) || activeCustomer.addresses[0];
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [municipality, setMunicipality] = useState(
    initialMunicipality || defaultAddr?.municipality || 'Zanica',
  );
  const [address, setAddress] = useState(defaultAddr?.street || 'Via Roma 12');
  const [notes, setNotes] = useState('');
  const [selectedSupplementIds, setSelectedSupplementIds] = useState<string[]>([]);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [selectedSlot, setSelectedSlot] = useState<SlotAvailabilityProposal | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('carta_online');
  const [confirmedOrderNumber, setConfirmedOrderNumber] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const provider = useMemo(
    () => providers.find((p) => p.id === service?.providerId),
    [providers, service],
  );

  const slotProposals = useMemo(() => {
    if (!service) return [];
    return findSmartSlotProposals({
      municipality,
      service,
      routes,
      bookings,
      settings,
      upcomingDates: UPCOMING_DEMO_DATES,
    });
  }, [service, municipality, routes, bookings, settings]);

  const appliedPromo = useMemo(() => {
    const clean = promoCodeInput.trim().toUpperCase();
    if (!clean) return null;
    return promoCodes.find((p) => p.code === clean && p.active) || null;
  }, [promoCodeInput, promoCodes]);

  const livePricing = useMemo(() => {
    if (!service) return null;
    return calculateDoubleRevenue({
      service,
      provider,
      municipality,
      selectedSupplementIds,
      promoDiscountEuro: appliedPromo?.discountAmount || 0,
      isGiaInZona: selectedSlot?.isGiaInZona ?? false,
      settings,
    });
  }, [service, provider, municipality, selectedSupplementIds, appliedPromo, selectedSlot, settings]);

  if (!service || !livePricing) return null;

  const toggleSupplement = (id: string) => {
    setSelectedSupplementIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleConfirm = () => {
    setErrorMsg('');
    if (!selectedSlot || selectedSlot.indicator === 'rosso') {
      setErrorMsg('Seleziona una fascia oraria disponibile.');
      return;
    }
    if (address.trim().length < 4) {
      setErrorMsg('Inserisci un indirizzo completo per ritiro o intervento.');
      return;
    }

    const created = createBooking({
      serviceId: service.id,
      municipality,
      address: address.trim(),
      slot: selectedSlot,
      notes: notes.trim(),
      selectedSupplementIds,
      promoCode: appliedPromo?.code,
      paymentMethod,
    });
    setConfirmedOrderNumber(created.orderNumber);
    setStep(4);
  };

  const indicatorStyle = (indicator: SlotAvailabilityProposal['indicator']) => {
    switch (indicator) {
      case 'verde':
        return {
          card: 'border-emerald-500 bg-emerald-50/70',
          badge: 'text-emerald-800',
          dot: 'bg-emerald-600',
        };
      case 'blu':
        return {
          card: 'border-blue-300 bg-blue-50/50',
          badge: 'text-blue-800',
          dot: 'bg-blue-600',
        };
      case 'arancione':
        return {
          card: 'border-amber-400 bg-amber-50/60',
          badge: 'text-amber-800',
          dot: 'bg-amber-600',
        };
      case 'rosso':
        return {
          card: 'border-red-200 bg-red-50/50 opacity-60 cursor-not-allowed',
          badge: 'text-red-700',
          dot: 'bg-red-600',
        };
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full p-6 md:p-8 my-8 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-blue-700 mb-1">
              {service.categoryLabel} · {service.providerName}
            </p>
            <h2 className="text-xl md:text-2xl font-bold text-slate-900">{service.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi prenotazione"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper */}
        {step < 4 && (
          <div className="flex items-center gap-2 py-4 border-b border-slate-100 text-xs sm:text-sm">
            {[
              { n: 1, label: '1. Indirizzo e dettagli' },
              { n: 2, label: '2. Date Già in Zona' },
              { n: 3, label: '3. Riepilogo e Pagamento' },
            ].map((item) => (
              <div
                key={item.n}
                className={`px-3 py-1.5 rounded-lg font-medium ${
                  step === item.n
                    ? 'bg-blue-700 text-white'
                    : step > item.n
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-slate-100 text-slate-500'
                }`}
              >
                {item.label}
              </div>
            ))}
          </div>
        )}

        {/* STEP 1: Address & Options */}
        {step === 1 && (
          <div className="mt-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Comune di servizio *
                </label>
                <select
                  value={municipality}
                  onChange={(e) => {
                    setMunicipality(e.target.value);
                    setSelectedSlot(null);
                  }}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {BERGAMO_MUNICIPALITIES.map((m) => (
                    <option key={m.name} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Via e numero civico *
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Es. Via Marconi 14"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            {service.supplements.length > 0 && (
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-2">
                  Opzioni aggiuntive facoltative
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {service.supplements.map((sup) => {
                    const checked = selectedSupplementIds.includes(sup.id);
                    return (
                      <button
                        key={sup.id}
                        type="button"
                        onClick={() => toggleSupplement(sup.id)}
                        className={`flex items-center justify-between p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          checked
                            ? 'border-blue-600 bg-blue-50 text-blue-900'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <span className="text-sm font-medium">{sup.label}</span>
                        <span className="text-sm font-semibold tabular-nums">+{formatEuro(sup.price)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Note per l’operatore (citofono, esigenze)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Es. Cane socievole, citofono scala B"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Codice Promozionale (opzionale)
                </label>
                <div className="relative">
                  <Tag className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={promoCodeInput}
                    onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                    placeholder="Es. BENVENUTOBG"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm uppercase"
                  />
                </div>
                {appliedPromo && (
                  <p className="mt-1 text-xs text-emerald-700 font-medium">
                    Sconto applicato: -{formatEuro(appliedPromo.discountAmount)} ({appliedPromo.description})
                  </p>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
              <div className="text-sm text-slate-600">
                Prestazione base: <strong className="tabular-nums text-slate-900">{formatEuro(livePricing.servicePrice)}</strong>
                {service.requiresTransport && (
                  <>
                    {' '}
                    + Logistica da <strong className="tabular-nums text-slate-900">{formatEuro(livePricing.logisticsFee)}</strong>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (address.trim().length < 4) {
                    setErrorMsg('Inserisci un indirizzo valido prima di continuare.');
                    return;
                  }
                  setErrorMsg('');
                  setStep(2);
                }}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-700 text-white text-base font-semibold hover:bg-blue-800 cursor-pointer"
              >
                Verifica Date Disponibili
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            {errorMsg && <p className="text-sm text-red-700">{errorMsg}</p>}
          </div>
        )}

        {/* STEP 2: AI Smart Calendar "Già in Zona" */}
        {step === 2 && (
          <div className="mt-5 space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-sm text-slate-700">
                <MapPin className="w-4 h-4 text-blue-700 shrink-0" />
                <span>
                  Disponibilità per <strong>{municipality}</strong> e comuni limitrofi
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                  Già in zona
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                  Nuovo giro
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
                  Da confermare
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                  Completa
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
              {slotProposals.map((slot) => {
                const style = indicatorStyle(slot.indicator);
                const isSelected =
                  selectedSlot?.date === slot.date && selectedSlot?.timeSlot === slot.timeSlot;
                return (
                  <button
                    key={`${slot.date}-${slot.timeSlot}`}
                    type="button"
                    disabled={slot.indicator === 'rosso'}
                    onClick={() => setSelectedSlot(slot)}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${style.card} ${
                      isSelected ? 'ring-2 ring-blue-700 shadow-sm' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-sm font-bold text-slate-900">
                        {slot.dayLabel}
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-slate-700">
                        {slot.timeSlot}
                      </span>
                    </div>
                    <div className={`flex items-center gap-2 text-xs font-bold mb-1.5 ${style.badge}`}>
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${style.dot}`} />
                      <span>{slot.badgeTitle}</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed mb-2">{slot.message}</p>
                    <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200/70">
                      <span className="text-slate-600">
                        Posti residui:{' '}
                        <strong className="tabular-nums">
                          {slot.remainingSpots} su {slot.maxCapacity}
                        </strong>
                      </span>
                      {service.requiresTransport && (
                        <span className="font-semibold tabular-nums text-slate-900">
                          Logistica: {formatEuro(slot.logisticsFeeAdjusted)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Indietro
              </button>
              <button
                type="button"
                disabled={!selectedSlot}
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-700 text-white text-base font-semibold hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                Vai al Riepilogo
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Economic Summary & Payment Method */}
        {step === 3 && selectedSlot && (
          <div className="mt-5 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Transparent Economic Summary */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <h3 className="text-base font-bold text-slate-900">Riepilogo Trasparente</h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Prestazione ({service.title})</span>
                    <span className="tabular-nums font-medium">{formatEuro(livePricing.servicePrice)}</span>
                  </div>
                  {service.requiresTransport && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">
                        Trasporto / Logistica {selectedSlot.isGiaInZona ? '(Tariffa Già in Zona)' : ''}
                      </span>
                      <span className="tabular-nums font-medium">{formatEuro(livePricing.logisticsFee)}</span>
                    </div>
                  )}
                  {livePricing.supplementsTotal > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">Opzioni extra</span>
                      <span className="tabular-nums font-medium">{formatEuro(livePricing.supplementsTotal)}</span>
                    </div>
                  )}
                  {livePricing.promoDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-medium">
                      <span>Sconto promo ({appliedPromo?.code})</span>
                      <span className="tabular-nums">-{formatEuro(livePricing.promoDiscount)}</span>
                    </div>
                  )}
                  <div className="pt-2.5 border-t border-slate-300 flex justify-between text-base font-bold text-slate-900">
                    <span>Totale da pagare</span>
                    <span className="tabular-nums text-blue-700">{formatEuro(livePricing.customerTotal)}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 text-xs text-slate-600 space-y-1">
                  <p>
                    <strong>Data e Fascia:</strong> {selectedSlot.dayLabel} · {selectedSlot.timeSlot}
                  </p>
                  <p>
                    <strong>Zona e Indirizzo:</strong> {municipality} — {address}
                  </p>
                  <p>
                    <strong>Stato operatore:</strong>{' '}
                    {selectedSlot.requiresConfirmation
                      ? 'Disponibilità da confermare'
                      : selectedSlot.isGiaInZona
                        ? 'Operatore già in zona confermabile'
                        : 'Nuovo giro pianificabile'}
                  </p>
                  <p className="text-slate-500 pt-1">
                    Cancellazione gratuita fino a 24 ore prima dell’appuntamento.
                  </p>
                </div>
              </div>

              {/* Payment Options */}
              <div className="space-y-3">
                <h3 className="text-base font-bold text-slate-900">Metodo di Pagamento</h3>
                <p className="text-xs text-slate-500">
                  Modalità Demo: nessun addebito reale verrà effettuato su carte o conti.
                </p>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700">Opzione 1 — Paga Online</p>
                  {(
                    [
                      { id: 'carta_online', label: 'Carta di Credito o Debito (Stripe Ready)' },
                      { id: 'apple_google_pay', label: 'Apple Pay / Google Pay' },
                      { id: 'paypal', label: 'PayPal (Integrazione dedicata)' },
                    ] as { id: PaymentMethod; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaymentMethod(opt.id)}
                      className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left text-sm cursor-pointer ${
                        paymentMethod === opt.id
                          ? 'border-blue-700 bg-blue-50 text-blue-950 font-semibold'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <CreditCard className="w-4 h-4 text-blue-700 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>

                <div className="space-y-2 pt-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Opzione 2 — Paga Direttamente all’Operatore
                  </p>
                  {(
                    [
                      { id: 'contanti_operatore', label: 'Contanti alla consegna / intervento' },
                      { id: 'pos_operatore', label: 'POS portatile con l’operatore' },
                    ] as { id: PaymentMethod; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaymentMethod(opt.id)}
                      className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left text-sm cursor-pointer ${
                        paymentMethod === opt.id
                          ? 'border-blue-700 bg-blue-50 text-blue-950 font-semibold'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Banknote className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {errorMsg && <p className="text-sm text-red-700">{errorMsg}</p>}

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Cambia Orario
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-emerald-600 text-white text-base font-bold hover:bg-emerald-700 cursor-pointer shadow-sm"
              >
                <ShieldCheck className="w-5 h-5" />
                Conferma Prenotazione ({formatEuro(livePricing.customerTotal)})
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Confirmation Receipt */}
        {step === 4 && selectedSlot && (
          <div className="py-6 text-center space-y-4">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div>
              <p className="text-xs font-semibold text-emerald-700 mb-1">
                Prenotazione Sincronizzata su Tutti i Pannelli
              </p>
              <h3 className="text-2xl font-bold text-slate-900">
                Ordine {confirmedOrderNumber} Confermato!
              </h3>
            </div>
            <p className="text-sm text-slate-600 max-w-lg mx-auto">
              Il tuo ordine per <strong>{service.title}</strong> a <strong>{municipality}</strong> ({selectedSlot.dayLabel}, {selectedSlot.timeSlot}) è stato registrato.
              {selectedSlot.isGiaInZona &&
                ' La capacità del giro logistico "Già in Zona" è stata aggiornata in tempo reale.'}
            </p>
            <div className="max-w-md mx-auto p-4 rounded-xl bg-slate-50 border border-slate-200 text-left text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-600">Totale Cliente</span>
                <strong className="tabular-nums">{formatEuro(livePricing.customerTotal)}</strong>
              </div>
              <div className="flex justify-between text-xs text-slate-500">
                <span>Quota Partner ({100 - livePricing.commissionRate}%)</span>
                <span className="tabular-nums">{formatEuro(livePricing.providerPayout)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-500">
                <span>Ricavo Lordo Piattaforma (Comm. + Logistica)</span>
                <span className="tabular-nums">{formatEuro(livePricing.platformGrossRevenue)}</span>
              </div>
            </div>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-3 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 cursor-pointer"
              >
                Torna al Sito Clienti
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
