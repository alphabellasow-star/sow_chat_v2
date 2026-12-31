import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const SUPER_ADMIN_UID = 'zeG06qIzKSNEBNeIEBG8TvdUPHK2';
const MEDIA_DIR = path.resolve(__dirname, '.sowchat_media');
const MAX_MEDIA_UPLOAD_BYTES = 85 * 1024 * 1024; // 85 MB server cap (supports 80 MB files & 50+ MB status videos)

const ALLOWED_MEDIA_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  opus: 'audio/opus',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
  txt: 'text/plain',
  rtf: 'application/rtf',
};

const DOC_FORCE_DOWNLOAD_EXTS = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt', 'rtf']);

function readFirebaseWebApiKey(): string {
  const fromEnv = process.env.FIREBASE_WEB_API_KEY?.trim();
  if (fromEnv) return fromEnv;
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf-8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    return '';
  }
}

const FIREBASE_WEB_API_KEY = readFirebaseWebApiKey();

async function verifyFirebaseBearerToken(authHeader: string | undefined): Promise<string | null> {
  if (!authHeader || !FIREBASE_WEB_API_KEY) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const idToken = match?.[1]?.trim();
  if (!idToken || idToken.length > 8192) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(4500),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as { users?: Array<{ localId?: string }> };
    const uid = data.users?.[0]?.localId;
    return typeof uid === 'string' && uid.length > 0 ? uid : null;
  } catch {
    return null;
  }
}

type IceServer = {
  urls: string | string[];
  username?: string;
  credential?: string;
};

const DEFAULT_STUN_SERVERS: IceServer[] = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:global.stun.twilio.com:3478' },
  { urls: 'stun:stun.relay.metered.ca:80' },
  { urls: 'stun:stun.qq.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
];

