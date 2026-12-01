import { getGenerativeModel, InferenceMode, InferenceSource } from 'firebase/ai';
import { ai } from './firebase';
import type { AISourceTag, LanguageCode } from '../types/vandox';

export type { AISourceTag };

const LANGUAGE_NAMES: Record<LanguageCode, string> = {
  en: 'English',
  gu: 'Gujarati (ગુજરાતી)',
  hi: 'Hindi (हिन्दी)',
};

function mapInferenceSource(source: unknown): AISourceTag {
  if (source === InferenceSource.ON_DEVICE) return 'on_device';
  if (source === InferenceSource.IN_CLOUD) return 'in_cloud';
  return 'in_cloud';
}

export async function checkOnDeviceNanoSupport(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const win = window as unknown as {
      LanguageModel?: { availability?: () => Promise<string> };
      ai?: {
        languageModel?: {
          capabilities?: () => Promise<{ available?: string }>;
        };
      };
    };

    if (win.LanguageModel?.availability) {
      const status = await win.LanguageModel.availability();
      return status === 'available' || status === 'readily' || status === 'after-download';
    }
    if (win.ai?.languageModel?.capabilities) {
      const caps = await win.ai.languageModel.capabilities();
      return caps?.available === 'readily' || caps?.available === 'available';
    }
  } catch {
    // Fallback to false if browser does not expose Prompt API
  }
  return false;
}

function getPreferredOnDeviceModel() {
  return getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    inCloudParams: {
      model: 'gemini-2.5-flash',
      generationConfig: {
        temperature: 0.25,
      },
    },
  });
}

function getCloudBridgeModel() {
  return getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    model: 'gemini-2.5-flash',
  });
}

function localFallbackKindnessAndSummary(text: string): {
  summary: string;
  kindnessStatus: 'safe' | 'gentle_reminder';
  kindnessNote: string;
  aiSource: AISourceTag;
} {
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();
  const harshWords = ['hate', 'stupid', 'idiot', 'shut up', 'useless', 'angry'];
  const flagged = harshWords.some((w) => lower.includes(w));

  const words = trimmed.split(/\s+/).filter(Boolean);
  const summary =
    words.length <= 14
      ? trimmed || 'Voice audio note'
      : `${words.slice(0, 14).join(' ')}…`;

  return {
    summary: summary.slice(0, 400),
    kindnessStatus: flagged ? 'gentle_reminder' : 'safe',
    kindnessNote: flagged
      ? 'Consider softening the phrasing for a warm family bridge.'
      : 'Warm, clear family tone verified locally.',
    aiSource: 'local_fallback',
  };
}

