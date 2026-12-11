import 'dotenv/config';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import crypto from 'crypto';
import express, { Request, Response } from 'express';
import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

interface ZipArchiveStream {
  on(event: 'error', listener: (err: Error) => void): this;
  pipe(dest: NodeJS.WritableStream): NodeJS.WritableStream;
  file(source: string, data: { name: string }): this;
  finalize(): Promise<void>;
}

interface ArchiverModuleShape {
  ZipArchive?: new (options?: { zlib?: { level?: number } }) => ZipArchiveStream;
  default?: unknown;
  create?: (format: 'zip', options?: { zlib?: { level?: number } }) => ZipArchiveStream;
}

const require = createRequire(import.meta.url);
const archiverMod = require('archiver') as
  | ArchiverModuleShape
  | ((format: 'zip', options?: { zlib?: { level?: number } }) => ZipArchiveStream);

function createZipArchive(options?: { zlib?: { level?: number } }): ZipArchiveStream {
  if (typeof archiverMod === 'function') {
    return archiverMod('zip', options);
  }
  if (typeof archiverMod.ZipArchive === 'function') {
    return new archiverMod.ZipArchive(options);
  }
  if (typeof archiverMod.create === 'function') {
    return archiverMod.create('zip', options);
  }
  if (typeof archiverMod.default === 'function') {
    return (
      archiverMod.default as (
        format: 'zip',
        opts?: { zlib?: { level?: number } },
      ) => ZipArchiveStream
    )('zip', options);
  }
  throw new Error('ZIP archive engine unavailable.');
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PAYSTACK_API_BASE = 'https://api.paystack.co';
const ADMIN_EMAIL = 'kusimaxwell419@gmail.com';

const GHANA_FALLBACK_BANKS = [
  { name: 'MTN Mobile Money', code: 'MTN', type: 'mobile_money' },
  { name: 'Telecel Cash (Vodafone)', code: 'VOD', type: 'mobile_money' },
  { name: 'AirtelTigo Money', code: 'ATL', type: 'mobile_money' },
  { name: 'GCB Bank', code: 'GH040100', type: 'ghipss' },
  { name: 'Ecobank Ghana', code: 'GH130100', type: 'ghipss' },
  { name: 'Fidelity Bank Ghana', code: 'GH240100', type: 'ghipss' },
  { name: 'Stanbic Bank Ghana', code: 'GH190100', type: 'ghipss' },
  { name: 'Absa Bank Ghana', code: 'GH030100', type: 'ghipss' },
  { name: 'CalBank', code: 'GH140100', type: 'ghipss' },
  { name: 'Zenith Bank Ghana', code: 'GH120100', type: 'ghipss' },
  { name: 'GTBank Ghana', code: 'GH230100', type: 'ghipss' },
  { name: 'Access Bank Ghana', code: 'GH280100', type: 'ghipss' },
];

function getFirebaseApiKey(): string | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return typeof parsed.apiKey === 'string' && parsed.apiKey.length > 0
      ? parsed.apiKey
      : null;
  } catch {
    return null;
  }
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  phoneNumber: string;
  emailVerified: boolean;
}

async function verifyFirebaseBearerToken(
  req: Request,
): Promise<VerifiedFirebaseUser | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;

  const apiKey = getFirebaseApiKey();
  if (!apiKey) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        phoneNumber?: string;
        emailVerified?: boolean;
      }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) return null;
    const email = typeof user.email === 'string' ? user.email : '';
    const phoneNumber = typeof user.phoneNumber === 'string' ? user.phoneNumber : '';
    const emailVerified = Boolean(user.emailVerified);
    if (!emailVerified && !phoneNumber) return null;
    return {
      uid: user.localId,
      email,
      phoneNumber,
      emailVerified,
    };
  } catch {
    return null;
  }
}

const ALLOWED_KYC_ID_TYPES = new Set([
  'Ghana Card (NIA)',
  "Voter's ID",
  "Driver's License",
  'Passport',
]);

function maskIdNumber(raw: string): string {
  const cleaned = raw.replace(/\s+/g, '').replace(/[^A-Za-z0-9-]/g, '').toUpperCase();
  if (cleaned.length < 5) return 'ID-****-VERIFIED';
  const prefix = cleaned.slice(0, Math.min(4, cleaned.length - 2));
  const suffix = cleaned.slice(-2);
  return `${prefix}*****${suffix}`.slice(0, 32);
}