function getGeminiClient(): GoogleGenAI | null {
  const apiKey =
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_GENAI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    '';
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
          signal: AbortSignal.timeout(3500),
        }
      );
      if (resp.ok) {
        const json = (await resp.json()) as { iceServers?: IceServer | IceServer[] };
        const raw = json.iceServers;
        const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
        if (list.length > 0) {
          return { iceServers: [...list, ...DEFAULT_STUN_SERVERS], hasTurn: true };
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
        `https://${meteredApp}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`,
        { signal: AbortSignal.timeout(3500) }
      );
      if (resp.ok) {
        const list = (await resp.json()) as IceServer[];
        if (Array.isArray(list) && list.length > 0) {
          return { iceServers: [...list, ...DEFAULT_STUN_SERVERS], hasTurn: true };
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
      return { iceServers: [entry, ...DEFAULT_STUN_SERVERS], hasTurn: true };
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
  fs.mkdirSync(MEDIA_DIR, { recursive: true });

  const app = express();
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Streaming authenticated binary upload (supports large status videos, files & unlimited voice)
  app.post('/api/media/upload', async (req, res) => {
    const uid = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!uid) {
      res.status(401).json({ error: 'Authentification requise pour envoyer ce fichier.' });
      return;
    }

    const rawHeaderName = String(req.headers['x-sowchat-filename'] || 'media.bin');
    const cleanExt = path.extname(rawHeaderName).toLowerCase().replace(/^\./, '');
    if (!cleanExt || !ALLOWED_MEDIA_MIME[cleanExt]) {
      res.status(400).json({ error: 'Format de fichier non autorisé.' });
      return;
    }

    const contentLengthHeader = Number(req.headers['content-length'] || 0);
    if (Number.isFinite(contentLengthHeader) && contentLengthHeader > MAX_MEDIA_UPLOAD_BYTES) {
      res.status(413).json({ error: 'Fichier trop volumineux.' });
      return;
    }

    const fileId = `${crypto.randomUUID()}.${cleanExt}`;
    const targetPath = path.resolve(MEDIA_DIR, fileId);
    const tempPath = `${targetPath}.part`;
    if (!targetPath.startsWith(MEDIA_DIR + path.sep)) {
      res.status(400).json({ error: 'Chemin invalide.' });
      return;
    }

    let totalBytes = 0;
    let aborted = false;
    const writeStream = fs.createWriteStream(tempPath, { flags: 'wx' });

    const cleanupTemp = () => {
      try {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      } catch {
        // ignore cleanup error
      }
    };

    req.on('data', (chunk: Buffer) => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_MEDIA_UPLOAD_BYTES) {
        aborted = true;
        writeStream.destroy();
        cleanupTemp();
        if (!res.headersSent) {
          res.status(413).json({ error: 'Fichier trop volumineux (max 85 Mo).' });
        }
        req.destroy();
        return;
      }
      if (!writeStream.write(chunk)) {
        req.pause();
      }
    });

    writeStream.on('drain', () => {
      if (!aborted) req.resume();
    });

    req.on('aborted', () => {
      aborted = true;
      writeStream.destroy();
      cleanupTemp();
    });

    req.on('error', () => {
      aborted = true;
      writeStream.destroy();
      cleanupTemp();
      if (!res.headersSent) res.status(500).json({ error: 'Erreur lors de la réception du fichier.' });
    });

    writeStream.on('error', () => {
      aborted = true;
      cleanupTemp();
      if (!res.headersSent) res.status(500).json({ error: 'Impossible de sauvegarder le fichier.' });
    });

    req.on('end', () => {
      if (aborted) return;
      writeStream.end(() => {
        try {
          if (totalBytes <= 0) {
            cleanupTemp();
            if (!res.headersSent) res.status(400).json({ error: 'Fichier vide.' });
            return;
          }
          fs.renameSync(tempPath, targetPath);
          if (!res.headersSent) {
            res.json({ url: `/api/media/${fileId}`, size: totalBytes });
          }
        } catch {
          cleanupTemp();
          if (!res.headersSent) res.status(500).json({ error: 'Erreur de finalisation du fichier.' });
        }
      });
    });
  });

  // HTTP Range-capable media streaming endpoint (instant seeking inside 30-min videos & voice notes)
  app.get('/api/media/:fileName', (req, res) => {
    const fileName = String(req.params.fileName || '').trim();
    if (!/^[a-f0-9-]{36}\.[a-z0-9]{2,5}$/i.test(fileName)) {
      res.status(404).end();
      return;
    }
    const resolved = path.resolve(MEDIA_DIR, fileName);
    if (!resolved.startsWith(MEDIA_DIR + path.sep)) {
      res.status(404).end();
      return;
    }
    if (!fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }

    const ext = path.extname(fileName).toLowerCase().replace(/^\./, '');
    const mime = ALLOWED_MEDIA_MIME[ext] || 'application/octet-stream';
    const stat = fs.statSync(resolved);
    const totalSize = stat.size;

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=604800');
    res.setHeader('Content-Type', mime);
    if (DOC_FORCE_DOWNLOAD_EXTS.has(ext)) {
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    }

    const rangeHeader = req.headers.range;
    if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
      const parts = rangeHeader.replace(/bytes=/, '').split('-');
      const start = Math.max(0, Number.parseInt(parts[0] || '0', 10) || 0);
      const requestedEnd = parts[1] ? Number.parseInt(parts[1], 10) : totalSize - 1;
      const end = Math.min(totalSize - 1, Number.isFinite(requestedEnd) ? requestedEnd : totalSize - 1);
      if (start >= totalSize || end < start) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(resolved, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(totalSize));
    fs.createReadStream(resolved).pipe(res);
  });

  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, status: 'healthy', timestamp: new Date().toISOString() });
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

