import React, { useMemo, useState } from 'react';
import {
  MapPin,
  Clock,
  Check,
  Search,
  PawPrint,
  HeartHandshake,
  Home,
  Stethoscope,
  Star,
  Repeat,
  Download,
  XCircle,
  Plus,
  Copy,
  User,
  Sparkles,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useMarketplace } from '../context/MarketplaceContext';
import { PillarId, ServiceItem } from '../types/marketplace';
import { BERGAMO_MUNICIPALITIES, findSmartSlotProposals } from '../lib/logisticsEngine';
import { UPCOMING_DEMO_DATES } from '../data/demoData';
import { formatEuro } from '../lib/pricingEngine';
import { BookingWizardModal } from './BookingWizardModal';
import { SupportBarAndAssistant } from './SupportBarAndAssistant';

interface Props {
  onOpenRegister: (mode: 'customer' | 'partner') => void;
}

export function CustomerStorefront({ onOpenRegister }: Props) {
  const {
    services,
    routes,
    bookings,
    settings,
    activeCustomer,
    customers,
    setActiveCustomerId,
    cancelBooking,
    updateCustomerProfile,
    addCustomerAddress,
    submitReview,
    reviews,
  } = useMarketplace();

  const [selectedMunicipality, setSelectedMunicipality] = useState('Zanica');
  const [selectedPillar, setSelectedPillar] = useState<'all' | PillarId>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [bookingService, setBookingService] = useState<ServiceItem | null>(null);
  const [subView, setSubView] = useState<'catalogo' | 'account'>('catalogo');

  // Account editing & review states
  const [newAddrLabel, setNewAddrLabel] = useState('');
  const [newAddrStreet, setNewAddrStreet] = useState('');
  const [newAddrTown, setNewAddrTown] = useState('Zanica');
  const [copiedReferral, setCopiedReferral] = useState(false);
  const [reviewBookingId, setReviewBookingId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [editPhone, setEditPhone] = useState(activeCustomer.phone);
  const [profileSaved, setProfileSaved] = useState(false);

  const activeServices = useMemo(() => services.filter((s) => s.active), [services]);

  const filteredServices = useMemo(() => {
    return activeServices.filter((s) => {
      if (selectedPillar !== 'all' && s.pillar !== selectedPillar) return false;
      if (
        searchTerm.trim() &&
        !`${s.title} ${s.description} ${s.categoryLabel}`
          .toLowerCase()
          .includes(searchTerm.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [activeServices, selectedPillar, searchTerm]);

  // Check if selected municipality has any active "Già in Zona" route right now
  const townGiaInZonaInfo = useMemo(() => {
    const sampleService = activeServices[0];
    if (!sampleService) return null;
    const proposals = findSmartSlotProposals({
      municipality: selectedMunicipality,
      service: sampleService,
      routes,
      bookings,
      settings,
      upcomingDates: UPCOMING_DEMO_DATES,
    });
    return proposals.find((p) => p.isGiaInZona && p.remainingSpots > 0) || null;
  }, [activeServices, selectedMunicipality, routes, bookings, settings]);

  // Only current customer's orders (privacy & isolation rule!)
  const myBookings = useMemo(
    () => bookings.filter((b) => b.customerId === activeCustomer.id),
    [bookings, activeCustomer.id],
  );

  const handleDownloadReceipt = (orderNumber: string, textSummary: string) => {
    const blob = new Blob([textSummary], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Ricevuta-${orderNumber}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getServiceImageFallback = (pillar: PillarId) => {
    switch (pillar) {
      case 'pet':
        return '/src/assets/images/pillar_pet_care_1797493908227.jpg';
      case 'persona':
      case 'sanita':
        return '/src/assets/images/pillar_person_care_1797493909247.jpg';
      case 'casa':
        return '/src/assets/images/pillar_home_care_1797493910095.jpg';
    }
  };

  const pillarCards = [
    {
      id: 'pet' as PillarId,
      title: 'Pilastro 1 · Mondo Pet',
      subtitle: 'Toelettatura, ritiro e riconsegna, dog sitting e clinica veterinaria',
      example: 'Pacchetto Pet Completo con ritiro sotto casa',
      image: '/src/assets/images/pillar_pet_care_1797493908227.jpg',
      icon: PawPrint,
    },
    {
      id: 'persona' as PillarId,
      title: 'Pilastro 2 · Assistenza alla Persona',
      subtitle: 'Accompagnamento visite mediche, ospedali, attesa e rientro sicuro',
      example: 'Personale qualificato e tariffe chiare',
      image: '/src/assets/images/pillar_person_care_1797493909247.jpg',
      icon: HeartHandshake,
    },
    {
      id: 'casa' as PillarId,
      title: 'Pilastro 3 · Assistenza alla Casa',
      subtitle: 'Pulizie ordinarie, post-trasloco, piccoli lavori e tuttofare',
      example: 'Pacchetto Pulizia 3 Ore a prezzo fisso',
      image: '/src/assets/images/pillar_home_care_1797493910095.jpg',
      icon: Home,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Sub-navigation between Storefront and Personal Customer Area */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSubView('catalogo')}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                subView === 'catalogo'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Scopri Servizi
            </button>
            <button
              type="button"
              onClick={() => {
                setEditPhone(activeCustomer.phone);
                setSubView('account');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                subView === 'account'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <User className="w-4 h-4" />
              I Miei Ordini ({myBookings.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
            <span className="text-slate-500">Cliente attivo:</span>
            <select
              value={activeCustomer.id}
              onChange={(e) => setActiveCustomerId(e.target.value)}
              aria-label="Seleziona cliente dimostrativo"
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-medium text-slate-800"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.firstName} {c.lastName} ({c.addresses[0]?.municipality || 'Bergamo'})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {subView === 'catalogo' ? (
        <>
          {/* HERO SECTION */}
          <section className="bg-white border-b border-slate-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                <p className="text-sm font-medium text-blue-700">
                  Bergamo e tutta la Provincia · Iscrizione Gratuita
                </p>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12]">
                  Servizi affidabili per Pet, Persona e Casa, con passaggio intelligente.
                </h1>
                <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                  Prenota in pochi clic professionisti verificati di Bergamo. Con il nostro sistema{' '}
                  <strong className="text-slate-900">Già in Zona</strong> condividi il giro dell’operatore nel tuo Comune a condizioni vantaggiose.
                </p>

                {/* Quick Town Selector + Live Già in Zona Banner */}
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-5">
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Il tuo Comune
                      </label>
                      <select
                        value={selectedMunicipality}
                        onChange={(e) => setSelectedMunicipality(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-base font-semibold text-slate-900"
                      >
                        {BERGAMO_MUNICIPALITIES.map((m) => (
                          <option key={m.name} value={m.name}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-7">
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Cerca servizio
                      </label>
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                        <input
                          type="text"
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          placeholder="Es. Toelettatura, Visita medica, Pulizia..."
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-base"
                        />
                      </div>
                    </div>
                  </div>

                  {townGiaInZonaInfo ? (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="text-sm text-emerald-950">
                        <span className="font-bold">{townGiaInZonaInfo.badgeTitle}</span>
                        <span className="block text-xs text-emerald-800">
                          {townGiaInZonaInfo.dayLabel} ({townGiaInZonaInfo.timeSlot}) · {townGiaInZonaInfo.message}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBookingService(activeServices[0])}
                        className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Prenota ora a {selectedMunicipality}
                      </button>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
                      Nuovo giro pianificabile a <strong>{selectedMunicipality}</strong>: scegli un servizio qui sotto per aprire la prima fascia nella tua zona.
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenRegister('customer')}
                    className="px-5 py-3 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 transition-colors cursor-pointer"
                  >
                    Area Clienti – Registrati Gratis
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenRegister('partner')}
                    className="px-5 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Diventa Partner – Registrati Gratis
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-72 sm:h-96 lg:h-full min-h-[360px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                  <img
                    src="/src/assets/images/hero_bergamo_services_1797493911067.jpg"
                    alt="Operatore BergamoVicina con furgone elettrico a Bergamo"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/75 via-slate-900/20 to-transparent flex items-end p-6">
                    <div className="text-white">
                      <p className="text-xs font-medium text-emerald-300 mb-1">
                        Logistica Condivisa · Bergamo, Zanica, Seriate, Dalmine, Treviglio
                      </p>
                      <p className="text-lg font-semibold">
                        Un unico referente per servizio e trasporto a domicilio.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* THREE PILLARS */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
                  Tre grandi aree pensate per la tua tranquillità
                </h2>
                <p className="text-base text-slate-600 mt-1">
                  Seleziona un pilastro per esplorare i pacchetti con prezzo chiaro e ritiro a domicilio.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {pillarCards.map((card) => {
                const Icon = card.icon;
                const active = selectedPillar === card.id;
                return (
                  <motion.button
                    key={card.id}
                    type="button"
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.16 }}
                    onClick={() => setSelectedPillar(active ? 'all' : card.id)}
                    className={`text-left rounded-2xl overflow-hidden border transition-colors bg-white cursor-pointer flex flex-col ${
                      active ? 'border-blue-700 ring-2 ring-blue-700/20' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                      <img
                        src={card.image}
                        alt={card.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <div className="flex items-center gap-2 text-blue-700 text-xs font-semibold mb-1">
                          <Icon className="w-4 h-4" />
                          <span>{card.example}</span>
                        </div>
                        <h3 className="text-lg font-bold text-slate-900">{card.title}</h3>
                        <p className="text-sm text-slate-600 mt-1 leading-relaxed">{card.subtitle}</p>
                      </div>
                      <span className="text-sm font-semibold text-blue-700">
                        {active ? 'Mostrando questa categoria (clicca per tutte)' : 'Filtra servizi →'}
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </section>

          {/* SERVICES CATALOG */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">
                  Catalogo Servizi per {selectedMunicipality}
                </h2>
                <p className="text-sm text-slate-600">
                  Prezzi chiari: prestazione partner + tariffa logistica separata.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl">
                {(
                  [
                    { id: 'all', label: 'Tutti' },
                    { id: 'pet', label: 'Mondo Pet' },
                    { id: 'persona', label: 'Persona' },
                    { id: 'casa', label: 'Casa' },
                    { id: 'sanita', label: 'Cliniche' },
                  ] as { id: 'all' | PillarId; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedPillar(tab.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedPillar === tab.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredServices.length === 0 ? (
              <div className="p-10 rounded-2xl bg-white border border-slate-200 text-center">
                <p className="text-base font-medium text-slate-700 mb-3">
                  Nessun servizio corrisponde alla ricerca attuale.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPillar('all');
                    setSearchTerm('');
                  }}
                  className="px-4 py-2 rounded-xl bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Mostra tutti i servizi
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredServices.map((srv) => {
                  const proposals = findSmartSlotProposals({
                    municipality: selectedMunicipality,
                    service: srv,
                    routes,
                    bookings,
                    settings,
                    upcomingDates: UPCOMING_DEMO_DATES,
                  });
                  const giaInZonaMatch = proposals.find((p) => p.isGiaInZona && p.remainingSpots > 0);
                  const transportFee = srv.requiresTransport
                    ? srv.logisticsFeeOverride ?? settings.categories[srv.pillar].defaultLogisticsFee
                    : 0;
                  const coveredTown = srv.coveredMunicipalities.includes(selectedMunicipality);

                  return (
                    <article
                      key={srv.id}
                      className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between hover:border-slate-300 transition-colors"
                    >
                      <div>
                        <div className="aspect-[16/9] bg-slate-100 overflow-hidden relative">
                          <img
                            src={srv.imageUrl || getServiceImageFallback(srv.pillar)}
                            alt={srv.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          {giaInZonaMatch && (
                            <div className="absolute bottom-3 left-3 right-3 px-3 py-1.5 rounded-lg bg-emerald-700/95 text-white text-xs font-semibold flex items-center justify-between">
                              <span>OPERATORE GIÀ IN ZONA</span>
                              <span className="tabular-nums">{giaInZonaMatch.remainingSpots} posti</span>
                            </div>
                          )}
                        </div>

                        <div className="p-5 space-y-3">
                          <div className="text-xs text-slate-500 flex items-center gap-1.5">
                            <span>{srv.categoryLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              {srv.durationMinutes} min
                            </span>
                            {srv.requiresQualifiedProvider && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-blue-700 font-medium inline-flex items-center gap-1">
                                  <Stethoscope className="w-3.5 h-3.5" />
                                  Qualificato
                                </span>
                              </>
                            )}
                          </div>

                          <h3 className="text-lg font-bold text-slate-900 leading-snug">
                            {srv.title}
                          </h3>
                          <p className="text-sm text-slate-600 leading-relaxed">{srv.description}</p>

                          <ul className="space-y-1.5 pt-1">
                            {srv.whatsIncluded.map((inc, idx) => (
                              <li key={idx} className="text-xs text-slate-700 flex items-start gap-2">
                                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                <span>{inc}</span>
                              </li>
                            ))}
                          </ul>

                          <div className="pt-2 text-xs text-slate-500">
                            Partner: <strong className="text-slate-700">{srv.providerName}</strong>
                            {!coveredTown && (
                              <span className="block text-amber-700 mt-0.5">
                                Nota: su {selectedMunicipality} disponibile su conferma logistica.
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="p-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3 bg-slate-50/50">
                        <div>
                          <div className="text-lg font-bold tabular-nums text-slate-900">
                            {formatEuro(srv.basePrice + transportFee)}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            {formatEuro(srv.basePrice)} servizio
                            {srv.requiresTransport ? ` + ${formatEuro(transportFee)} trasp.` : ' (no trasp.)'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setBookingService(srv)}
                          className="px-4 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Prenota ora
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : (
        /* CUSTOMER PERSONAL AREA */
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
                Ciao {activeCustomer.firstName}, ecco la tua Area Clienti
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Visualizzi esclusivamente i tuoi ordini, i tuoi indirizzi e i tuoi documenti personali.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-white border border-slate-200 flex items-center gap-4">
              <div>
                <p className="text-xs text-slate-500">Codice Invito Amici</p>
                <p className="text-base font-bold font-mono text-blue-700">
                  {activeCustomer.referralCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(activeCustomer.referralCode);
                  setCopiedReferral(true);
                  setTimeout(() => setCopiedReferral(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedReferral ? 'Copiato!' : 'Copia'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Orders List */}
            <div className="lg:col-span-2 space-y-4">
              <h2 className="text-xl font-bold text-slate-900">Le Tue Prenotazioni</h2>
              {myBookings.length === 0 ? (
                <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center space-y-3">
                  <p className="text-slate-600">Non hai ancora effettuato prenotazioni con questo profilo.</p>
                  <button
                    type="button"
                    onClick={() => setSubView('catalogo')}
                    className="px-5 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    Prenota il primo servizio
                  </button>
                </div>
              ) : (
                myBookings.map((bk) => {
                  const alreadyReviewed = reviews.some((r) => r.bookingId === bk.id);
                  const srv = services.find((s) => s.id === bk.serviceId);
                  return (
                    <div
                      key={bk.id}
                      className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                            <span className="font-mono font-semibold text-slate-700">{bk.orderNumber}</span>
                            <span>·</span>
                            <span>{bk.dayLabel} ({bk.timeSlot})</span>
                            <span>·</span>
                            <span>{bk.municipality}</span>
                            {bk.usedGiaInZona && (
                              <>
                                <span>·</span>
                                <span className="text-emerald-700 font-semibold">Già in Zona</span>
                              </>
                            )}
                          </div>
                          <h3 className="text-lg font-bold text-slate-900 mt-1">{bk.serviceTitle}</h3>
                          <p className="text-xs text-slate-600">
                            Partner: {bk.providerName} · Indirizzo: {bk.address}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="text-lg font-bold tabular-nums text-slate-900 block">
                            {formatEuro(bk.financialSnapshot.customerTotal)}
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              bk.status === 'cancellato'
                                ? 'text-red-700'
                                : bk.status === 'completato'
                                  ? 'text-emerald-700'
                                  : 'text-blue-700'
                            }`}
                          >
                            Stato: {bk.status.replace('_', ' ')}
                          </span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                        {srv && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMunicipality(bk.municipality);
                              setBookingService(srv);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 cursor-pointer"
                          >
                            <Repeat className="w-3.5 h-3.5" />
                            Ripeti prenotazione
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handleDownloadReceipt(
                              bk.orderNumber,
                              `RICEVUTA BERGAMOVICINA\nOrdine: ${bk.orderNumber}\nServizio: ${bk.serviceTitle}\nData: ${bk.dayLabel} ${bk.timeSlot}\nComune: ${bk.municipality} - ${bk.address}\nPrestazione: ${formatEuro(bk.financialSnapshot.servicePrice)}\nLogistica: ${formatEuro(bk.financialSnapshot.logisticsFee)}\nTotale pagato: ${formatEuro(bk.financialSnapshot.customerTotal)}\nMetodo: ${bk.paymentMethod}\n`,
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Scarica documento
                        </button>
                        {bk.status !== 'cancellato' && bk.status !== 'completato' && (
                          <button
                            type="button"
                            onClick={() => cancelBooking(bk.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Annulla prenotazione
                          </button>
                        )}
                        {bk.status === 'completato' && !alreadyReviewed && (
                          <button
                            type="button"
                            onClick={() => setReviewBookingId(bk.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5" />
                            Valuta Partner
                          </button>
                        )}
                      </div>

                      {reviewBookingId === bk.id && (
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                            <span>Voto (1–5):</span>
                            {[1, 2, 3, 4, 5].map((n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() => setReviewRating(n)}
                                className={`px-2 py-1 rounded ${
                                  reviewRating >= n ? 'bg-amber-500 text-white' : 'bg-white border border-slate-300'
                                } cursor-pointer`}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                          <input
                            type="text"
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                            placeholder="Racconta come ti sei trovato con puntualità e qualità..."
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setReviewBookingId(null)}
                              className="px-3 py-1.5 text-xs text-slate-600 cursor-pointer"
                            >
                              Chiudi
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                submitReview({
                                  bookingId: bk.id,
                                  providerId: bk.providerId,
                                  customerName: bk.customerName,
                                  rating: reviewRating,
                                  punctuality: reviewRating,
                                  comment: reviewComment || 'Ottimo servizio!',
                                });
                                setReviewBookingId(null);
                                setReviewComment('');
                              }}
                              className="px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              Invia Recensione
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Profile & Saved Addresses */}
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3">
                <h3 className="text-base font-bold text-slate-900">I Tuoi Dati</h3>
                <div className="text-sm text-slate-700 space-y-1">
                  <p>
                    <strong>{activeCustomer.firstName} {activeCustomer.lastName}</strong>
                  </p>
                  <p className="text-slate-600">{activeCustomer.email}</p>
                  <p className="text-xs text-emerald-700 font-semibold pt-1">
                    <Sparkles className="w-3.5 h-3.5 inline mr-1" />
                    Punti fedeltà: {activeCustomer.loyaltyPoints} pt
                  </p>
                </div>
                <div className="pt-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Telefono</label>
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        updateCustomerProfile(activeCustomer.id, { phone: editPhone });
                        setProfileSaved(true);
                        setTimeout(() => setProfileSaved(false), 2000);
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      Salva
                    </button>
                  </div>
                  {profileSaved && <p className="text-xs text-emerald-700 mt-1">Dati aggiornati.</p>}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3">
                <h3 className="text-base font-bold text-slate-900">Indirizzi Salvati</h3>
                <div className="space-y-2">
                  {activeCustomer.addresses.map((addr) => (
                    <div key={addr.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                      <p className="font-bold text-slate-800">
                        {addr.label} · {addr.municipality}
                      </p>
                      <p className="text-slate-600">{addr.street}</p>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">Aggiungi nuovo indirizzo</p>
                  <input
                    type="text"
                    value={newAddrLabel}
                    onChange={(e) => setNewAddrLabel(e.target.value)}
                    placeholder="Etichetta (es. Casa Nonna)"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newAddrTown}
                      onChange={(e) => setNewAddrTown(e.target.value)}
                      className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      {BERGAMO_MUNICIPALITIES.map((m) => (
                        <option key={m.name} value={m.name}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newAddrStreet}
                      onChange={(e) => setNewAddrStreet(e.target.value)}
                      placeholder="Via e civico"
                      className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newAddrLabel.trim() || !newAddrStreet.trim()) return;
                      addCustomerAddress(activeCustomer.id, {
                        label: newAddrLabel.trim(),
                        municipality: newAddrTown,
                        street: newAddrStreet.trim(),
                      });
                      setNewAddrLabel('');
                      setNewAddrStreet('');
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Salva Indirizzo
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      <SupportBarAndAssistant />

      <BookingWizardModal
        service={bookingService}
        initialMunicipality={selectedMunicipality}
        onClose={() => setBookingService(null)}
      />
    </div>
  );
}