function cleanEnvValue(raw: string | undefined): string {
  const trimmed = raw?.trim() ?? '';
  // Strip accidental surrounding quotes pasted into Secrets UI
  return trimmed.replace(/^["'](.*)["']$/, '$1').trim();
}

function getPaystackSecretKey(): string | null {
  const key = cleanEnvValue(process.env.PAYSTACK_SECRET_KEY);
  if (!key || key.startsWith('pk_')) return null;
  if (!/^sk_(test|live)_[a-zA-Z0-9]+$/.test(key) && key.length < 16) return null;
  return key;
}

function getPaystackKeyIssue(): 'public_key_used' | 'invalid_format' | null {
  const raw = cleanEnvValue(process.env.PAYSTACK_SECRET_KEY);
  if (!raw) return null;
  if (raw.startsWith('pk_')) return 'public_key_used';
  if (!/^sk_(test|live)_[a-zA-Z0-9]+$/.test(raw)) return 'invalid_format';
  return null;
}

function getPaystackMode(): 'live' | 'test' | 'unconfigured' {
  const key = getPaystackSecretKey();
  if (!key) return 'unconfigured';
  return key.startsWith('sk_live_') ? 'live' : 'test';
}

function resolvePublicBaseUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && /^https?:\/\/[^/\s]+/i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto =
    typeof forwardedProto === 'string' && /^https?$/i.test(forwardedProto.split(',')[0].trim())
      ? forwardedProto.split(',')[0].trim().toLowerCase()
      : req.protocol || 'https';
  const rawHost = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  const host = String(Array.isArray(rawHost) ? rawHost[0] : rawHost)
    .split(',')[0]
    .trim()
    .replace(/[^a-zA-Z0-9.:-]/g, '');
  return `${proto}://${host}`;
}

const SITEMAP_CATEGORIES = [
  'Ladies',
  'Pomade & Beauty',
  'Men',
  'Classic Men',
  'Kids & Boys',
  'Sneakers',
  'Clothes',
  'Wigs',
  'Accessories',
  'Phones',
  'Electronics',
  'Foodstuff',
  'Daily Use',
];

let cachedGeminiClient: GoogleGenAI | null = null;
let cachedGeminiKey = '';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = cleanEnvValue(process.env.GEMINI_API_KEY);
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!cachedGeminiClient || cachedGeminiKey !== apiKey) {
    cachedGeminiKey = apiKey;
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedGeminiClient;
}

const ALLOWED_IMAGE_HOSTS = new Set([
  'firebasestorage.googleapis.com',
  'storage.googleapis.com',
]);

async function resolveImageToInlinePart(
  src: string,
): Promise<{ inlineData: { mimeType: string; data: string } } | null> {
  const trimmed = src.trim();
  if (!trimmed || trimmed.length > 1_200_000) return null;

  // 1. Base64 data URL (from optimized client upload)
  const dataMatch = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
    trimmed,
  );
  if (dataMatch) {
    const rawMime = dataMatch[1].toLowerCase();
    const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    return { inlineData: { mimeType, data: dataMatch[2] } };
  }

  // 2. Local studio preset image under /src/assets/images/
  if (trimmed.startsWith('/src/assets/images/')) {
    const fileName = path.basename(trimmed);
    if (!/^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(fileName)) return null;
    const candidates = [
      path.resolve(__dirname, 'src', 'assets', 'images', fileName),
      path.resolve(__dirname, 'dist', 'src', 'assets', 'images', fileName),
    ];
    const allowedRoots = [
      path.resolve(__dirname, 'src', 'assets', 'images') + path.sep,
      path.resolve(__dirname, 'dist', 'src', 'assets', 'images') + path.sep,
    ];
    for (let i = 0; i < candidates.length; i++) {
      const fullPath = candidates[i];
      if (!fullPath.startsWith(allowedRoots[i])) continue;
      if (fs.existsSync(fullPath)) {
        const buf = fs.readFileSync(fullPath);
        if (buf.byteLength > 4 * 1024 * 1024) return null;
        const ext = path.extname(fileName).toLowerCase();
        const mimeType =
          ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
        return { inlineData: { mimeType, data: buf.toString('base64') } };
      }
    }
    return null;
  }

  // 3. Allowlisted Firebase Storage HTTPS image URL
  if (trimmed.startsWith('https://')) {
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return null;
    }
    if (parsed.protocol !== 'https:' || !ALLOWED_IMAGE_HOSTS.has(parsed.hostname)) {
      return null;
    }
    const resp = await fetch(parsed.toString());
    if (!resp.ok) return null;
    const contentType = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(contentType)) {
      return null;
    }
    const arr = await resp.arrayBuffer();
    if (arr.byteLength === 0 || arr.byteLength > 4 * 1024 * 1024) return null;
    return {
      inlineData: {
        mimeType: contentType === 'image/jpg' ? 'image/jpeg' : contentType,
        data: Buffer.from(arr).toString('base64'),
      },
    };
  }

  return null;
}

