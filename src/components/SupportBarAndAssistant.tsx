import React, { useState } from 'react';
import { Phone, MessageCircle, Mail, X, Send, Loader2, UserCheck, AlertCircle } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';

export function SupportBarAndAssistant() {
  const { settings, services, routes, submitComplaint, activeCustomer, bookings } = useMarketplace();
  const [drawerOpen, setDrawerOpen] = useState<'phone' | 'whatsapp' | 'email' | null>(null);

  // WhatsApp AI chat state
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; text: string }[]>([
    {
      role: 'assistant',
      text: `Ciao! Sono l'assistente virtuale di ${settings.platformName}. Posso spiegarti i prezzi di Toelettatura Pet, Assistenza Anziani e Pulizie Casa, oppure verificare se c'è già un operatore nel tuo Comune (es. Zanica, Bergamo, Seriate). Come posso aiutarti?`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  // Email / Callback form state
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [emailSent, setEmailSent] = useState(false);

  const sendAssistantMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;

    const nextHistory = [...messages, { role: 'user' as const, text: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setAiError('');
    setLoading(true);

    const servicesSummary = services
      .filter((s) => s.active)
      .map(
        (s) =>
          `- ${s.title} (${s.pillar}): servizio ${s.basePrice}€, trasporto ${s.requiresTransport ? (s.logisticsFeeOverride ?? settings.categories[s.pillar].defaultLogisticsFee) + '€' : '0€'}, comuni: ${s.coveredMunicipalities.join(', ')}`,
      )
      .join('\n');

    const activeRoutesSummary = routes
      .filter((r) => r.status !== 'completato')
      .map(
        (r) =>
          `- Giro ${r.code} (${r.dayLabel}, ${r.timeSlot}): zona ${r.primaryMunicipality} (copre anche ${r.coveredMunicipalities.join(', ')}), posti residui ${Math.max(0, r.maxCapacity - r.bookedCount)}/${r.maxCapacity}`,
      )
      .join('\n');

    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory,
          context: {
            servicesSummary,
            activeRoutesSummary,
            supportPhone: settings.supportPhone,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'Errore nella risposta dell’assistente.');
      } else {
        setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
      }
    } catch {
      setAiError('Connessione al server non riuscita.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendEmailSupport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailSubject.trim() || !emailBody.trim()) return;
    const latestBooking = bookings.find((b) => b.customerId === activeCustomer.id);
    submitComplaint({
      bookingId: latestBooking?.id || 'generale',
      orderNumber: latestBooking?.orderNumber || 'RICHIESTA-INFO',
      customerName: `${activeCustomer.firstName} ${activeCustomer.lastName}`,
      subject: emailSubject.trim(),
      description: emailBody.trim(),
    });
    setEmailSent(true);
    setEmailSubject('');
    setEmailBody('');
  };

  return (
    <>
      {/* Clean inline-bottom accessible contact strip */}
      <section className="bg-slate-900 text-white py-6 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-white">
              Hai bisogno di aiuto per prenotare? Parla con noi
            </h3>
            <p className="text-sm text-slate-300">
              Assistenza dedicata anche per persone anziane e familiari su tutta Bergamo e provincia.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen('phone')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 text-sm font-semibold hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Phone className="w-4 h-4 text-blue-700" />
              Numero Verde {settings.supportPhone}
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen('whatsapp')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              WhatsApp con Assistente IA
            </button>
            <button
              type="button"
              onClick={() => {
                setEmailSent(false);
                setDrawerOpen('email');
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-600 text-white text-sm font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Mail className="w-4 h-4" />
              Email Assistenza
            </button>
          </div>
        </div>
      </section>

      {/* Modals / Drawers */}
      {drawerOpen === 'phone' && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">Assistenza Telefonica Diretta</h3>
              <button
                type="button"
                onClick={() => setDrawerOpen(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600 mb-4">
              I nostri operatori di Bergamo rispondono dal lunedì al sabato (08:00–19:00) per guidarti passo passo nella prenotazione.
            </p>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center mb-4">
              <p className="text-xs text-slate-500 mb-1">Numero Verde Gratuito</p>
              <a
                href={`tel:${settings.supportPhone.replace(/\s+/g, '')}`}
                className="text-2xl font-bold tabular-nums text-blue-700 hover:underline"
              >
                {settings.supportPhone}
              </a>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen('whatsapp')}
              className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
            >
              Oppure chiedi subito all’Assistente IA
            </button>
          </div>
        </div>
      )}

      {drawerOpen === 'whatsapp' && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-end sm:p-6">
          <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md h-[82vh] sm:h-[600px] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-emerald-700 text-white flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-base">Assistente IA BergamoVicina</h3>
                <p className="text-xs text-emerald-100">
                  Canale predisposto per WhatsApp Business API ({settings.supportWhatsapp})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(null)}
                className="p-1.5 rounded-lg hover:bg-emerald-800 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2">
              <span>L’IA verifica i giri reali ma non conferma pagamenti senza il modulo d’ordine.</span>
              <button
                type="button"
                onClick={() => setDrawerOpen('phone')}
                className="inline-flex items-center gap-1 font-semibold text-amber-950 underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                Operatore
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                      m.role === 'user'
                        ? 'bg-blue-700 text-white'
                        : 'bg-white border border-slate-200 text-slate-800'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="flex items-center gap-2 text-xs text-slate-500 px-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifica disponibilità reali in corso...
                </div>
              )}
              {aiError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{aiError}</span>
                </div>
              )}
            </div>

            <form onSubmit={sendAssistantMessage} className="p-3 border-t border-slate-200 bg-white flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Es. C'è un giro a Zanica martedì?"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="p-2.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                aria-label="Invia messaggio"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {drawerOpen === 'email' && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">Scrivici via Email</h3>
              <button
                type="button"
                onClick={() => setDrawerOpen(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Recapito diretto: <strong>{settings.supportEmail}</strong>
            </p>
            {emailSent ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
                Richiesta registrata nella coda assistenza della piattaforma! Ti risponderemo al più presto.
              </div>
            ) : (
              <form onSubmit={handleSendEmailSupport} className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Oggetto</label>
                  <input
                    type="text"
                    required
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    placeholder="Informazioni servizio o supporto ordine"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Messaggio</label>
                  <textarea
                    rows={3}
                    required
                    value={emailBody}
                    onChange={(e) => setEmailBody(e.target.value)}
                    placeholder="Scrivi qui la tua richiesta..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 cursor-pointer"
                >
                  Invia Richiesta
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
