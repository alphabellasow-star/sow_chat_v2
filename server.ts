import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const SUPER_ADMIN_UID = 'zeG06qIzKSNEBNeIEBG8TvdUPHK2';

type IceServer = {
  urls: string | string[];
  username?: string;
  credential?: string;
};

const DEFAULT_STUN_SERVERS: IceServer[] = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:global.stun.twilio.com:3478' },
  { urls: 'stun:stun.qq.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function resolveTurnIceServers(): Promise<{ iceServers: IceServer[]; hasTurn: boolean }> {
  // 1. Cloudflare Calls TURN (short-lived dynamic credentials)
  const cfKeyId = process.env.CLOUDFLARE_TURN_KEY_ID?.trim();
  const cfToken = process.env.CLOUDFLARE_TURN_API_TOKEN?.trim();
  if (cfKeyId && cfToken) {
    try {
      const resp = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfKeyId)}/credentials/generate-ice-servers`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ttl: 43200 }),
        }
      );
      if (resp.ok) {
        const json = (await resp.json()) as { iceServers?: IceServer | IceServer[] };
        const raw = json.iceServers;
        const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
        if (list.length > 0) {
          return { iceServers: [...DEFAULT_STUN_SERVERS, ...list], hasTurn: true };
        }
      }
    } catch {
      // Fall through to next provider / STUN fallback
    }
  }

  // 2. Metered.ca TURN (dynamic credentials)
  const meteredApp = process.env.METERED_APP_NAME?.trim();
  const meteredKey = process.env.METERED_API_KEY?.trim();
  if (meteredApp && meteredKey && /^[a-zA-Z0-9-]+$/.test(meteredApp)) {
    try {
      const resp = await fetch(
        `https://${meteredApp}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`
      );
      if (resp.ok) {
        const list = (await resp.json()) as IceServer[];
        if (Array.isArray(list) && list.length > 0) {
          return { iceServers: [...DEFAULT_STUN_SERVERS, ...list], hasTurn: true };
        }
      }
    } catch {
      // Fall through to next provider / STUN fallback
    }
  }

  // 3. Static / self-hosted Coturn server
  const turnUrls = process.env.TURN_URLS?.trim();
  const turnUser = process.env.TURN_USERNAME?.trim();
  const turnCred = process.env.TURN_CREDENTIAL?.trim();
  if (turnUrls) {
    const urls = turnUrls
      .split(',')
      .map((u) => u.trim())
      .filter((u) => u.startsWith('turn:') || u.startsWith('turns:') || u.startsWith('stun:'));
    if (urls.length > 0) {
      const entry: IceServer = { urls };
      if (turnUser) entry.username = turnUser;
      if (turnCred) entry.credential = turnCred;
      return { iceServers: [...DEFAULT_STUN_SERVERS, entry], hasTurn: true };
    }
  }

  // Default fallback: Google STUN servers (works directly over Wi-Fi / non-symmetric NAT)
  return { iceServers: DEFAULT_STUN_SERVERS, hasTurn: false };
}

