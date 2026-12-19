import { GoogleGenAI, type Part } from '@google/genai';
import { KWARA_LGAS, KWARA_MDAS } from '../src/shared/kwaraData.ts';
import {
  NO_SPEECH_CITIZEN_REPLY,
  isSilentWavBase64,
  parseAndNormalizeTriageJson,
  safeParseJsonObject,
} from '../src/shared/triageUtils.ts';
import { ensurePlayableGeminiAudio } from '../src/shared/ttsUtils.ts';
import type {
  CivicReport,
  GuideLanguageCode,
  KwaraLga,
  PhotoVerificationStatus,
  TriageResult,
} from '../src/shared/types.ts';

const PRIMARY_TRIAGE_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_TRIAGE_MODEL = 'gemini-3.8-flash';

const TTS_MODEL_CASCADE = [
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-lite-tts',
  'gemini-2.5-flash-preview-tts',
] as const;

let activeTriageModel = PRIMARY_TRIAGE_MODEL;
const ttsModelCooldownUntil = new Map<string, number>();
const TTS_RATE_LIMIT_COOLDOWN_MS = 10 * 60 * 1000;

let cachedAiClient: GoogleGenAI | null = null;
let cachedAudioAiClient: GoogleGenAI | null = null;
let cachedKeySignature = '';

export class GeminiTriageError extends Error {
  status: number;
  retryable: boolean;

  constructor(message: string, status = 503, retryable = true) {
    super(message);
    this.name = 'GeminiTriageError';
    this.status = status;
    this.retryable = retryable;
  }
}

function getValidatedApiKey(): string {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiTriageError(
      'AI service is currently unavailable. Please retry shortly.',
      503,
      true
    );
  }
  return apiKey;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = getValidatedApiKey();
  if (!cachedAiClient || cachedKeySignature !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedAudioAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKeySignature = apiKey;
  }
  return cachedAiClient;
}

function getAudioGeminiClient(): GoogleGenAI {
  getGeminiClient();
  if (!cachedAudioAiClient) {
    throw new GeminiTriageError('Audio client failed to initialize.', 503, true);
  }
  return cachedAudioAiClient;
}

function extractPhotoInlineData(photoDataUrl: string): {
  data: string;
  mimeType: string;
} {
  const match = photoDataUrl.match(
    /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/
  );
  if (!match) {
    throw new GeminiTriageError('Invalid photo format.', 400, false);
  }
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  return {
    mimeType,
    data: match[2],
  };
}

function isModelUnavailable404(err: unknown): boolean {
  const statusFromErr =
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : undefined;
  const message = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    statusFromErr === 404 ||
    message.includes('not_found') ||
    message.includes('no longer available')
  );
}

function classifyGeminiSdkError(err: unknown): GeminiTriageError {
  if (err instanceof GeminiTriageError) {
    return err;
  }

  const message = err instanceof Error ? err.message : String(err);
  const statusFromErr =
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : undefined;

  const lower = message.toLowerCase();
  if (
    statusFromErr === 429 ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return new GeminiTriageError('Gemini rate limit reached.', 429, true);
  }

  if (statusFromErr && statusFromErr >= 500) {
    return new GeminiTriageError(
      `Gemini returned HTTP ${statusFromErr}.`,
      503,
      true
    );
  }

  return new GeminiTriageError(
    message || 'Network error reaching Gemini API.',
    503,
    true
  );
}

function isTransientServerError(err: unknown): boolean {
  const statusFromErr =
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : undefined;
  const message = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    (statusFromErr !== undefined && statusFromErr >= 500) ||
    message.includes('503') ||
    message.includes('unavailable') ||
    message.includes('high demand') ||
    message.includes('overloaded') ||
    message.includes('internal')
  );
}