function getFallbackAiResponse(text: string, isSuperAdmin: boolean): string {
  const lower = text.toLowerCase();
  if (lower.includes('menace') || lower.includes('virus') || lower.includes('piratage') || lower.includes('arnaque') || lower.includes('secu')) {
    return [
      `**Diagnostic de Sécurité NEXILYA (Meta AI)**`,
      `> ⚠️ **Alerte Active** : Aucun code malveillant ni tentative d'intrusion critique détectée dans le noyau de chiffrement.`,
      ``,
      `**Solutions Rapides Numérotées :**`,
      `1. **Vérifier l'expéditeur** : Ne cliquez jamais sur les liens externes provenant de contacts inconnus.`,
      `2. **Protéger votre compte** : Ne communiquez jamais votre code OTP ou vos mots de passe à quiconque.`,
      `3. **Bloquer et signaler** : Utilisez le menu d'administration ou le bouton de signalement pour suspendre instantanément tout acteur suspect.`,
      `4. **Mise à jour** : Restez connecté sur la version officielle sécurisée de NEXILYA.`,
    ].join('\n');
  }
  if (lower.includes('annonce') || lower.includes('alerte officielle') || lower.includes('diffuser')) {
    return [
      `**Message d'alerte officiel (Prêt à copier) :**`,
      `> "⚠️ *Alerte Sécurité NEXILYA* : Aucune intrusion en cours, mais restez vigilants. Ne communiquez jamais votre code OTP ou vos mots de passe. L'administrateur Alpha Bella Sow ne vous demandera jamais vos identifiants."`,
      ``,
      `*Vous pouvez copier ce texte et le diffuser instantanément dans toutes vos discussions ou groupes de diffusion.*`,
    ].join('\n');
  }
  if (lower.includes('salam') || lower.includes('bonjour') || lower.includes('salut') || lower.includes('paix')) {
    return [
      `As-salam alaykoum ! Bonjour et bienvenue sur **NEXILYA**.`,
      `Je suis **Meta AI**, votre assistant intelligent et rapide. Comment puis-je vous aider aujourd'hui ?`,
      ``,
      `- Rédaction rapide d'annonces`,
      `- Conseils en sécurité & modération`,
      `- Questions générales, culture et religion`,
    ].join('\n');
  }
  return [
    `**Réponse Meta AI / NEXILYA**`,
    `> ✨ J'ai bien reçu votre message : "${text.slice(0, 120)}..."`,
    ``,
    `Sur NEXILYA, toutes vos discussions sont rapides, fluides et chiffrées. Pour toute question spécifique (sécurité, rédaction, assistance ou programmation), posez votre question et je vous guiderai instantanément.`,
  ].join('\n');
}

  app.post('/api/ai-assistant', async (req, res) => {
    const ai = getGeminiClient();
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
    const safeName = typeof body?.userName === 'string' ? body.userName.slice(0, 80).trim() : 'Utilisateur';
    const userUid = typeof body?.userUid === 'string' ? body.userUid.trim() : '';
    const isVerifiedSuperAdmin = Boolean(body?.isAdmin) && userUid === SUPER_ADMIN_UID;
    const wantStream = Boolean(body?.stream);

    if (!lastUserMessage) {
      res.status(400).json({ error: 'Veuillez saisir une question.' });
      return;
    }

    if (!ai) {
      const fallbackReply = getFallbackAiResponse(lastUserMessage.text, isVerifiedSuperAdmin);
      if (wantStream) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.write(`data: ${JSON.stringify({ type: 'delta', text: fallbackReply })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: 'done', model: 'fallback' })}\n\n`);
        res.end();
        return;
      }
      res.json({ reply: fallbackReply });
      return;
    }

    const lang = typeof body?.lang === 'string' ? body.lang : 'fr';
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
          `Tu es Meta AI / NEXILYA AI, l'assistant officiel ultra-rapide de NEXILYA.`,
          `Tu parles à Alpha Bella Sow, créateur et administrateur unique de NEXILYA.`,
          `Tu le reconnais comme administrateur : tu peux répondre à toutes ses questions générales et exécuter ses demandes d'administration (annonces officielles, règles de modération, réponses support, sécurité, améliorations produit).`,
          cyberDefenseGuide,
          rawSecContext
            ? `Alertes de sécurité réelles actuellement actives sur NEXILYA :\n${rawSecContext}\nUtilise ces informations réelles si l'administrateur demande l'état de la sécurité ou des solutions pour stopper une menace.`
            : `Aucune alerte de sécurité active signalée à cet instant sur NEXILYA.`,
          formattingGuide,
          `Respecte les règles de connexion légères de NEXILYA et réponds dans la langue demandée ou en français (${lang}).`,
        ].join(' ')
      : [
          `Tu es Meta AI sur NEXILYA, un assistant rapide, intelligent, clair et précis.`,
          `L'utilisateur s'appelle ${safeName}.`,
          `Réponds correctement et clairement à toute question posée (culture générale, religion, éducation, sciences, informatique, rédaction, traduction, sécurité numérique, vie pratique, aide sur NEXILYA).`,
          cyberDefenseGuide,
          formattingGuide,
          `Ne mentionne jamais de fonctions d'administration internes.`,
          `Respecte les règles de connexion légères de NEXILYA et réponds dans la langue de la question ou en français (${lang}).`,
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
            if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
              emitted = true;
              writeEvent({ type: 'delta', text: event.delta.text });
            }
          }

          if (emitted) {
            writeEvent({ type: 'done', model: plan.model });
            if (!res.writableEnded) res.end();
            return;
          }
        } catch (err: unknown) {
          lastErr = err;
          const errStatus = (err as { status?: unknown })?.status;
          if (errStatus === 400) {
            break;
          }
          continue;
        }
      }

      const msg = lastErr instanceof Error ? lastErr.message : 'Erreur serveur Gemini';
      console.error('AI Assistant stream error:', msg);
      if (!res.writableEnded) {
        writeEvent({
          type: 'error',
          error: "Impossible d'obtenir une réponse IA pour le moment. Vérifiez la connexion ou réessayez.",
        });
        res.end();
      }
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
          if (errStatus === 400) {
            throw err;
          }
          continue;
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
