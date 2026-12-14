import type { LanguageCode, VoiceSettings } from '../types';

export interface SpeakOptions {
  language: LanguageCode;
  rate?: number;
  voiceSettings?: Partial<VoiceSettings>;
  onStart?: () => void;
  onEnd?: () => void;
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

let activeAudioEl: HTMLAudioElement | null = null;
let speakSessionId = 0;
let pendingTimer: number | null = null;

export function stopSpeaking(): void {
  speakSessionId += 1;
  if (pendingTimer !== null) {
    window.clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl = null;
  }
  if (isSpeechSupported()) {
    window.speechSynthesis.cancel();
  }
}

/**
 * Ranks available SpeechSynthesis voices so Neural / Natural / Siri / Enhanced voices
 * are automatically selected over robotic system defaults.
 */
function scoreVoice(voice: SpeechSynthesisVoice, language: LanguageCode): number {
  const lang = voice.lang.toLowerCase();
  const name = voice.name.toLowerCase();

  const matchesLang =
    language === 'en'
      ? lang.startsWith('en-us') || lang.startsWith('en-gb') || lang.startsWith('en')
      : lang.startsWith('zh-cn') || lang.startsWith('zh_cn') || lang.startsWith('zh-hans') || lang.startsWith('cmn') || lang.startsWith('zh');

  if (!matchesLang) return -1;

  let score = 10;
  if (language === 'en' && lang.startsWith('en-us')) score += 12;
  if (language === 'en' && lang.startsWith('en-gb')) score += 10;
  if (language === 'zh' && (lang.startsWith('zh-cn') || lang.startsWith('cmn'))) score += 15;

  // High-expressiveness neural / enhanced voices
  if (/natural|neural|online|wavenet|studio/.test(name)) score += 60;
  if (/siri|enhanced|premium/.test(name)) score += 50;
  if (/google/.test(name)) score += 35;
  if (/samantha|ava|allison|aria|jenny|guy|emma|daniel|karen/.test(name)) score += 28;
  if (/tingting|xiaoxiao|yunxi|yunjian|meijia|sinji/.test(name)) score += 32;

  // Penalize robotic novelty / compact voices
  if (/espeak|compact|albert|bad news|bells|boing|bubbles|cellos|fred|ralph|whisper|zarvox/.test(name)) {
    score -= 50;
  }
  return score;
}

export function getVoicesForLanguage(language: LanguageCode): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  return voices
    .map((v) => ({ v, score: scoreVoice(v, language) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.v);
}

export function pickBestVoice(language: LanguageCode, preferredName?: string): SpeechSynthesisVoice | null {
  const ranked = getVoicesForLanguage(language);
  if (ranked.length === 0) return null;
  if (preferredName) {
    const exact = ranked.find((v) => v.name === preferredName);
    if (exact) return exact;
  }
  return ranked[0];
}

interface ProsodyChunk {
  text: string;
  pauseMs: number;
  pitchDelta: number;
  rateFactor: number;
}

/**
 * Splits text into natural conversational phrase chunks with context-aware pauses
 * and subtle pitch/rate modulation so speech sounds expressive instead of robotic.
 */
function buildProsodyChunks(text: string, expressive: boolean): ProsodyChunk[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (!expressive) {
    return [{ text: cleaned, pauseMs: 0, pitchDelta: 0, rateFactor: 1 }];
  }

  // Split by sentence/clause boundaries while keeping punctuation attached
  const rawParts = cleaned
    .split(/(?<=[.?!。！？,;，；—–\n])\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawParts.length <= 1) {
    const endsQ = /[?？]$/.test(cleaned);
    const endsExcl = /[!！]$/.test(cleaned);
    return [
      {
        text: cleaned,
        pauseMs: 0,
        pitchDelta: endsQ ? 0.06 : endsExcl ? 0.03 : 0,
        rateFactor: endsQ ? 0.98 : endsExcl ? 1.02 : 0.99,
      },
    ];
  }

  return rawParts.map((part, idx) => {
    const endsQ = /[?？]$/.test(part);
    const endsExcl = /[!！]$/.test(part);
    const endsSentence = /[.。]$/.test(part);
    const endsClause = /[,;，；—–]$/.test(part);

    let pauseMs = 150;
    if (endsQ || endsExcl) pauseMs = 420;
    else if (endsSentence) pauseMs = 340;
    else if (endsClause) pauseMs = 180;
    if (idx === rawParts.length - 1) pauseMs = 0;

    return {
      text: part,
      pauseMs,
      pitchDelta: endsQ ? 0.06 : endsExcl ? 0.03 : idx % 2 === 1 ? -0.015 : 0.01,
      rateFactor: endsQ ? 0.97 : endsExcl ? 1.03 : endsClause ? 0.98 : 1,
    };
  });
}

async function tryCloudTts(
  text: string,
  language: LanguageCode,
  voiceName: string,
  rate: number
): Promise<boolean> {
  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language, voice: voiceName, speed: rate }),
    });
    if (!res.ok) return false;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    activeAudioEl = audio;
    await new Promise<void>((resolve, reject) => {
      audio.onended = () => {
        URL.revokeObjectURL(url);
        resolve();
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Audio playback error'));
      };
      audio.play().catch(reject);
    });
    return true;
  } catch {
    return false;
  }
}

