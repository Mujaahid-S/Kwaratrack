import { GoogleGenAI, type Part } from '@google/genai';
import { KWARA_LGAS, KWARA_MDAS } from '../src/shared/kwaraData.ts';
import {
  parseAndNormalizeTriageJson,
  safeParseJsonObject,
} from '../src/shared/triageUtils.ts';
import type {
  CivicReport,
  KwaraLga,
  PhotoVerificationStatus,
  TriageResult,
} from '../src/shared/types.ts';

const PRIMARY_TRIAGE_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_TRIAGE_MODEL = 'gemini-3.8-flash';

const PRIMARY_TTS_MODEL = 'gemini-3.8-flash-tts';
const FALLBACK_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

let activeTriageModel = PRIMARY_TRIAGE_MODEL;
let activeTtsModel = PRIMARY_TTS_MODEL;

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

export async function synthesizeCitizenSpeech(
  text: string,
  modelOverride?: string,
  hasRetriedTransient = false
): Promise<{ audioBase64: string; mimeType: string }> {
  const audioAi = getAudioGeminiClient();
  const modelToUse = modelOverride || activeTtsModel;

  try {
    const interaction = await audioAi.interactions.create({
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
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new GeminiTriageError('No audio returned by Gemini TTS.', 502, true);
    }

    return {
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
    };
  } catch (err) {
    if (modelToUse !== FALLBACK_TTS_MODEL && isModelUnavailable404(err)) {
      activeTtsModel = FALLBACK_TTS_MODEL;
      return synthesizeCitizenSpeech(text, FALLBACK_TTS_MODEL, hasRetriedTransient);
    }
    if (!hasRetriedTransient && isTransientServerError(err)) {
      const altModel =
        modelToUse === PRIMARY_TTS_MODEL ? FALLBACK_TTS_MODEL : PRIMARY_TTS_MODEL;
      return synthesizeCitizenSpeech(text, altModel, true);
    }
    throw classifyGeminiSdkError(err);
  }
}

export async function analyzeCitizenSubmission(params: {
  text?: string;
  audioBase64Wav?: string;
  photoDataUrl?: string | null;
  detectedLga: KwaraLga;
  linkedProjectTitle?: string | null;
  activeReports: CivicReport[];
}): Promise<TriageResult> {
  const existingIssuesContext = params.activeReports
    .map(
      (r) =>
        `- ${r.id} | LGA: ${r.lga} | Agency: ${r.agency} | Status: ${r.status} | Summary: ${r.formal_summary}`
    )
    .join('\n');

  const systemPrompt = `You are KwaraTrack AI, the civic triage and de-escalation engine for Kwara State, Nigeria.
Expect heavy Nigerian code-switching across English, Nigerian Pidgin, Yoruba, and Hausa (often mixed in one sentence).

You MUST return ONLY a valid JSON object with these EXACT 11 keys:
1. "classification": "Constructive" | "Heated (De-escalated)" | "Unconstructive"
   - "Constructive": calm/polite civic issue report or civic question.
   - "Heated (De-escalated)": angry, frustrated, or contains insults/profanity ("useless contractor", "foolish people", etc.) BUT describes a real local civic issue or actionable problem. Strip ALL insults in formal_summary.
   - "Unconstructive": pure abuse, personal insults, spam, or trolling with NO actionable civic issue or civic question (e.g. "All of una na nonsense, thief everybody!").
2. "intent": "REPORT_ISSUE" | "CIVIC_QUESTION" | "UNCONSTRUCTIVE"
   - "REPORT_ISSUE": actionable local infrastructure, utilities, traffic, waste, school, health, or project issue.
   - "CIVIC_QUESTION": question about permits, taxes, public services, registrations, or government procedures (e.g. tailoring shop permit -> KW-IRS / local permit guidance).
   - "UNCONSTRUCTIVE": pure abuse/trolling with no actionable issue or question.
3. "detected_lga": EXACT name from Kwara's 16 LGAs: ${KWARA_LGAS.join(', ')}.
   - Override the device GPS LGA (${params.detectedLga}) if the citizen's speech/text names a Kwara town or LGA: Tanke/Oke Odo -> "Ilorin South", Lafiagi -> "Edu", Offa/Owode Market -> "Offa", Malete/Shao -> "Moro", Omu-Aran -> "Irepodun", Taiwo/Unity -> "Ilorin West". Otherwise use "${params.detectedLga}".
4. "detected_language": Concise label, e.g. "Pidgin / Yoruba Mix", "Yoruba", "English", "Hausa", "Pidgin".
5. "transcript": Accurate transcription of the citizen's spoken audio or exact text submitted.
6. "formal_summary": Calm, professional 1-2 sentence official English summary suitable for a government agency dashboard with ALL insults and anger stripped.
7. "photo_verification": "Matched" | "Photo Mismatch" | "No Photo"
   - If NO photo is provided, return "No Photo".
   - If a photo IS provided, verify whether it plausibly depicts the civic issue/location described. Flag unrelated selfies, memes, blank/dark frames, or random unrelated indoor objects as "Photo Mismatch".
8. "urgency": "Low" | "Medium" | "High" (flooding, burst pipes, collapsed roads, safety hazards = "High").
9. "assigned_agency": EXACT match from these 9 Kwara MDAs:
   ${KWARA_MDAS.join(' | ')}
10. "matched_existing_issue_id": Check the active issues list below. If intent is "REPORT_ISSUE" AND the citizen is reporting the SAME issue in the SAME LGA as an existing active issue, return that exact issue ID (e.g. "KWT-101") so their report boosts its priority instead of duplicating it. Otherwise return null.
11. "citizen_reply": Warm, respectful, empathetic 2-sentence reply matching the citizen's spoken language/style (e.g. warm Pidgin/Yoruba mix if they spoke Pidgin/Yoruba, warm Yoruba if Yoruba, warm English if English). For CIVIC_QUESTION, directly answer their question helpfully in 2 sentences. For UNCONSTRUCTIVE, gently invite them to share a specific location or civic issue so KwaraTrack can help.

Current Active Issues in Kwara State:
${existingIssuesContext || '(None)'}

Return strict raw JSON only.`;

  const textContextLines = [
    `Device GPS LGA: ${params.detectedLga}`,
    params.linkedProjectTitle
      ? `Linked Kwara Public Project: ${params.linkedProjectTitle}`
      : null,
    params.photoDataUrl
      ? 'A live camera evidence photo is attached. Inspect it carefully for photo_verification.'
      : 'No photo attached (set photo_verification to "No Photo").',
    params.text && params.text.trim()
      ? `Citizen message text: "${params.text.trim()}"`
      : 'Transcribe and analyze the attached citizen voice audio.',
  ].filter(Boolean);

  const parts: Part[] = [{ text: textContextLines.join('\n') }];

  if (params.audioBase64Wav) {
    parts.push({
      inlineData: {
        data: params.audioBase64Wav,
        mimeType: 'audio/wav',
      },
    });
  }

  if (params.photoDataUrl) {
    const photoInline = extractPhotoInlineData(params.photoDataUrl);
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
      hasPhoto: Boolean(params.photoDataUrl),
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
  photoDataUrl: string;
}): Promise<{ photo_verification: PhotoVerificationStatus; reason: string }> {
  const systemPrompt = `You are KwaraTrack Evidence Verifier.
Inspect the attached live-captured, GPS-stamped JPEG photo against the reported Kwara State civic issue.
Flag unrelated selfies, memes, computer screens, or unrelated indoor objects as "Photo Mismatch".
If the photo plausibly shows the reported infrastructure, road, drainage, water, waste, traffic, health, or school context, return "Matched".

Return strict JSON ONLY with 2 keys:
{
  "photo_verification": "Matched" | "Photo Mismatch",
  "reason": "1 concise sentence explaining why."
}`;

  const photoInline = extractPhotoInlineData(params.photoDataUrl);
  const parts: Part[] = [
    {
      text: `Report ID: ${params.report.id}\nLGA: ${params.report.lga}\nAgency: ${params.report.agency}\nIssue Summary: ${params.report.formal_summary}`,
    },
    {
      inlineData: {
        data: photoInline.data,
        mimeType: photoInline.mimeType,
      },
    },
  ];

  const rawContent = await generateJsonText(systemPrompt, parts, true);

  try {
    const parsed = safeParseJsonObject(rawContent);
    const status: PhotoVerificationStatus =
      parsed.photo_verification === 'Photo Mismatch'
        ? 'Photo Mismatch'
        : 'Matched';
    const reason =
      typeof parsed.reason === 'string' && parsed.reason.trim()
        ? parsed.reason.trim()
        : status === 'Matched'
        ? 'Live evidence photo matches the reported civic issue.'
        : 'Photo does not appear to match the reported civic issue.';
    return { photo_verification: status, reason };
  } catch {
    throw new GeminiTriageError('Could not parse photo verification JSON.', 502, true);
  }
}
