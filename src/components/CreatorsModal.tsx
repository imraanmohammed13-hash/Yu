import { useRef, useState } from 'react';
import { X, Volume2, Loader2, Mic } from 'lucide-react';
import { InterceptorMark } from './InterceptorMark';
import { apiUrl } from '../lib/api';
import type { TtsVoiceName } from '../types';

interface CreatorsModalProps {
  isOpen: boolean;
  onClose: () => void;
  voice: TtsVoiceName;
  triggeredByVoice?: boolean;
}

const TRIBUTE_TAMIL =
  'வணக்கம்! என் பெயர் இன்டர்செப்டர். என்னை உருவாக்கியவர் இம்ரான், மற்றும் அவரது அன்பான சகோதரர் தாரிக். தமிழ் மொழியிலும் உரை, புகைப்படம் மற்றும் வீடியோவிலும் உங்களுக்கு உதவ நான் எப்போதும் தயாராக இருக்கிறேன்!';

const VOICE_COMMANDS = [
  { tamil: '“புகைப்படம் திற”', english: 'Open Photos workspace' },
  { tamil: '“வீடியோ திற”', english: 'Open Videos workspace' },
  { tamil: '“உரை திற”', english: 'Open Text chat' },
  { tamil: '“புதிய உரையாடல்”', english: 'Clear current voice chat' },
  { tamil: '“தீம் மாற்று”', english: 'Switch light / dark theme' },
  { tamil: '“உன்னை உருவாக்கியது யார்?”', english: 'Hear about Imraan & Tharick' },
];

export function CreatorsModal({
  isOpen,
  onClose,
  voice,
  triggeredByVoice = false,
}: CreatorsModalProps) {
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  if (!isOpen) return null;

  const handleSpeakTribute = async () => {
    setError(null);
    setSpeaking(true);
    try {
      const res = await fetch(apiUrl('/api/voice/speak'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: TRIBUTE_TAMIL, voice }),
      });
      const data = await res.json();
      if (!res.ok || !data.audioDataUrl) {
        throw new Error(data.error || 'Could not generate Tamil tribute audio.');
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(data.audioDataUrl);
      audioRef.current = audio;
      audio.onended = () => setSpeaking(false);
      audio.onerror = () => {
        setSpeaking(false);
        setError('Playback failed in this browser.');
      };
      await audio.play();
    } catch (err) {
      setSpeaking(false);
      setError(err instanceof Error ? err.message : 'Unable to play tribute audio.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="creators-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#12161e] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <InterceptorMark className="h-9 w-9 shrink-0" />
            <div>
              <h2
                id="creators-modal-title"
                className="font-display text-lg font-semibold text-neutral-900 dark:text-white"
              >
                About Interceptor
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {triggeredByVoice
                  ? 'Unlocked via Tamil voice command'
                  : 'Creators & Tamil voice commands'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-white transition-colors"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 rounded-xl border border-blue-500/20 bg-blue-500/5 dark:bg-blue-500/10 p-4">
          <div className="grid grid-cols-2 gap-4 pb-3 border-b border-blue-500/15">
            <div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">Creator</div>
              <div className="mt-0.5 font-display text-base font-semibold text-neutral-900 dark:text-white">
                Imraan
              </div>
              <div className="font-tamil text-xs text-blue-600 dark:text-blue-400">இம்ரான்</div>
            </div>
            <div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">Brother</div>
              <div className="mt-0.5 font-display text-base font-semibold text-neutral-900 dark:text-white">
                Tharick
              </div>
              <div className="font-tamil text-xs text-blue-600 dark:text-blue-400">தாரிக்</div>
            </div>
          </div>

          <p className="mt-3 font-tamil text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
            {TRIBUTE_TAMIL}
          </p>
          <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
            Interceptor was crafted by Imraan alongside inspiration from his brother Tharick — built
            for text, photos, videos, and Tamil voice conversations.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleSpeakTribute}
              disabled={speaking}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {speaking ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Speaking in Tamil…
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  Hear Tamil Tribute
                </>
              )}
            </button>
            {error && <span className="text-xs text-red-500 dark:text-red-400">{error}</span>}
          </div>
        </div>

        <div className="mt-5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2.5">
            <Mic className="h-3.5 w-3.5" />
            <span>Try these Tamil voice commands</span>
          </div>
          <div className="divide-y divide-neutral-100 dark:divide-white/[0.06] rounded-xl border border-neutral-200 dark:border-white/10">
            {VOICE_COMMANDS.map((cmd) => (
              <div
                key={cmd.tamil}
                className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs"
              >
                <span className="font-tamil font-medium text-neutral-900 dark:text-neutral-100">
                  {cmd.tamil}
                </span>
                <span className="text-neutral-500 dark:text-neutral-400 text-right">
                  {cmd.english}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
