import React, { useState } from 'react';
import { X, CheckCircle2, Sparkles, Loader2, ShieldCheck } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { BERGAMO_MUNICIPALITIES } from '../lib/logisticsEngine';
import { PillarId } from '../types/marketplace';

interface Props {
  mode: 'customer' | 'partner' | null;
  onClose: () => void;
}

export function RegistrationModal({ mode, onClose }: Props) {
  const { registerCustomer, registerPartner, setActivePanel } = useMarketplace();

  // Customer form state
  const [cFirst, setCFirst] = useState('');
  const [cLast, setCLast] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cStreet, setCStreet] = useState('');
  const [cMunicipality, setCMunicipality] = useState('Zanica');
  const [cTaxCode, setCTaxCode] = useState('');
  const [cReferral, setCReferral] = useState('');

  // Partner form state
  const [pBiz, setPBiz] = useState('');
  const [pVat, setPVat] = useState('');
  const [pContact, setPContact] = useState('');
  const [pEmail, setPEmail] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pHq, setPHq] = useState('');
  const [pMunicipality, setPMunicipality] = useState('Bergamo');
  const [pIban, setPIban] = useState('');
  const [pServed, setPServed] = useState<string[]>(['Bergamo', 'Zanica', 'Seriate']);
  const [pCategories, setPCategories] = useState<PillarId[]>(['pet']);
  const [pDesc, setPDesc] = useState('');
  const [pHours, setPHours] = useState('Lun-Sab 08:30 - 18:30');

  // IA 1 Classification state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState<{
    detectedPillars: PillarId[];
    proposedServices: {
      title: string;
      pillar: PillarId;
      categoryLabel: string;
      suggestedPriceEuro: number;
      suggestedDurationMinutes: number;
      requiresQualification: boolean;
    }[];
    missingInfo: string[];
    adminSummary: string;
  } | null>(null);

  const [formError, setFormError] = useState('');
  const [submittedMessage, setSubmittedMessage] = useState('');

  if (!mode) return null;

  const handleAiClassify = async () => {
    setAiError('');
    if (pDesc.trim().length < 10) {
      setAiError('Descrivi brevemente i tuoi servizi (almeno 10 caratteri) prima di avviare la catalogazione IA.');
      return;
    }
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/classify-service', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: pBiz || 'Partner Bergamo',
          description: pDesc,
          municipalities: pServed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'Errore durante la classificazione IA.');
      } else {
        setAiResult(data);
        if (Array.isArray(data.detectedPillars) && data.detectedPillars.length > 0) {
          setPCategories(data.detectedPillars);
        }
      }
    } catch {
      setAiError('Impossibile contattare il server per la classificazione IA.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleCustomerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!cFirst.trim() || !cLast.trim() || !cEmail.includes('@') || cPhone.trim().length < 6 || cStreet.trim().length < 4) {
      setFormError('Compila correttamente nome, cognome, email, telefono e indirizzo.');
      return;
    }
    const created = registerCustomer({
      firstName: cFirst,
      lastName: cLast,
      email: cEmail,
      phone: cPhone,
      street: cStreet,
      municipality: cMunicipality,
      taxCode: cTaxCode,
      referralUsed: cReferral,
    });
    setActivePanel('customer');
    setSubmittedMessage(
      `Account cliente attivo per ${created.firstName} ${created.lastName}! Codice invito personale: ${created.referralCode}.`,
    );
  };

  const handlePartnerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (
      !pBiz.trim() ||
      pVat.trim().length < 11 ||
      !pContact.trim() ||
      !pEmail.includes('@') ||
      pIban.replace(/\s+/g, '').length < 15 ||
      !pDesc.trim()
    ) {
      setFormError('Verifica tutti i campi obbligatori: ragione sociale, P.IVA/CF (min 11 car.), referente, email, IBAN valido e descrizione servizi.');
      return;
    }
    const created = registerPartner({
      businessName: pBiz,
      vatOrTaxCode: pVat,
      contactName: pContact,
      email: pEmail,
      phone: pPhone,
      headquarters: pHq || `Via Principale, ${pMunicipality}`,
      municipality: pMunicipality,
      iban: pIban,
      servedMunicipalities: pServed,
      categories: pCategories,
      rawServicesDescription: pDesc,
      availabilityHours: pHours,
      proposedServices: aiResult?.proposedServices.map((s) => ({
        title: s.title,
        pillar: s.pillar,
        categoryLabel: s.categoryLabel,
        basePrice: s.suggestedPriceEuro,
        durationMinutes: s.suggestedDurationMinutes,
        requiresQualification: s.requiresQualification,
      })),
    });
    setActivePanel('partner');
    setSubmittedMessage(
      `Candidatura di "${created.businessName}" inviata gratuitamente! Stato attuale: IN VERIFICA (attende approvazione nella Regia Admin prima di ricevere ordini).`,
    );
  };

  const toggleServedTown = (town: string) => {
    setPServed((prev) => (prev.includes(town) ? prev.filter((t) => t !== town) : [...prev, town]));
  };

  const toggleCat = (cat: PillarId) => {
    setPCategories((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 md:p-8 my-8 shadow-xl">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-blue-700 mb-1">
              Iscrizione 100% Gratuita · Bergamo e Provincia
            </p>
            <h2 className="text-2xl font-bold text-slate-900">
              {mode === 'customer'
                ? 'Area Clienti — Registrati Gratis'
                : 'Diventa Partner — Registrati Gratis'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi finestra"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submittedMessage ? (
          <div className="py-8 text-center">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-4">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-semibold text-slate-900 mb-2">Registrazione Completata</h3>
            <p className="text-base text-slate-600 max-w-md mx-auto mb-6">{submittedMessage}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-3 rounded-xl bg-blue-700 text-white font-semibold hover:bg-blue-800 cursor-pointer"
            >
              Vai alla Piattaforma
            </button>
          </div>
        ) : mode === 'customer' ? (
          <form onSubmit={handleCustomerSubmit} className="mt-5 space-y-4">
            {formError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                {formError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nome *</label>
                <input
                  type="text"
                  required
                  value={cFirst}
                  onChange={(e) => setCFirst(e.target.value)}
                  placeholder="Es. Maria"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Cognome *</label>
                <input
                  type="text"
                  required
                  value={cLast}
                  onChange={(e) => setCLast(e.target.value)}
                  placeholder="Es. Rossi"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={cEmail}
                  onChange={(e) => setCEmail(e.target.value)}
                  placeholder="maria.rossi@email.it"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Telefono *</label>
                <input
                  type="tel"
                  required
                  value={cPhone}
                  onChange={(e) => setCPhone(e.target.value)}
                  placeholder="+39 333 123 4567"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Comune *</label>
                <select
                  value={cMunicipality}
                  onChange={(e) => setCMunicipality(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {BERGAMO_MUNICIPALITIES.map((m) => (
                    <option key={m.name} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Indirizzo di servizio *</label>
                <input
                  type="text"
                  required
                  value={cStreet}
                  onChange={(e) => setCStreet(e.target.value)}
                  placeholder="Via Papa Giovanni 10"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Codice Fiscale (opzionale, solo se fattura)
                </label>
                <input
                  type="text"
                  value={cTaxCode}
                  onChange={(e) => setCTaxCode(e.target.value.toUpperCase())}
                  placeholder="RSSMRA55A41A794Z"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Codice Invito / Referral (opzionale)
                </label>
                <input
                  type="text"
                  value={cReferral}
                  onChange={(e) => setCReferral(e.target.value.toUpperCase())}
                  placeholder="LUCIA-BG26"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-blue-700 text-white text-base font-semibold hover:bg-blue-800 cursor-pointer"
              >
                Registrati Gratis
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handlePartnerSubmit} className="mt-5 space-y-4">
            {formError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                {formError}
              </div>
            )}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3 text-sm text-slate-700">
              <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0" />
              <span>
                Iscrizione gratuita senza canoni fissi. Prima di ricevere incarichi, il tuo profilo passerà in stato <strong>In verifica</strong> per il controllo documentale.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Ragione Sociale / Professionista *</label>
                <input
                  type="text"
                  required
                  value={pBiz}
                  onChange={(e) => setPBiz(e.target.value)}
                  placeholder="Es. Toelettatura Orobica Srl"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Partita IVA o Codice Fiscale *</label>
                <input
                  type="text"
                  required
                  value={pVat}
                  onChange={(e) => setPVat(e.target.value.toUpperCase())}
                  placeholder="04219830162"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Referente *</label>
                <input
                  type="text"
                  required
                  value={pContact}
                  onChange={(e) => setPContact(e.target.value)}
                  placeholder="Nome e Cognome"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={pEmail}
                  onChange={(e) => setPEmail(e.target.value)}
                  placeholder="partner@azienda.it"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Telefono *</label>
                <input
                  type="tel"
                  required
                  value={pPhone}
                  onChange={(e) => setPPhone(e.target.value)}
                  placeholder="+39 035 ..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Comune Sede *</label>
                <select
                  value={pMunicipality}
                  onChange={(e) => setPMunicipality(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {BERGAMO_MUNICIPALITIES.map((m) => (
                    <option key={m.name} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">IBAN (protetto e mascherato) *</label>
                <input
                  type="text"
                  required
                  value={pIban}
                  onChange={(e) => setPIban(e.target.value)}
                  placeholder="IT60 X054 2811 1010 0000 0123 456"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Sede Operativa e Orari</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={pHq}
                  onChange={(e) => setPHq(e.target.value)}
                  placeholder="Via Roma 18, Bergamo"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <input
                  type="text"
                  value={pHours}
                  onChange={(e) => setPHours(e.target.value)}
                  placeholder="Lun-Sab 08:30 - 18:30"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Comuni serviti</label>
              <div className="flex flex-wrap gap-1.5">
                {BERGAMO_MUNICIPALITIES.map((m) => {
                  const active = pServed.includes(m.name);
                  return (
                    <button
                      key={m.name}
                      type="button"
                      onClick={() => toggleServedTown(m.name)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                        active
                          ? 'bg-blue-50 border-blue-300 text-blue-800'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Categorie di servizio</label>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'pet', label: 'Mondo Pet (20%)' },
                    { id: 'persona', label: 'Assistenza Persona (20%)' },
                    { id: 'casa', label: 'Assistenza Casa (20%)' },
                    { id: 'sanita', label: 'Cliniche & Sanità (10%)' },
                  ] as { id: PillarId; label: string }[]
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCat(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                      pCategories.includes(cat.id)
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-slate-700">
                  Descrizione libera dei servizi offerti (con prezzi e durate) *
                </label>
                <button
                  type="button"
                  onClick={handleAiClassify}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100 cursor-pointer disabled:opacity-60"
                >
                  {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Catalogazione IA
                </button>
              </div>
              <textarea
                rows={3}
                required
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
                placeholder="Es. Offro pulizia appartamenti di 3 ore a 60 euro a Seriate e Zanica, e stiratura capi a domicilio in 90 minuti a 35 euro."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              {aiError && <p className="mt-1.5 text-xs text-red-700">{aiError}</p>}
              {aiResult && (
                <div className="mt-2 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
                  <p className="text-xs font-semibold text-blue-900">
                    Proposta Catalogazione IA: {aiResult.adminSummary}
                  </p>
                  <div className="space-y-1">
                    {aiResult.proposedServices.map((s, idx) => (
                      <div key={idx} className="text-xs text-slate-700 flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-blue-100">
                        <span>
                          <strong>{s.title}</strong> ({s.categoryLabel})
                        </span>
                        <span className="tabular-nums font-semibold">
                          {s.suggestedPriceEuro} € · {s.suggestedDurationMinutes} min
                        </span>
                      </div>
                    ))}
                  </div>
                  {aiResult.missingInfo.length > 0 && (
                    <p className="text-xs text-amber-800">
                      Da integrare in verifica: {aiResult.missingInfo.join(' · ')}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 cursor-pointer"
              >
                Invia Candidatura Gratuita
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