export async function speakText(
  text: string,
  options: SpeakOptions
): Promise<{ ok: boolean; message?: string }> {
  stopSpeaking();
  const session = speakSessionId;
  const expressive = options.voiceSettings?.expressive_mode ?? true;
  const baseRate = options.rate ?? options.voiceSettings?.default_rate ?? 0.96;

  options.onStart?.();

  // Optional Cloud Neural TTS if enabled in Settings and Worker has OPENAI_API_KEY
  if (options.voiceSettings?.cloud_tts_enabled) {
    const played = await tryCloudTts(
      text,
      options.language,
      options.voiceSettings.cloud_tts_voice || 'nova',
      baseRate
    );
    if (played) {
      if (session === speakSessionId) options.onEnd?.();
      return { ok: true };
    }
  }

  if (!isSpeechSupported()) {
    options.onEnd?.();
    return {
      ok: false,
      message: 'Trình duyệt hiện tại không hỗ trợ đọc âm thanh Web Speech API.',
    };
  }

  const preferredName =
    options.language === 'en'
      ? options.voiceSettings?.en_voice_name
      : options.voiceSettings?.zh_voice_name;
  const voice = pickBestVoice(options.language, preferredName);
  const chunks = buildProsodyChunks(text, expressive);

  if (chunks.length === 0) {
    options.onEnd?.();
    return { ok: true };
  }

  const playChunk = (index: number) => {
    if (session !== speakSessionId) return;
    if (index >= chunks.length) {
      options.onEnd?.();
      return;
    }

    const chunk = chunks[index];
    const utt = new SpeechSynthesisUtterance(chunk.text);
    utt.lang = options.language === 'en' ? 'en-US' : 'zh-CN';
    if (voice) utt.voice = voice;
    utt.rate = Math.max(0.6, Math.min(1.35, Number((baseRate * chunk.rateFactor).toFixed(2))));
    utt.pitch = Math.max(0.85, Math.min(1.2, Number((1.0 + chunk.pitchDelta).toFixed(2))));

    utt.onend = () => {
      if (session !== speakSessionId) return;
      if (chunk.pauseMs > 0) {
        pendingTimer = window.setTimeout(() => playChunk(index + 1), chunk.pauseMs);
      } else {
        playChunk(index + 1);
      }
    };
    utt.onerror = () => {
      if (session === speakSessionId) options.onEnd?.();
    };

    window.speechSynthesis.speak(utt);
  };

  playChunk(0);
  return { ok: true };
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as
    | (new () => SpeechRecognitionInstance)
    | null;
}

export function startSpeechRecognition(
  language: LanguageCode,
  onTranscript: (text: string) => void,
  onError: (msg: string) => void,
  onEnd?: () => void
): () => void {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    onError(
      'Trình duyệt không hỗ trợ nhận diện giọng nói trực tiếp. Bạn có thể gõ câu trả lời hoặc dùng phím Micro trên bàn phím iPhone.'
    );
    onEnd?.();
    return () => {};
  }

  try {
    const rec = new Ctor();
    rec.lang = language === 'en' ? 'en-US' : 'zh-CN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const text = e.results?.[0]?.[0]?.transcript ?? '';
      if (text) onTranscript(text);
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        onError(
          'Chưa cấp quyền Micro cho trình duyệt. Bạn có thể bật Micro hoặc dùng phím Micro trên bàn phím iPhone.'
        );
      } else if (e.error === 'no-speech') {
        onError('Chưa nghe thấy giọng nói. Hãy thử nói to và rõ hơn gần micro.');
      } else {
        onError(`Không thể thu âm (${e.error}). Bạn có thể gõ câu trả lời trực tiếp.`);
      }
    };
    rec.onend = () => onEnd?.();
    rec.start();
    return () => {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    };
  } catch {
    onError('Không thể khởi động Micro. Hãy thử gõ câu trả lời hoặc dùng Micro trên bàn phím.');
    onEnd?.();
    return () => {};
  }
}
