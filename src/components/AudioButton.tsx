import { Volume2, Square } from 'lucide-react';
import { useState } from 'react';
import type { LanguageCode, VoiceSettings } from '../types';
import { speakText, stopSpeaking } from '../lib/speech';

interface AudioButtonProps {
  text: string;
  language: LanguageCode;
  rate?: number;
  label?: string;
  slowOption?: boolean;
  voiceSettings?: Partial<VoiceSettings>;
  onWarning?: (msg: string) => void;
}

export function AudioButton({
  text,
  language,
  rate,
  label = 'Nghe',
  slowOption = false,
  voiceSettings,
  onWarning,
}: AudioButtonProps) {
  const [playing, setPlaying] = useState(false);

  const shortPreview = text.replace(/\s+/g, ' ').trim().slice(0, 42);

  const handlePlay = async (customRate?: number) => {
    if (playing) {
      stopSpeaking();
      setPlaying(false);
      return;
    }
    const res = await speakText(text, {
      language,
      rate: customRate ?? rate,
      voiceSettings,
      onStart: () => setPlaying(true),
      onEnd: () => setPlaying(false),
    });
    if (!res.ok && res.message) {
      onWarning?.(res.message);
    }
  };

  return (
    <span className="row-wrap" style={{ display: 'inline-flex', gap: 6 }}>
      <button
        type="button"
        className={`btn btn-sm ${playing ? 'btn-accent' : 'btn-soft'}`}
        aria-label={`${label}: ${shortPreview}`}
        onClick={() => handlePlay(rate)}
      >
        {playing ? <Square size={14} /> : <Volume2 size={15} />}
        <span>{playing ? 'Dừng' : label}</span>
      </button>
      {slowOption && !playing && (
        <button
          type="button"
          className="btn btn-sm btn-secondary"
          aria-label={`Nghe chậm 0.75x: ${shortPreview}`}
          onClick={() => handlePlay(0.75)}
        >
          Chậm 0.75x
        </button>
      )}
    </span>
  );
}