interface ClientChatMessage {
  sender: 'user' | 'ai';
  text: string;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/turn-credentials', async (_req, res) => {
    try {
      const result = await resolveTurnIceServers();
      res.setHeader('Cache-Control', 'no-store');
      res.json(result);
    } catch {
      res.json({ iceServers: DEFAULT_STUN_SERVERS, hasTurn: false });
    }
  });

  app.post('/api/ai-assistant', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: "Le service d'assistance IA n'est pas encore configuré (clé GEMINI_API_KEY manquante).",
      });
      return;
    }

    const body = req.body as {
      messages?: ClientChatMessage[];
      userName?: string;
      userUid?: string;
      isAdmin?: boolean;
      lang?: string;
      stream?: boolean;
      mode?: 'fast' | 'deep';
      securityContext?: string;
    };

    const messages = Array.isArray(body?.messages) ? body.messages : [];
    const lastUserMessage = [...messages].reverse().find((m) => m.sender === 'user' && m.text?.trim());
    if (!lastUserMessage) {
      res.status(400).json({ error: 'Veuillez saisir une question.' });
      return;
    }

    const safeName = typeof body?.userName === 'string' ? body.userName.slice(0, 80).trim() : 'Utilisateur';
    const userUid = typeof body?.userUid === 'string' ? body.userUid.trim() : '';
    const isVerifiedSuperAdmin = Boolean(body?.isAdmin) && userUid === SUPER_ADMIN_UID;
    const lang = typeof body?.lang === 'string' ? body.lang : 'fr';
    const wantStream = Boolean(body?.stream);
    const wantDeep = body?.mode === 'deep';
    const rawSecContext = typeof body?.securityContext === 'string' ? body.securityContext.trim().slice(0, 2000) : '';

    const formattingGuide = [
      `Structure toujours tes réponses clairement pour lecture rapide sur téléphone :`,
      `utilise des titres courts en gras (**Titre**), des listes à puces concises, et des citations (> ...) pour les formules, exemples, prières, scripts ou messages prêts à copier.`,
      `Sois rapide, direct, exact et complet sans remplissage inutile.`,
    ].join(' ');

    const cyberDefenseGuide = [
      `Tu es également expert en cybersécurité (détection de virus/malwares, piratage/hameçonnage, vol de codes OTP et arnaques financières).`,
      `Quand on te soumet un message, un fichier ou un lien suspect : 1) identifie clairement le type de menace (Virus, Piratage/Hameçonnage, Arnaque ou Sûr), 2) explique les indices précis, et 3) donne immédiatement des étapes numérotées ultra-rapides pour bloquer et stopper la menace.`,
    ].join(' ');

    const systemInstruction = isVerifiedSuperAdmin
      ? [
          `Tu es Meta AI / SowChat AI, l'assistant officiel ultra-rapide de SowChat.`,
          `Tu parles à Alpha Bella Sow, créateur et administrateur unique de SowChat.`,
          `Tu le reconnais comme administrateur : tu peux répondre à toutes ses questions générales et exécuter ses demandes d'administration (annonces officielles, règles de modération, réponses support, sécurité, améliorations produit).`,
          cyberDefenseGuide,
          rawSecContext
            ? `Alertes de sécurité réelles actuellement actives sur SowChat :\n${rawSecContext}\nUtilise ces informations réelles si l'administrateur demande l'état de la sécurité ou des solutions pour stopper une menace.`
            : `Aucune alerte de sécurité active signalée à cet instant sur SowChat.`,
          formattingGuide,
          `Respecte les règles de connexion légères de SowChat et réponds dans la langue demandée ou en français (${lang}).`,
        ].join(' ')
      : [
          `Tu es Meta AI sur SowChat, un assistant rapide, intelligent, clair et précis.`,
          `L'utilisateur s'appelle ${safeName}.`,
          `Réponds correctement et clairement à toute question posée (culture générale, religion, éducation, sciences, informatique, rédaction, traduction, sécurité numérique, vie pratique, aide sur SowChat).`,
          cyberDefenseGuide,
          formattingGuide,
          `Ne mentionne jamais de fonctions d'administration internes.`,
          `Respecte les règles de connexion légères de SowChat et réponds dans la langue de la question ou en français (${lang}).`,
        ].join(' ');

    const recentHistory = messages
      .slice(-12)
      .filter((m) => typeof m.text === 'string' && m.text.trim())
      .map((m) => `${m.sender === 'user' ? safeName : 'Meta AI'}: ${m.text.trim().slice(0, 1800)}`)
      .join('\n\n');

    const promptInput =
      messages.length > 1
        ? `Historique récent :\n${recentHistory}\n\nRéponds directement à la dernière demande de ${safeName}.`
        : lastUserMessage.text.trim().slice(0, 3000);

    // Fast-first model order: gemini-3.5-flash-lite is instant; gemini-helium handles deep or fallback
    const modelPlans: Array<{ model: string; thinking_level?: 'minimal' | 'low' }> = wantDeep
      ? [
          { model: 'gemini-helium', thinking_level: 'low' },
          { model: 'gemini-3.5-flash-lite' },
        ]
      : [
          { model: 'gemini-3.5-flash-lite' },
          { model: 'gemini-helium', thinking_level: 'minimal' },
        ];

    if (wantStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const writeEvent = (payload: Record<string, unknown>) => {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      let lastErr: unknown = null;
      for (const plan of modelPlans) {
        try {
          const stream = await ai.interactions.create({
            model: plan.model,
            input: promptInput,
            system_instruction: systemInstruction,
            ...(plan.thinking_level ? { generation_config: { thinking_level: plan.thinking_level } } : {}),
            stream: true,
            store: false,
          });

          let emitted = false;
          for await (const event of stream) {
            if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
              emitted = true;
              writeEvent({ type: 'delta', text: event.delta.text });
            }
          }

          if (emitted) {
            writeEvent({ type: 'done', model: plan.model });
            res.end();
            return;
          }
        } catch (err: unknown) {
          lastErr = err;
          const errStatus = (err as { status?: unknown })?.status;
          if (errStatus === 503 || errStatus === 429) {
            continue;
          }
          break;
        }
      }

      const msg = lastErr instanceof Error ? lastErr.message : 'Erreur serveur Gemini';
      console.error('AI Assistant stream error:', msg);
      writeEvent({
        type: 'error',
        error: "Impossible d'obtenir une réponse IA pour le moment. Vérifiez la connexion ou réessayez.",
      });
      res.end();
      return;
    }

    try {
      let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;
      let lastErr: unknown = null;

      for (const plan of modelPlans) {
        try {
          interaction = await ai.interactions.create({
            model: plan.model,
            input: promptInput,
            system_instruction: systemInstruction,
            ...(plan.thinking_level ? { generation_config: { thinking_level: plan.thinking_level } } : {}),
            store: false,
          });
          if (interaction.output_text?.trim()) break;
        } catch (err: unknown) {
          lastErr = err;
          const errStatus = (err as { status?: unknown })?.status;
          if (errStatus === 503 || errStatus === 429) {
            continue;
          }
          throw err;
        }
      }

      const reply = interaction?.output_text?.trim();
      if (!reply) {
        if (lastErr) throw lastErr;
        res.status(502).json({
          error: "L'assistant n'a pas renvoyé de texte exploitable. Réessayez avec une formulation plus précise.",
        });
        return;
      }

      res.json({ reply });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erreur serveur Gemini';
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? ((err as { status: number }).status >= 400 ? (err as { status: number }).status : 502)
          : 502;
      console.error('AI Assistant error:', message);
      res.status(status).json({
        error: "Impossible d'obtenir une réponse IA pour le moment. Vérifiez la connexion ou réessayez.",
        detail: message,
      });
    }
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.get('*', async (req, res, next) => {
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SowChat server listening on http://localhost:${PORT}`);
  });
}

void startServer();