async function generateJsonText(
  systemInstruction: string,
  parts: Part[],
  useJsonMimeType = true,
  modelOverride?: string,
  hasRetriedTransient = false
): Promise<string> {
  const ai = getGeminiClient();
  const modelToUse = modelOverride || activeTriageModel;

  try {
    const response = await ai.models.generateContent({
      model: modelToUse,
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction,
        temperature: 0.2,
        ...(useJsonMimeType ? { responseMimeType: 'application/json' } : {}),
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new GeminiTriageError('Empty response from Gemini triage model.', 502, true);
    }
    return text;
  } catch (err) {
    if (
      modelToUse !== FALLBACK_TRIAGE_MODEL &&
      isModelUnavailable404(err)
    ) {
      activeTriageModel = FALLBACK_TRIAGE_MODEL;
      return generateJsonText(
        systemInstruction,
        parts,
        useJsonMimeType,
        FALLBACK_TRIAGE_MODEL,
        hasRetriedTransient
      );
    }

    if (!hasRetriedTransient && isTransientServerError(err)) {
      const altModel =
        modelToUse === PRIMARY_TRIAGE_MODEL
          ? FALLBACK_TRIAGE_MODEL
          : PRIMARY_TRIAGE_MODEL;
      return generateJsonText(
        systemInstruction,
        parts,
        useJsonMimeType,
        altModel,
        true
      );
    }

    const classified = classifyGeminiSdkError(err);
    const lower = classified.message.toLowerCase();
    if (
      useJsonMimeType &&
      (lower.includes('responsemimetype') ||
        lower.includes('response_mime_type') ||
        lower.includes('application/json'))
    ) {
      return generateJsonText(
        systemInstruction,
        parts,
        false,
        modelToUse,
        hasRetriedTransient
      );
    }
    throw classified;
  }
}

function isRateLimitError(err: unknown): boolean {
  const statusFromErr =
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : undefined;
  const message = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    statusFromErr === 429 ||
    message.includes('429') ||
    message.includes('resource_exhausted') ||
    message.includes('quota') ||
    message.includes('rate limit')
  );
}

export async function synthesizeCitizenSpeech(
  text: string
): Promise<{ audioBase64: string; mimeType: string; model: string }> {
  const audioAi = getAudioGeminiClient();
  const now = Date.now();

  const readyModels = TTS_MODEL_CASCADE.filter(
    (model) => (ttsModelCooldownUntil.get(model) ?? 0) <= now
  );
  const candidates =
    readyModels.length > 0 ? readyModels : [...TTS_MODEL_CASCADE];

  let lastError: unknown = null;

  for (const modelToUse of candidates) {
    try {
      const interaction = await audioAi.interactions.create(
        {
          model: modelToUse,
          input: text,
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                voice: 'Aoede',
              },
            ],
          },
          store: false,
        },
        {
          retries: { strategy: 'none' },
          timeout_ms: 15_000,
        } as unknown as Parameters<typeof audioAi.interactions.create>[1]
      );

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new GeminiTriageError('No audio returned by Gemini TTS.', 502, true);
      }

      const normalized = ensurePlayableGeminiAudio(audio.data, audio.mime_type);
      return {
        audioBase64: normalized.audioBase64,
        mimeType: normalized.mimeType,
        model: modelToUse,
      };
    } catch (err) {
      lastError = err;
      if (isRateLimitError(err) || isModelUnavailable404(err)) {
        ttsModelCooldownUntil.set(modelToUse, Date.now() + TTS_RATE_LIMIT_COOLDOWN_MS);
        continue;
      }
      if (isTransientServerError(err)) {
        continue;
      }
      throw classifyGeminiSdkError(err);
    }
  }

  throw classifyGeminiSdkError(
    lastError ?? new GeminiTriageError('Gemini TTS unavailable.', 503, true)
  );
}