async function startServer() {
  const app = express();

  // Route with larger JSON body cap for base64 product image analysis (must precede global 64kb cap)
  app.post(
    '/api/admin/describe-product',
    express.json({ limit: '4mb' }),
    async (req: Request, res: Response) => {
      const user = await verifyFirebaseBearerToken(req);
      if (!user || !user.emailVerified) {
        res.status(401).json({
          error: 'Please sign in with your verified admin account to auto-generate descriptions.',
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const body = req.body as {
        images?: unknown;
        name?: unknown;
        category?: unknown;
      };
      const rawImages = Array.isArray(body.images)
        ? body.images.filter((s): s is string => typeof s === 'string').slice(0, 3)
        : [];
      if (rawImages.length === 0) {
        res.status(400).json({ error: 'Add at least one product photo first.' });
        return;
      }

      const imageParts: Array<{ inlineData: { mimeType: string; data: string } }> = [];
      for (const src of rawImages) {
        try {
          const part = await resolveImageToInlinePart(src);
          if (part) imageParts.push(part);
        } catch {
          // Skip unreadable image and continue with remaining ones
        }
      }

      if (imageParts.length === 0) {
        res.status(400).json({
          error:
            'Could not read the selected photo(s). Please upload a photo from your device or pick a studio photo.',
        });
        return;
      }

      const hintName =
        typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
      const hintCategory =
        typeof body.category === 'string' && SITEMAP_CATEGORIES.includes(body.category)
          ? body.category
          : '';

      const promptText = [
        'Inspect the product photo(s) carefully and write honest, clear, appealing e-commerce copy for an online shop in Ghana (ShopNexa GH / Nex’sshop).',
        hintName ? `Product name provided by seller: "${hintName}".` : '',
        hintCategory ? `Category selected: "${hintCategory}".` : '',
        'Return JSON with:',
        '- shortSpec: ONE crisp quality & key-feature line using " · " separators (35 to 110 characters, max 140), focusing on visible material/build quality, finish, and best trait. No prices or emojis.',
        '- description: 2 to 3 natural, trustworthy sentences describing what is shown, its build/material quality, comfort or performance, and everyday use (120 to 420 characters, max 600). Do not invent brand names, specs, or warranty claims not visible in the image.',
        '- highlights: Array of 3 short bullet points (each 25 to 90 characters) highlighting visible quality details.',
        '- suggestedName: Short clean product title (3 to 6 words, max 65 characters) based on the photo.',
      ]
        .filter(Boolean)
        .join('\n');

      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [...imageParts, { text: promptText }],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                shortSpec: {
                  type: Type.STRING,
                  description:
                    'One concise 1-line quality and key-feature summary separated by middots.',
                },
                description: {
                  type: Type.STRING,
                  description:
                    'Clear 2-3 sentence e-commerce product description based on visible quality and details.',
                },
                highlights: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Three short bullet highlights describing product quality.',
                },
                suggestedName: {
                  type: Type.STRING,
                  description: 'Concise 3-6 word product title matching the image.',
                },
              },
              required: ['shortSpec', 'description', 'highlights', 'suggestedName'],
            },
          },
        });

        const rawJson = (response.text ?? '').trim();
        if (!rawJson) {
          res.status(502).json({ error: 'No description returned for this photo. Try again.' });
          return;
        }

        const parsed = JSON.parse(rawJson) as {
          shortSpec?: unknown;
          description?: unknown;
          highlights?: unknown;
          suggestedName?: unknown;
        };

        const shortSpec =
          typeof parsed.shortSpec === 'string'
            ? parsed.shortSpec.replace(/\s+/g, ' ').trim().slice(0, 160)
            : '';
        const description =
          typeof parsed.description === 'string'
            ? parsed.description.replace(/\s+/g, ' ').trim().slice(0, 2000)
            : '';
        const highlights = Array.isArray(parsed.highlights)
          ? parsed.highlights
              .filter((h): h is string => typeof h === 'string')
              .map((h) => h.replace(/\s+/g, ' ').trim().slice(0, 200))
              .filter(Boolean)
              .slice(0, 5)
          : [];
        const suggestedName =
          typeof parsed.suggestedName === 'string'
            ? parsed.suggestedName.replace(/\s+/g, ' ').trim().slice(0, 120)
            : '';

        if (!shortSpec || !description) {
          res.status(502).json({
            error: 'Could not extract quality details from this image. Try a clearer photo.',
          });
          return;
        }

        res.json({ shortSpec, description, highlights, suggestedName });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        if (/API_KEY_INVALID|PERMISSION_DENIED|403/i.test(message)) {
          res.status(403).json({
            error:
              'Gemini API key was rejected. Please check GEMINI_API_KEY in Settings > Secrets.',
          });
          return;
        }
        if (/RESOURCE_EXHAUSTED|429/i.test(message)) {
          res.status(429).json({
            error:
              'Too many requests right now. Wait a moment and try again, or upgrade your API key in Settings > Secrets.',
          });
          return;
        }
        res.status(502).json({
          error: 'Could not analyze the product image right now. Please try again.',
        });
      }
    },
  );

  // Pay Small Small KYC: National ID card + Live Face Recognition verification (server-side Gemini Vision)
  app.post(
    '/api/kyc/verify-id-face',
    express.json({ limit: '5mb' }),
    async (req: Request, res: Response) => {
      const user = await verifyFirebaseBearerToken(req);
      if (!user) {
        res.status(401).json({
          error:
            'Please sign in with your verified Google/Email or mobile account before verifying your National ID.',
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Face & ID verification requires GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const body = req.body as {
        idImage?: unknown;
        selfieImage?: unknown;
        idType?: unknown;
        expectedName?: unknown;
      };

      if (typeof body.idImage !== 'string' || typeof body.selfieImage !== 'string') {
        res.status(400).json({
          error: 'Both a National ID card photo and a live selfie photo are required.',
        });
        return;
      }

      const idTypeInput =
        typeof body.idType === 'string' && ALLOWED_KYC_ID_TYPES.has(body.idType)
          ? body.idType
          : 'Ghana Card (NIA)';
      const expectedName =
        typeof body.expectedName === 'string'
          ? body.expectedName.trim().slice(0, 100)
          : '';

      const idPart = await resolveImageToInlinePart(body.idImage).catch(() => null);
      const selfiePart = await resolveImageToInlinePart(body.selfieImage).catch(() => null);

      if (!idPart || !idPart.inlineData.data || !body.idImage.startsWith('data:image/')) {
        res.status(400).json({
          error: 'Could not read your National ID card photo. Please capture or upload a clear JPEG/PNG image.',
        });
        return;
      }
      if (!selfiePart || !selfiePart.inlineData.data || !body.selfieImage.startsWith('data:image/')) {
        res.status(400).json({
          error: 'Could not read your selfie photo. Please capture a clear front-facing photo.',
        });
        return;
      }

      const promptText = [
        'You are an identity verification specialist reviewing a Pay Small Small (buy-now-pay-later installment) application in Ghana.',
        `The customer selected ID type: "${idTypeInput}".`,
        expectedName ? `Customer entered full name: "${expectedName}".` : '',
        'Image 1 is submitted as their official National ID card (such as a Ghana Card NIA, Voter ID, Driver License, or Passport).',
        'Image 2 is submitted as their live camera face recognition selfie.',
        'Evaluate carefully and honestly:',
        '1. Confirm Image 1 is a genuine physical government-issued ID card (not a blank photo, scenery, or unrelated object) with a visible portrait face.',
        '2. Read the full name printed on the ID card and the ID/document number (if partially/clearly legible).',
        '3. Confirm Image 2 shows one clear, unobstructed, live human face looking at the camera (not a blurry silhouette or a photo of another phone/laptop screen).',
        '4. Compare the facial features (eyes, nose, jawline, eyebrows, face structure) between Image 1 portrait and Image 2 selfie, ignoring natural differences like lighting, hairstyle, or mild aging.',
        'Return accurate structured JSON. Set faceMatches=true and matchConfidence >= 70 ONLY if both show the same real person clearly.',
      ]
        .filter(Boolean)
        .join('\n');

      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [idPart, selfiePart, { text: promptText }],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                isIdCard: {
                  type: Type.BOOLEAN,
                  description: 'True if Image 1 is a legitimate official government ID card or passport.',
                },
                idTypeDetected: {
                  type: Type.STRING,
                  description: 'Detected ID document type (e.g. Ghana Card (NIA), Voter\'s ID, Driver\'s License, Passport, or Unknown).',
                },
                fullNameOnId: {
                  type: Type.STRING,
                  description: 'Full name printed on the ID card, or empty string if unreadable.',
                },
                idNumberRaw: {
                  type: Type.STRING,
                  description: 'Document/ID number printed on the card (will be masked server-side), or empty string if unreadable.',
                },
                idPortraitVisible: {
                  type: Type.BOOLEAN,
                  description: 'True if a clear face portrait is visible on the ID card.',
                },
                isClearSelfie: {
                  type: Type.BOOLEAN,
                  description: 'True if Image 2 is a clear, front-facing human face selfie.',
                },
                appearsLivePerson: {
                  type: Type.BOOLEAN,
                  description: 'True if Image 2 looks like a real live person rather than a photo of a screen/printout.',
                },
                faceMatches: {
                  type: Type.BOOLEAN,
                  description: 'True if the face in Image 2 matches the portrait on Image 1.',
                },
                matchConfidence: {
                  type: Type.INTEGER,
                  description: 'Face similarity confidence score from 0 to 100.',
                },
                reason: {
                  type: Type.STRING,
                  description: 'Short plain-language explanation of the verification outcome.',
                },
              },
              required: [
                'isIdCard',
                'idTypeDetected',
                'fullNameOnId',
                'idNumberRaw',
                'idPortraitVisible',
                'isClearSelfie',
                'appearsLivePerson',
                'faceMatches',
                'matchConfidence',
                'reason',
              ],
            },
          },
        });

        const rawJson = (response.text ?? '').trim();
        if (!rawJson) {
          res.status(502).json({
            error: 'Verification engine returned no result. Please retake clear photos and try again.',
          });
          return;
        }

        const parsed = JSON.parse(rawJson) as {
          isIdCard?: unknown;
          idTypeDetected?: unknown;
          fullNameOnId?: unknown;
          idNumberRaw?: unknown;
          idPortraitVisible?: unknown;
          isClearSelfie?: unknown;
          appearsLivePerson?: unknown;
          faceMatches?: unknown;
          matchConfidence?: unknown;
          reason?: unknown;
        };

        const isIdCard = parsed.isIdCard === true;
        const idPortraitVisible = parsed.idPortraitVisible === true;
        const isClearSelfie = parsed.isClearSelfie === true;
        const appearsLivePerson = parsed.appearsLivePerson === true;
        const faceMatches = parsed.faceMatches === true;
        const rawScore = Number(parsed.matchConfidence ?? 0);
        const matchConfidence = Number.isFinite(rawScore)
          ? Math.max(0, Math.min(100, Math.round(rawScore)))
          : 0;

        const fullNameRaw =
          typeof parsed.fullNameOnId === 'string'
            ? parsed.fullNameOnId.replace(/\s+/g, ' ').trim().slice(0, 100)
            : '';
        const verifiedFullName = fullNameRaw || expectedName || 'Verified Shopper';
        const maskedIdNumber = maskIdNumber(
          typeof parsed.idNumberRaw === 'string' ? parsed.idNumberRaw : '',
        );
        const reason =
          typeof parsed.reason === 'string' && parsed.reason.trim().length > 0
            ? parsed.reason.replace(/\s+/g, ' ').trim().slice(0, 220)
            : 'Please ensure both your National ID photo and selfie are bright and clear.';

        const verified = Boolean(
          isIdCard &&
            idPortraitVisible &&
            isClearSelfie &&
            appearsLivePerson &&
            faceMatches &&
            matchConfidence >= 70,
        );

        const summary = verified
          ? `${idTypeInput} ${maskedIdNumber} · Face match ${matchConfidence}%`.slice(0, 140)
          : '';

        res.json({
          verified,
          idType: idTypeInput,
          idTypeDetected:
            typeof parsed.idTypeDetected === 'string'
              ? parsed.idTypeDetected.trim().slice(0, 60)
              : idTypeInput,
          verifiedFullName,
          maskedIdNumber,
          matchConfidence,
          summary,
          reason,
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        if (/API_KEY_INVALID|PERMISSION_DENIED|403/i.test(message)) {
          res.status(403).json({
            error: 'Gemini API key was rejected. Check GEMINI_API_KEY in Settings > Secrets.',
          });
          return;
        }
        if (/RESOURCE_EXHAUSTED|429/i.test(message)) {
          res.status(429).json({
            error: 'Too many verification attempts right now. Wait a moment and try again.',
          });
          return;
        }
        res.status(502).json({
          error: 'Could not verify your ID card and face right now. Please try again.',
        });
      }
    },
  );

  app.use(express.json({ limit: '64kb' }));

  // 0. Search engine discovery files (dynamic base URL for any host/domain)
  app.get('/robots.txt', (req: Request, res: Response) => {
    const baseUrl = resolvePublicBaseUrl(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        '',
        `Sitemap: ${baseUrl}/sitemap.xml`,
      ].join('\n'),
    );
  });

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const baseUrl = resolvePublicBaseUrl(req);
    const today = new Date().toISOString().slice(0, 10);
    const urls: Array<{ loc: string; priority: string; changefreq: string }> = [
      { loc: `${baseUrl}/`, priority: '1.0', changefreq: 'daily' },
      { loc: `${baseUrl}/?page=about`, priority: '0.7', changefreq: 'monthly' },
      { loc: `${baseUrl}/?page=policies`, priority: '0.8', changefreq: 'monthly' },
      { loc: `${baseUrl}/?page=orders`, priority: '0.6', changefreq: 'weekly' },
      ...SITEMAP_CATEGORIES.map((cat) => ({
        loc: `${baseUrl}/?category=${encodeURIComponent(cat)}`,
        priority: '0.85',
        changefreq: 'daily',
      })),
    ];

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(
        (u) =>
          `  <url><loc>${u.loc.replace(/&/g, '&amp;')}</loc><lastmod>${today}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`,
      ),
      '</urlset>',
    ].join('\n');

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(xml);
  });

  // 1. Check Paystack Ghana connection status (never exposes secret key)
  app.get('/api/paystack/status', (_req: Request, res: Response) => {
    const secretKey = getPaystackSecretKey();
    const keyIssue = getPaystackKeyIssue();
    res.json({
      configured: Boolean(secretKey),
      mode: getPaystackMode(),
      missingFields: secretKey ? [] : ['PAYSTACK_SECRET_KEY'],
      keyIssue,
    });
  });

  // 2. List Ghana banks & mobile money providers via Paystack (with local fallback)
  app.get('/api/paystack/banks', async (_req: Request, res: Response) => {
    const secretKey = getPaystackSecretKey();
    if (!secretKey) {
      res.json({ banks: GHANA_FALLBACK_BANKS, source: 'paystack-ghana-fallback' });
      return;
    }
    try {
      const bankRes = await fetch(`${PAYSTACK_API_BASE}/bank?currency=GHS`, {
        headers: { Authorization: `Bearer ${secretKey}` },
      });
      const payload = (await bankRes.json()) as {
        status?: boolean;
        data?: Array<{ name?: string; code?: string; type?: string }>;
      };
      if (bankRes.ok && payload.status && Array.isArray(payload.data) && payload.data.length > 0) {
        const list = payload.data
          .filter((b) => typeof b.name === 'string' && typeof b.code === 'string')
          .map((b) => ({
            name: String(b.name),
            code: String(b.code),
            type: String(b.type || 'ghipss'),
          }));
        res.json({ banks: list, source: 'paystack-live' });
        return;
      }
    } catch {
      // Fall back to curated Ghana bank & MoMo list
    }
    res.json({ banks: GHANA_FALLBACK_BANKS, source: 'paystack-ghana-fallback' });
  });

  // 3. Initialize Paystack Ghana Checkout transaction (GHS in pesewas)
  app.post('/api/paystack/initialize', async (req: Request, res: Response) => {
    const secretKey = getPaystackSecretKey();
    if (!secretKey) {
      res.status(503).json({
        error:
          'Paystack is not configured yet. Add PAYSTACK_SECRET_KEY (sk_live_... or sk_test_...) in Settings -> Secrets.',
      });
      return;
    }

    const { amountGhs, email, orderCode, paymentMethod, description } = req.body as {
      amountGhs?: unknown;
      email?: unknown;
      orderCode?: unknown;
      paymentMethod?: unknown;
      description?: unknown;
    };

    const amountNum = Number(amountGhs);
    if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > 5000000) {
      res.status(400).json({ error: 'Invalid order amount.' });
      return;
    }
    const amountPesewas = Math.round(amountNum * 100);

    const safeOrderCode =
      typeof orderCode === 'string' && /^[A-Z0-9-]{3,24}$/.test(orderCode)
        ? orderCode
        : `SNX-${Date.now().toString().slice(-8)}`;

    const reference = `${safeOrderCode}-${Math.floor(1000 + Math.random() * 9000)}`.slice(
      0,
      40,
    );

    const rawEmail = typeof email === 'string' ? email.trim() : '';
    const safeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
      ? rawEmail.slice(0, 160)
      : `order.${safeOrderCode.toLowerCase()}@shopnexagh.com`;

    const safeDescription =
      typeof description === 'string' && description.trim().length > 0
        ? description.trim().slice(0, 140)
        : `ShopNexa GH Order #${safeOrderCode}`;

    const channels =
      paymentMethod === 'bank_card'
        ? ['card']
        : paymentMethod === 'bank_transfer'
          ? ['bank_transfer', 'bank', 'mobile_money', 'card']
          : ['mobile_money', 'card', 'bank_transfer'];

    const baseUrl = resolvePublicBaseUrl(req);
    const callbackUrl = `${baseUrl}/?page=orders&ref=${encodeURIComponent(reference)}`;

    try {
      const initRes = await fetch(`${PAYSTACK_API_BASE}/transaction/initialize`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: safeEmail,
          amount: amountPesewas,
          currency: 'GHS',
          reference,
          callback_url: callbackUrl,
          channels,
          metadata: {
            orderCode: safeOrderCode,
            description: safeDescription,
            store: 'ShopNexa GH',
          },
        }),
      });

      const payload = (await initRes.json()) as {
        status?: boolean;
        message?: string;
        data?: {
          authorization_url?: string;
          access_code?: string;
          reference?: string;
        };
      };

      const authorizationUrl = payload.data?.authorization_url;
      const isTrustedPaystackUrl =
        typeof authorizationUrl === 'string' &&
        /^https:\/\/checkout\.paystack\.com\//i.test(authorizationUrl);

      if (!initRes.ok || !payload.status || !isTrustedPaystackUrl) {
        res.status(502).json({
          error:
            payload.message ||
            'Could not initialize Paystack checkout. Verify your PAYSTACK_SECRET_KEY in Settings -> Secrets.',
        });
        return;
      }

      res.json({
        authorizationUrl,
        accessCode: payload.data?.access_code ?? null,
        reference: payload.data?.reference ?? reference,
      });
    } catch {
      res.status(502).json({ error: 'Unable to reach Paystack right now.' });
    }
  });

  // 4. Paystack webhook acknowledgement with HMAC-SHA512 signature check
  app.post('/api/paystack/webhook', (req: Request, res: Response) => {
    const secretKey = getPaystackSecretKey();
    const signature = req.headers['x-paystack-signature'];
    if (secretKey && typeof signature === 'string') {
      const computed = crypto
        .createHmac('sha512', secretKey)
        .update(JSON.stringify(req.body ?? {}))
        .digest('hex');
      const sigBuf = Buffer.from(signature, 'utf-8');
      const compBuf = Buffer.from(computed, 'utf-8');
      if (sigBuf.length !== compBuf.length || !crypto.timingSafeEqual(sigBuf, compBuf)) {
        res.status(401).json({ ok: false, error: 'Invalid Paystack signature.' });
        return;
      }
    }
    const body = req.body as { event?: unknown; data?: { reference?: unknown } };
    const ref =
      typeof body?.data?.reference === 'string' &&
      /^[a-zA-Z0-9_-]{3,64}$/.test(body.data.reference)
        ? body.data.reference
        : null;
    res.status(200).json({ ok: true, received: true, reference: ref });
  });

  // 5. Verify Paystack transaction status via Paystack Verify API
  app.get('/api/paystack/verify/:reference', async (req: Request, res: Response) => {
    const secretKey = getPaystackSecretKey();
    if (!secretKey) {
      res.status(503).json({ error: 'Paystack is not configured.' });
      return;
    }
    const refParam = req.params.reference;
    if (!refParam || !/^[a-zA-Z0-9_-]{4,64}$/.test(refParam)) {
      res.status(400).json({ error: 'Invalid payment reference.' });
      return;
    }

    try {
      const verifyRes = await fetch(
        `${PAYSTACK_API_BASE}/transaction/verify/${encodeURIComponent(refParam)}`,
        {
          headers: { Authorization: `Bearer ${secretKey}` },
        },
      );
      const payload = (await verifyRes.json()) as {
        status?: boolean;
        message?: string;
        data?: {
          status?: string;
          amount?: number;
          channel?: string;
          reference?: string;
          currency?: string;
        };
      };
      const txStatus = String(payload.data?.status ?? 'unknown');
      const verified =
        verifyRes.ok &&
        payload.status === true &&
        txStatus.toLowerCase() === 'success';

      res.json({
        verified,
        status: txStatus,
        amountGhs:
          typeof payload.data?.amount === 'number' ? payload.data.amount / 100 : null,
        channel: payload.data?.channel ?? null,
        reference: payload.data?.reference ?? refParam,
      });
    } catch {
      res.status(502).json({ error: 'Unable to verify Paystack payment right now.' });
    }
  });

  // 6. Download clean website source archive (.zip) — strictly primary owner only
  const EXCLUDED_DIRS = new Set([
    'node_modules',
    'dist',
    '.git',
    '.aistudio',
    '.cache',
    '.vite',
  ]);

  function shouldExcludeEntry(name: string, isDir: boolean): boolean {
    if (isDir) return EXCLUDED_DIRS.has(name);
    if (name === '.env.example') return false;
    if (name === '.env' || name.startsWith('.env.')) return true;
    if (name.endsWith('.log') || name.endsWith('.zip')) return true;
    if (name === 'server.js' || name === '.DS_Store') return true;
    return false;
  }

  function collectProjectFiles(rootDir: string, currentDir: string): string[] {
    const results: string[] = [];
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      if (shouldExcludeEntry(entry.name, entry.isDirectory())) continue;
      const fullPath = path.resolve(currentDir, entry.name);
      if (!fullPath.startsWith(rootDir + path.sep)) continue;
      if (entry.isDirectory()) {
        results.push(...collectProjectFiles(rootDir, fullPath));
      } else if (entry.isFile()) {
        results.push(fullPath);
      }
    }
    return results;
  }

  app.get('/api/admin/download-source', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user || !user.emailVerified || user.email.toLowerCase() !== ADMIN_EMAIL) {
      res.status(403).json({
        error: 'Only the verified primary store owner can download the website package.',
      });
      return;
    }

    const rootDir = path.resolve(__dirname);
    let files: string[];
    try {
      files = collectProjectFiles(rootDir, rootDir);
    } catch {
      res.status(500).json({ error: 'Could not read project files for export.' });
      return;
    }

    let archive: ZipArchiveStream;
    try {
      archive = createZipArchive({ zlib: { level: 6 } });
    } catch {
      res.status(500).json({ error: 'ZIP archive engine could not start.' });
      return;
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="shopnexa-gh-website.zip"',
    );
    res.setHeader('Cache-Control', 'no-store');

    archive.on('error', () => {
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to build website ZIP archive.' });
      } else {
        res.end();
      }
    });

    archive.pipe(res);
    for (const filePath of files) {
      const rel = path.relative(rootDir, filePath).split(path.sep).join('/');
      archive.file(filePath, { name: `shopnexa-gh/${rel}` });
    }
    void archive.finalize();
  });

  // Mount Vite middleware in dev or serve built dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    // Prevent Vite 8's /@vite/client from throwing "WebSocket closed without opened"
    // in environments where HMR WebSockets are disabled, while keeping updateStyle/removeStyle.
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed?.code) {
          next();
          return;
        }
        const patched = transformed.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled in preview */',
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ShopNexa GH server running on port ${PORT}`);
  });
}

void startServer();