export async function summarizeAndCheckTone(transcript: string): Promise<{
  summary: string;
  kindnessStatus: 'safe' | 'gentle_reminder';
  kindnessNote: string;
  aiSource: AISourceTag;
}> {
  const cleaned = transcript.trim();
  if (!cleaned) {
    return {
      summary: '30s private Wi-Fi voice note',
      kindnessStatus: 'safe',
      kindnessNote: 'Audio note ready to deliver.',
      aiSource: 'local_fallback',
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const nano = await checkOnDeviceNanoSupport();
    if (!nano) {
      return localFallbackKindnessAndSummary(cleaned);
    }
  }

  try {
    const model = getPreferredOnDeviceModel();
    const prompt = `Analyze this short family voice message and respond ONLY with valid JSON (no markdown fences):
{"summary":"concise 1-sentence summary under 120 chars","kindnessStatus":"safe or gentle_reminder","kindnessNote":"short reassuring note under 90 chars"}

Message: """${cleaned.slice(0, 900)}"""`;

    const result = await model.generateContent(prompt);
    const raw = result.response.text().trim();
    const jsonText = raw
      .replace(/^```(?:json)?/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(jsonText) as {
      summary?: string;
      kindnessStatus?: string;
      kindnessNote?: string;
    };

    const source = mapInferenceSource(
      (result.response as unknown as { inferenceSource?: unknown })
        .inferenceSource
    );

    return {
      summary: (parsed.summary || cleaned).slice(0, 400),
      kindnessStatus:
        parsed.kindnessStatus === 'gentle_reminder' ? 'gentle_reminder' : 'safe',
      kindnessNote: (
        parsed.kindnessNote || 'Warm, clear family tone verified.'
      ).slice(0, 240),
      aiSource: source,
    };
  } catch {
    return localFallbackKindnessAndSummary(cleaned);
  }
}

export async function translateMessageText(
  text: string,
  targetLang: LanguageCode
): Promise<{ translation: string; aiSource: AISourceTag }> {
  const cleaned = text.trim();
  if (!cleaned) {
    return { translation: '', aiSource: 'local_fallback' };
  }

  try {
    const model = getCloudBridgeModel();
    const prompt = `Translate the following family voice message naturally into ${LANGUAGE_NAMES[targetLang]}. Return ONLY the translated text without quotes or commentary.\n\nText: ${cleaned.slice(0, 1000)}`;
    const result = await model.generateContent(prompt);
    const translated = result.response.text().trim().slice(0, 1200);
    return {
      translation: translated || cleaned,
      aiSource: 'in_cloud',
    };
  } catch {
    const fallbackPrefix =
      targetLang === 'gu'
        ? '[ગુજરાતી Bridge] '
        : targetLang === 'hi'
        ? '[हिन्दी Bridge] '
        : '[English Bridge] ';
    return {
      translation: `${fallbackPrefix}${cleaned}`.slice(0, 1200),
      aiSource: 'local_fallback',
    };
  }
}

export async function generateSmartReplies(
  transcript: string,
  preferredLang: LanguageCode
): Promise<{ replies: string[]; aiSource: AISourceTag }> {
  const fallbackReplies: Record<LanguageCode, string[]> = {
    en: ['Got it, love you!', 'Call me when free', 'Sounds wonderful!'],
    gu: ['સારું, મળીએ!', 'ફ્રી થાવ ત્યારે કોલ કરજો', 'ખૂબ સરસ!'],
    hi: ['ठीक है, ध्यान रखना!', 'फ्री होकर कॉल करना', 'बहुत बढ़िया!'],
  };

  if (!transcript.trim()) {
    return { replies: fallbackReplies[preferredLang], aiSource: 'local_fallback' };
  }

  try {
    const model = getPreferredOnDeviceModel();
    const prompt = `Suggest 3 warm, short family replies (max 6 words each) in ${LANGUAGE_NAMES[preferredLang]} to this message. Return ONLY a JSON array of 3 strings.
Message: "${transcript.slice(0, 500)}"`;

    const result = await model.generateContent(prompt);
    const raw = result.response
      .text()
      .trim()
      .replace(/^```(?:json)?/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const source = mapInferenceSource(
        (result.response as unknown as { inferenceSource?: unknown })
          .inferenceSource
      );
      return {
        replies: parsed.slice(0, 3).map((s) => String(s).slice(0, 80)),
        aiSource: source,
      };
    }
  } catch {
    // Fall back to curated warm replies
  }

  return { replies: fallbackReplies[preferredLang], aiSource: 'local_fallback' };
}

export async function transcribeAudioBase64(
  audioBase64: string,
  mimeType: string
): Promise<{ transcript: string; aiSource: AISourceTag }> {
  if (!audioBase64) {
    return { transcript: '', aiSource: 'local_fallback' };
  }
  try {
    const model = getCloudBridgeModel();
    const result = await model.generateContent([
      {
        type: 'text',
        text: 'Transcribe this short family voice note accurately in its spoken language. Return only the spoken transcript text.',
      },
      {
        type: 'inlineData',
        inlineData: {
          mimeType: mimeType || 'audio/webm',
          data: audioBase64,
        },
      },
    ]);
    const text = result.response.text().trim().slice(0, 1200);
    return { transcript: text, aiSource: 'in_cloud' };
  } catch {
    return { transcript: '', aiSource: 'local_fallback' };
  }
}