export async function analyzeCitizenSubmission(params: {
  text?: string;
  audioBase64Wav?: string;
  audioMimeType?: string;
  photoDataUrl?: string | null;
  photoDataUrls?: string[];
  detectedLga: KwaraLga;
  landmark?: string | null;
  linkedProjectTitle?: string | null;
  activeReports: CivicReport[];
}): Promise<TriageResult> {
  // Deterministic server-side silent WAV guard: prevents hallucinating complaints on silent audio
  const normalizedAudioMime = (params.audioMimeType || 'audio/wav').toLowerCase();
  if (
    !params.text?.trim() &&
    params.audioBase64Wav &&
    normalizedAudioMime === 'audio/wav' &&
    isSilentWavBase64(params.audioBase64Wav)
  ) {
    return {
      classification: 'Constructive',
      intent: 'NO_SPEECH',
      detected_lga: params.detectedLga,
      detected_language: 'English',
      transcript: '',
      formal_summary: '',
      display_summary: '',
      translations: { en: '' },
      photo_verification:
        (params.photoDataUrls && params.photoDataUrls.length > 0) ||
        params.photoDataUrl
          ? 'Matched'
          : 'No Photo',
      photo_reason: null,
      urgency: 'Low',
      assigned_agency: 'Kwara House of Assembly Info Desk',
      matched_existing_issue_id: null,
      citizen_reply: NO_SPEECH_CITIZEN_REPLY,
    };
  }

  const existingIssuesContext = params.activeReports
    .map(
      (r) =>
        `- ${r.id} | LGA: ${r.lga} | Agency: ${r.agency} | Status: ${r.status} | Summary: ${r.formal_summary}`
    )
    .join('\n');

  const systemPrompt = `You are KwaraTrack AI, the civic triage and de-escalation engine for Kwara State, Nigeria.
Expect heavy Nigerian code-switching across English, Nigerian Pidgin, Yoruba, and Hausa (often mixed in one sentence).

CRITICAL: Only transcribe words you actually hear in the audio. If the audio is silent, contains only clicks/breathing/background noise, or has no clear intelligible speech, NEVER invent a complaint, NEVER copy examples from this prompt, and NEVER guess an issue from ACTIVE_ISSUES. Return intent: "NO_SPEECH", transcript: "", formal_summary: "", matched_existing_issue_id: null, and citizen_reply: "We did not hear any clear speech in that recording. Please tap Speak and try again, or type your message below."

CRITICAL NIGERIAN ENGLISH & PIDGIN CIVIC VOCABULARY RULES:
- "light", "no light", "NEPA", "PHCN", "IBEDC", "transformer", "blackout", "wire" ALWAYS mean electricity / power supply -> ALWAYS assign to "Ministry of Energy (Power / IBEDC Liaison)" (NEVER treat "light" as road or street lighting unless the citizen explicitly says "streetlight" or "solar streetlight").
- "gutter", "culvert", "gallop", "pothole", "coal tar" -> Roads & Drainage -> "Ministry of Works & Transport".
- "dirt", "refuse", "dustbin", "pure water nylon" -> Waste & Sanitation -> "KWEPA (Environment)".
- "go-slow", "hold-up", "okada", "maruwa" -> Traffic -> "KWARTMA (Traffic)".
- "water board", "borehole", "tap", "pipe" -> Water Supply -> "Kwara Water Corporation / RUWASA".

You MUST return ONLY a valid JSON object with these EXACT 14 keys:
1. "classification": "Constructive" | "Heated (De-escalated)" | "Unconstructive"
   - "Constructive": calm/polite civic issue report or civic question.
   - "Heated (De-escalated)": angry, frustrated, or contains insults/profanity ("useless contractor", "foolish people", etc.) BUT describes a real local civic issue or actionable problem. Strip ALL insults in formal_summary, display_summary, and translations.
   - "Unconstructive": pure abuse, personal insults, spam, or trolling with NO actionable civic issue or civic question (e.g. "All of una na nonsense, thief everybody!").
2. "intent": "REPORT_ISSUE" | "CIVIC_QUESTION" | "UNCONSTRUCTIVE" | "NO_SPEECH"
   - "REPORT_ISSUE": actionable local infrastructure, electricity/power, utilities, traffic, waste, school, health, or project issue.
   - "CIVIC_QUESTION": question about permits, taxes, public services, registrations, or government procedures (e.g. tailoring shop permit -> KW-IRS / local permit guidance).
   - "UNCONSTRUCTIVE": pure abuse/trolling with no actionable issue or question.
   - "NO_SPEECH": silent audio, clicks/breathing/background noise only, or unintelligible recording with no clear spoken words.
3. "detected_lga": EXACT name from Kwara's 16 LGAs: ${KWARA_LGAS.join(', ')}.
   - Override the device/pinned LGA (${params.detectedLga}) if the citizen's speech/text names a Kwara town or LGA: Tanke/Oke Odo -> "Ilorin South", Lafiagi -> "Edu", Offa/Owode Market -> "Offa", Malete/Shao -> "Moro", Omu-Aran -> "Irepodun", Taiwo/Unity/Asa Dam -> "Ilorin West". Otherwise use "${params.detectedLga}".
4. "detected_language": Concise label, e.g. "Pidgin / Yoruba Mix", "Yoruba", "English", "Hausa", "Pidgin".
5. "transcript": Accurate transcription of the citizen's spoken audio or exact text submitted.
6. "formal_summary": Calm, professional 1-2 sentence official English summary suitable for a government agency dashboard with ALL insults and anger stripped. Include any pinned landmark if helpful.
7. "display_summary": Clean, everyday, easy-to-understand 1-2 sentence summary in the CITIZEN'S ORIGINAL SPOKEN/WRITTEN LANGUAGE (with any insults/profanity calmly removed) so everyday residents can read it naturally.
8. "translations": Object with EXACTLY 4 natural, everyday spoken Nigerian translations — NEVER literal word-for-word English translations! Reframe each report the way a real Nigerian resident naturally speaks:
   {
     "en": "Very simple everyday plain English (short words, easy for non-technical readers to understand).",
     "yo": "Warm, natural everyday spoken Yorùbá with proper diacritics (how a Kwara resident naturally explains it to a neighbour — NOT stiff textbook translation).",
     "ha": "Warm, clean everyday spoken Hausa (clear everyday phrasing without obscure heavy terms so TTS reads it cleanly and naturally).",
     "pcm": "Authentic everyday Nigerian Pidgin — NEVER literal English! Use real Naija Pidgin rhythm and expressions like 'don', 'dey', 'fit', 'make una', 'no get light', 'scatter', 'enter'. Example: instead of 'The big waste bin is full and spilling dirt', write 'Big dustbin for Taiwo-Unity junction don full scatter, dirt dey pour enter road where people dey pass!'"
   }
9. "photo_verification": "Matched" | "Photo Mismatch" | "No Photo"
   - If NO photos are provided, return "No Photo".
   - If 1 to 3 photos ARE provided, inspect ALL attached photos carefully against the described civic issue/location. Flag unrelated selfies, memes, blank/dark frames, computer screens, or unrelated indoor objects as "Photo Mismatch" if ANY attached photo does not match the reported civic issue.
10. "photo_reason": 1 concise sentence explaining visually why the attached photo(s) match or mismatch the reported issue (or null if no photos were provided).
11. "urgency": "Low" | "Medium" | "High" (flooding, burst pipes, collapsed roads, transformer faults/sparks, live wires, safety hazards = "High").
12. "assigned_agency": EXACT match from these 10 Kwara MDAs:
   ${KWARA_MDAS.join(' | ')}
13. "matched_existing_issue_id": Check the active issues list below. If intent is "REPORT_ISSUE" AND the citizen is reporting the SAME issue in the SAME LGA as an existing active issue, return that exact issue ID (e.g. "KWT-101") so their report boosts its priority instead of duplicating it. Otherwise return null.
14. "citizen_reply": Warm, respectful, empathetic 2-sentence reply matching the citizen's spoken language/style — phrased the way an everyday Nigerian speaks (authentic Naija Pidgin if Pidgin, warm everyday Yorùbá if Yorùbá, clear everyday Hausa if Hausa, warm simple English if English; NEVER robotic literal translations).
   - GENERAL AGENCY & HONEST STATUS RULE FOR REPORT_ISSUE: NEVER name a specific ministry, MDA, or utility (do NOT mention Ministry of Energy, IBEDC, KWEPA, Ministry of Works, KWARTMA, etc.) in citizen_reply, and NEVER claim engineers or crews have already been dispatched. Instead, warmly tell the citizen their report has been uploaded to the KwaraTrack public log and routed to the relevant agency for review.
   - For CIVIC_QUESTION, directly answer their question helpfully in 2 sentences.
   - For UNCONSTRUCTIVE, gently invite them to share a specific location or civic issue so KwaraTrack can help.
   - For NO_SPEECH, return: "We did not hear any clear speech in that recording. Please tap Speak and try again, or type your message below."

ACTIVE_ISSUES (Current Active Issues in Kwara State):
${existingIssuesContext || '(None)'}

Return strict raw JSON only.`;

  const allPhotos: string[] = [];
  if (Array.isArray(params.photoDataUrls)) {
    for (const p of params.photoDataUrls) {
      if (p && !allPhotos.includes(p)) allPhotos.push(p);
    }
  }
  if (params.photoDataUrl && !allPhotos.includes(params.photoDataUrl)) {
    allPhotos.unshift(params.photoDataUrl);
  }
  const photosToInspect = allPhotos.slice(0, 3);

  const textContextLines = [
    `Pinned / Device LGA: ${params.detectedLga}`,
    params.landmark ? `Pinned Landmark / Area: ${params.landmark}` : null,
    params.linkedProjectTitle
      ? `Linked Kwara Public Project: ${params.linkedProjectTitle}`
      : null,
    photosToInspect.length > 0
      ? `${photosToInspect.length} live camera evidence photo(s) attached. Inspect ALL attached photos carefully for photo_verification and provide a 1-sentence photo_reason.`
      : 'No photo attached (set photo_verification to "No Photo" and photo_reason to null).',
    params.text && params.text.trim()
      ? `Citizen message text: "${params.text.trim()}"`
      : 'Transcribe and analyze the attached citizen voice audio.',
  ].filter(Boolean);

  const parts: Part[] = [{ text: textContextLines.join('\n') }];

  if (params.audioBase64Wav) {
    parts.push({
      inlineData: {
        data: params.audioBase64Wav,
        mimeType: params.audioMimeType || 'audio/wav',
      },
    });
  }

  for (const photoUrl of photosToInspect) {
    const photoInline = extractPhotoInlineData(photoUrl);
    parts.push({
      inlineData: {
        data: photoInline.data,
        mimeType: photoInline.mimeType,
      },
    });
  }

  const rawContent = await generateJsonText(systemPrompt, parts, true);

  try {
    return parseAndNormalizeTriageJson(rawContent, {
      fallbackLga: params.detectedLga,
      hasPhoto: photosToInspect.length > 0,
      inputText: params.text,
      activeReportIdsInLga: (lga) =>
        params.activeReports
          .filter((r) => r.lga === lga && r.status !== 'Resolved')
          .map((r) => r.id),
    });
  } catch {
    throw new GeminiTriageError('Could not parse AI triage JSON response.', 502, true);
  }
}

