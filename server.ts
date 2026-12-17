import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getSafeErrorMessage(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message: 'Chiave API Gemini non valida o mancante in Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'Quota API Gemini temporaneamente esaurita. Riprova tra poco.',
    };
  }
  return { status: 500, message: `Errore servizio IA: ${msg}` };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Integration readiness endpoint (transparently reports active vs pending credentials)
  app.get('/api/integrations/status', (_req: Request, res: Response) => {
    const geminiConfigured = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
    );
    res.json({
      geminiAI: { configured: geminiConfigured, label: 'Gemini 4 Interactions API' },
      firebase: { configured: true, label: 'Firebase Auth & Cloud Firestore' },
      paymentsOnline: {
        configured: Boolean(process.env.STRIPE_SECRET_KEY),
        label: 'Stripe / Apple Pay / Google Pay / PayPal',
        mode: process.env.STRIPE_SECRET_KEY ? 'live' : 'demo_ready',
      },
      whatsappBusiness: {
        configured: Boolean(process.env.WHATSAPP_CLOUD_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
        label: 'WhatsApp Business Cloud API',
        mode: process.env.WHATSAPP_CLOUD_API_TOKEN ? 'live' : 'api_ready_pending_webhook',
      },
      mapsRouting: {
        configured: Boolean(process.env.GOOGLE_MAPS_SERVER_KEY),
        label: 'Google Maps Distance Matrix',
        mode: process.env.GOOGLE_MAPS_SERVER_KEY ? 'live' : 'bergamo_haversine_engine',
      },
    });
  });

  // IA 1: Partner Service Catalog Classification
  app.post('/api/ai/classify-service', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY non configurata sul server. Configurala in Settings > Secrets.',
      });
      return;
    }

    const { businessName, description, municipalities } = req.body as {
      businessName?: string;
      description?: string;
      municipalities?: string[];
    };

    if (!description || typeof description !== 'string' || description.trim().length < 8) {
      res.status(400).json({ error: 'Inserisci una descrizione dei servizi di almeno 8 caratteri.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          'Sei il classificatore commerciale del marketplace B2C2B BergamoVicina (Bergamo e provincia). Analizzi le descrizioni dei partner e proponi una classificazione accurata, senza inventare autorizzazioni sanitarie se non dichiarate.',
        input: `Partner: ${String(businessName || 'Nuovo Partner').slice(0, 120)}
Comuni indicati: ${Array.isArray(municipalities) ? municipalities.join(', ') : 'Non specificati'}
Descrizione servizi: ${description.slice(0, 1500)}

Classifica nelle categorie ufficiali ("pet", "persona", "casa", "sanita"), individua i servizi catalogo corrispondenti, suggerisci prezzo base indicativo in euro e durata in minuti, ed elenca eventuali informazioni o documenti mancanti da richiedere prima dell'approvazione.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              detectedPillars: {
                type: 'array',
                items: { type: 'string', enum: ['pet', 'persona', 'casa', 'sanita'] },
              },
              proposedServices: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    pillar: { type: 'string', enum: ['pet', 'persona', 'casa', 'sanita'] },
                    categoryLabel: { type: 'string' },
                    suggestedPriceEuro: { type: 'number' },
                    suggestedDurationMinutes: { type: 'integer' },
                    requiresQualification: { type: 'boolean' },
                  },
                  required: [
                    'title',
                    'pillar',
                    'categoryLabel',
                    'suggestedPriceEuro',
                    'suggestedDurationMinutes',
                    'requiresQualification',
                  ],
                },
              },
              missingInfo: {
                type: 'array',
                items: { type: 'string' },
              },
              adminSummary: { type: 'string' },
            },
            required: ['detectedPillars', 'proposedServices', 'missingInfo', 'adminSummary'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (err) {
      const safe = getSafeErrorMessage(err);
      res.status(safe.status).json({ error: safe.message });
    }
  });

  // IA 4: Customer & WhatsApp-Ready Assistant
  app.post('/api/ai/assistant', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Assistente IA non disponibile: GEMINI_API_KEY non configurata.',
      });
      return;
    }

    const { message, history, context } = req.body as {
      message?: string;
      history?: { role: 'user' | 'assistant'; text: string }[];
      context?: {
        servicesSummary: string;
        activeRoutesSummary: string;
        supportPhone: string;
      };
    };

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      res.status(400).json({ error: 'Messaggio vuoto.' });
      return;
    }

    const conversationText = (history || [])
      .slice(-6)
      .map((h) => `${h.role === 'user' ? 'Cliente' : 'Assistente'}: ${h.text.slice(0, 500)}`)
      .join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction: `Sei l'assistente clienti ufficiale di BergamoVicina (stile WhatsApp chiaro, rassicurante, adatto anche a persone anziane).
Regole vincolanti:
1. Rispondi sempre in italiano chiaro, semplice e cortese.
2. Usa SOLO i prezzi, servizi e disponibilità "Già in Zona" reali presenti nel contesto fornito. Non inventare mai orari o prezzi.
3. NON confermare mai una prenotazione o un pagamento a parole: spiega sempre che per confermare occorre completare il modulo di prenotazione sul sito oppure parlare con un operatore al numero verde ${context?.supportPhone || '800 945 210'}.
4. Se il cliente indica un Comune della provincia di Bergamo (es. Zanica, Seriate, Dalmine, Bergamo), verifica se esiste un giro "Già in Zona" compatibile nel contesto e suggeriscilo.`,
        input: `Servizi disponibili:\n${context?.servicesSummary || ''}\n\nGiri logistici attivi (Già in Zona):\n${context?.activeRoutesSummary || ''}\n\nStorico recente:\n${conversationText}\n\nNuova domanda del cliente: ${message.slice(0, 800)}`,
      });

      res.json({
        reply: interaction.output_text || 'Mi dispiace, non sono riuscito a elaborare la risposta. Puoi contattare il nostro numero verde.',
      });
    } catch (err) {
      const safe = getSafeErrorMessage(err);
      res.status(safe.status).json({ error: safe.message });
    }
  });

  // IA 3: Logistics Route Stop Optimizer Analysis
  app.post('/api/ai/optimize-route', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY non configurata.',
      });
      return;
    }

    const { routeCode, primaryMunicipality, stops } = req.body as {
      routeCode?: string;
      primaryMunicipality?: string;
      stops?: { orderNumber: string; municipality: string; stopType: string; sequenceOrder: number }[];
    };

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          'Sei il coordinatore logistico AI di BergamoVicina. Analizzi l’ordine delle fermate ottimizzato nella provincia di Bergamo e dai consigli operativi brevi e concreti per l’autista.',
        input: `Giro ${routeCode || ''} (zona principale ${primaryMunicipality || 'Bergamo'}).
Fermate nell'ordine calcolato:
${JSON.stringify(stops || [], null, 2)}

Fornisci in italiano un breve parere operativo (max 3 frasi) su scorrevolezza percorso, tempi di attesa e suggerimento di raggruppamento con comuni limitrofi.`,
      });

      res.json({
        advice: interaction.output_text || 'Sequenza fermate verificata e ottimizzata per il territorio di Bergamo.',
      });
    } catch (err) {
      const safe = getSafeErrorMessage(err);
      res.status(safe.status).json({ error: safe.message });
    }
  });

  // IA 5: Admin Commercial & Operational Insights
  app.post('/api/ai/admin-insights', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY non configurata.',
      });
      return;
    }

    const { metricsSnapshot } = req.body as { metricsSnapshot?: unknown };

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          'Sei l’analista strategico della direzione di BergamoVicina. Analizzi i dati reali di ordini, margini, comuni e giri logistici per proporre azioni concrete al proprietario.',
        input: `Dati operativi reali della piattaforma:\n${JSON.stringify(metricsSnapshot || {}, null, 2)}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: { type: 'string' },
              topOpportunity: { type: 'string' },
              logisticsEfficiencyNote: { type: 'string' },
              recommendedActions: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['headline', 'topOpportunity', 'logisticsEfficiencyNote', 'recommendedActions'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (err) {
      const safe = getSafeErrorMessage(err);
      res.status(safe.status).json({ error: safe.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BergamoVicina server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