export async function verifyReportPhoto(params: {
  report: CivicReport;
  photoDataUrls: string[];
}): Promise<{
  photo_verification: PhotoVerificationStatus;
  photo_reason: string;
  reason: string;
}> {
  const systemPrompt = `You are KwaraTrack Evidence Verifier.
Inspect ALL attached live-captured, GPS-stamped JPEG photo(s) against the reported Kwara State civic issue.
Flag unrelated selfies, memes, computer screens, dark/blank frames, or unrelated indoor objects as "Photo Mismatch" if ANY attached photo fails to depict the reported civic issue.
If the photo(s) plausibly show the reported infrastructure, power/transformer, road, drainage, water, waste, traffic, health, or school context, return "Matched".

Return strict JSON ONLY with 2 keys:
{
  "photo_verification": "Matched" | "Photo Mismatch",
  "photo_reason": "1 concise sentence visually explaining why the attached photo(s) match or mismatch the report."
}`;

  const photos = params.photoDataUrls.slice(0, 3);
  const parts: Part[] = [
    {
      text: `Report ID: ${params.report.id}\nLGA: ${params.report.lga}\nAgency: ${params.report.agency}\nIssue Summary: ${params.report.formal_summary}\nAttached Photos Count: ${photos.length}`,
    },
  ];

  for (const photoUrl of photos) {
    const photoInline = extractPhotoInlineData(photoUrl);
    parts.push({
      inlineData: {
        data: photoInline.data,
        mimeType: photoInline.mimeType,
      },
    });
  }

  const rawContent = await generateJsonText(systemPrompt, parts, true);

  try {
    const parsed = safeParseJsonObject(rawContent);
    const status: PhotoVerificationStatus =
      parsed.photo_verification === 'Photo Mismatch'
        ? 'Photo Mismatch'
        : 'Matched';
    const rawReason =
      typeof parsed.photo_reason === 'string' && parsed.photo_reason.trim()
        ? parsed.photo_reason.trim()
        : typeof parsed.reason === 'string' && parsed.reason.trim()
        ? parsed.reason.trim()
        : status === 'Matched'
        ? 'Live evidence photo matches the reported civic issue.'
        : 'Photo does not appear to match the reported civic issue.';
    return {
      photo_verification: status,
      photo_reason: rawReason,
      reason: rawReason,
    };
  } catch {
    throw new GeminiTriageError('Could not parse photo verification JSON.', 502, true);
  }
}

const translationCache = new Map<string, string>();
const MAX_TRANSLATION_CACHE = 200;

const TARGET_LANGUAGE_INSTRUCTIONS: Record<GuideLanguageCode, string> = {
  en: 'very simple, everyday plain English (short common words, clear for all residents)',
  yo: 'warm, natural everyday spoken Yorùbá with proper diacritics — reframe it the way a Kwara resident naturally talks to a neighbour, NEVER a stiff word-for-word translation of English',
  ha: 'warm, clean everyday spoken Hausa — reframe it naturally for clear everyday speech and TTS clarity, avoiding obscure heavy terms and NEVER doing a rigid word-for-word English translation',
  pcm: 'authentic, everyday Nigerian Pidgin — NEVER literal word-for-word English! Reframe naturally using everyday Naija Pidgin expressions like "don", "dey", "fit", "make una", "no get light", "scatter", "enter". Example: instead of "The big waste bin is full and spilling dirt", say "Big dustbin for Taiwo-Unity junction don full scatter, dirt dey pour enter road where people dey pass!"',
};

export async function translatePlainLanguage(
  text: string,
  targetLang: GuideLanguageCode
): Promise<{ translatedText: string; cached: boolean }> {
  const cleaned = text.trim().slice(0, 700);
  const cacheKey = `${targetLang}::${cleaned}`;
  const cached = translationCache.get(cacheKey);
  if (cached) {
    return { translatedText: cached, cached: true };
  }

  const systemPrompt = `You are KwaraTrack Natural Nigerian Translator for Kwara State, Nigeria.
Reframe the given civic text into ${TARGET_LANGUAGE_INSTRUCTIONS[targetLang]}.
CRITICAL: Do NOT translate word-for-word from English. Capture the exact meaning, location, and urgency in the warm, authentic everyday way Nigerian speakers actually talk.
Keep place names (like Tanke, Lafiagi, Offa, Taiwo-Unity, Ilorin) and ticket IDs intact.
Keep it concise (1-3 clear sentences). Never add extra ministries or fabricated claims.
Return strict JSON ONLY:
{ "translated_text": "..." }`;

  const raw = await generateJsonText(
    systemPrompt,
    [{ text: `Text to translate:\n"${cleaned}"` }],
    true
  );

  try {
    const parsed = safeParseJsonObject(raw);
    const translated =
      typeof parsed.translated_text === 'string' && parsed.translated_text.trim()
        ? parsed.translated_text.trim().slice(0, 700)
        : cleaned;
    if (translationCache.size >= MAX_TRANSLATION_CACHE) {
      const oldest = translationCache.keys().next().value;
      if (oldest) translationCache.delete(oldest);
    }
    translationCache.set(cacheKey, translated);
    return { translatedText: translated, cached: false };
  } catch {
    return { translatedText: cleaned, cached: false };
  }
}
