import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Volume2,
  Send,
  SlidersHorizontal,
  Trash2,
  Loader2,
  Info,
  Sparkles,
} from 'lucide-react';
import { apiUrl } from '../lib/api';
import type {
  AppMode,
  TtsVoiceName,
  VoiceCommand,
  VoiceMessage,
  VoiceSettings,
} from '../types';

interface TamilVoiceWorkspaceProps {
  messages: VoiceMessage[];
  onUpdateMessages: (messages: VoiceMessage[]) => void;
  onClearMessages: () => void;
  settings: VoiceSettings;
  onUpdateSettings: (settings: VoiceSettings) => void;
  onExecuteCommand: (command: VoiceCommand) => void;
  onOpenCreators: (fromVoice?: boolean) => void;
}

const VOICE_OPTIONS: Array<{ id: TtsVoiceName; label: string }> = [
  { id: 'Kore', label: 'Kore' },
  { id: 'Zephyr', label: 'Zephyr' },
  { id: 'Puck', label: 'Puck' },
  { id: 'Charon', label: 'Charon' },
  { id: 'Fenrir', label: 'Fenrir' },
];

const QUICK_TAMIL_COMMANDS: Array<{ tamil: string; hint: string }> = [
  { tamil: 'வணக்கம் இன்டர்செப்டர்!', hint: 'Greet Interceptor' },
  { tamil: 'உன்னை உருவாக்கியது யார்?', hint: 'Meet the creators' },
  { tamil: 'இன்று என்ன தேதி மற்றும் நேரம்?', hint: 'Ask date & time' },
  { tamil: 'புகைப்படம் திற', hint: 'Open Photos' },
  { tamil: 'வீடியோ திற', hint: 'Open Videos' },
  { tamil: 'ஒரு சிறிய தமிழ் பழமொழி சொல்லு', hint: 'Tamil proverb' },
];

const BAR_COUNT = 20;

export function TamilVoiceWorkspace({
  messages,
  onUpdateMessages,
  onClearMessages,
  settings,
  onUpdateSettings,
  onExecuteCommand,
  onOpenCreators,
}: TamilVoiceWorkspaceProps) {
  const [phase, setPhase] = useState<'idle' | 'recording' | 'thinking' | 'speaking'>('idle');
  const [typedInput, setTypedInput] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [lastCommandNotice, setLastCommandNotice] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const barRefs = useRef<Array<HTMLDivElement | null>>([]);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, phase]);

  useEffect(() => {
    return () => {
      cleanupRecording();
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
        activeAudioRef.current = null;
      }
    };
  }, []);

  const cleanupRecording = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    barRefs.current.forEach((bar) => {
      if (bar) bar.style.transform = 'scaleY(0.18)';
    });
  };

  const playAudioUrl = async (url: string, msgId: string) => {
    try {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
      }
      const audio = new Audio(url);
      activeAudioRef.current = audio;
      setPlayingId(msgId);
      setPhase('speaking');

      audio.onended = () => {
        setPlayingId(null);
        setPhase((prev) => (prev === 'speaking' ? 'idle' : prev));
      };
      audio.onerror = () => {
        setPlayingId(null);
        setPhase((prev) => (prev === 'speaking' ? 'idle' : prev));
      };

      await audio.play();
    } catch {
      setPlayingId(null);
      setPhase('idle');
    }
  };

  const handleReplay = async (msg: VoiceMessage) => {
    if (msg.audioDataUrl) {
      await playAudioUrl(msg.audioDataUrl, msg.id);
      return;
    }
    setError(null);
    setPlayingId(msg.id);
    try {
      const res = await fetch(apiUrl('/api/voice/speak'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: msg.transcript, voice: settings.voice }),
      });
      const data = await res.json();
      if (!res.ok || !data.audioDataUrl) {
        throw new Error(data.error || 'Could not synthesize Tamil audio.');
      }
      await playAudioUrl(data.audioDataUrl, msg.id);
    } catch (err) {
      setPlayingId(null);
      setError(err instanceof Error ? err.message : 'Unable to replay audio.');
    }
  };

  const describeCommand = (command: VoiceCommand): string | null => {
    const map: Record<Exclude<VoiceCommand, 'none'>, string> = {
      open_text: 'Switching to Text…',
      open_photos: 'Opening Photos…',
      open_videos: 'Opening Videos…',
      clear_chat: 'Voice conversation cleared',
      toggle_theme: 'Theme updated',
      show_creators: 'Creator tribute unlocked · Imraan & Tharick',
    };
    return command === 'none' ? null : map[command];
  };

  const sendToTamilAssistant = async (payload: {
    audioBase64?: string;
    mimeType?: string;
    text?: string;
  }) => {
    setError(null);
    setPhase('thinking');
    setLastCommandNotice(null);

    try {
      const historyPayload = messages.slice(-8).map((m) => ({
        role: m.role,
        text: m.transcript,
      }));

      const res = await fetch(apiUrl('/api/voice/tamil'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          history: historyPayload,
          voice: settings.voice,
          autoSpeak: settings.autoSpeak,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Voice assistant request failed.');
      }

      const command: VoiceCommand = data.command || 'none';
      const userMsg: VoiceMessage = {
        id: `vu-${Date.now()}`,
        role: 'user',
        transcript: data.transcript,
        timestamp: Date.now(),
      };
      const assistantMsg: VoiceMessage = {
        id: `va-${Date.now() + 1}`,
        role: 'assistant',
        transcript: data.replyTamil,
        replyEnglish: data.replyEnglish,
        audioDataUrl: data.audioDataUrl,
        audioError: data.audioError,
        command,
        isCreatorEasterEgg: Boolean(data.isCreatorEasterEgg),
        timestamp: Date.now(),
      };

      if (command === 'clear_chat') {
        onClearMessages();
        setLastCommandNotice('Voice conversation cleared');
        setPhase('idle');
        return;
      }

      const updated = [...messages, userMsg, assistantMsg];
      onUpdateMessages(updated);

      const notice = describeCommand(command);
      if (notice) setLastCommandNotice(notice);

      if (data.audioDataUrl && settings.autoSpeak) {
        await playAudioUrl(data.audioDataUrl, assistantMsg.id);
      } else {
        setPhase('idle');
      }

      if (command === 'show_creators') {
        setTimeout(() => onOpenCreators(true), 400);
      } else if (command === 'open_text' || command === 'open_photos' || command === 'open_videos') {
        setTimeout(() => onExecuteCommand(command), 900);
      } else if (command === 'toggle_theme') {
        onExecuteCommand(command);
      }
    } catch (err) {
      setPhase('idle');
      setError(err instanceof Error ? err.message : 'Unable to reach Tamil voice assistant.');
    }
  };

  const startRecording = async () => {
    setError(null);
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      setPlayingId(null);
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone access is not supported in this browser. You can type Tamil commands below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      // Setup live waveform visualizer
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioContextCtor();
      audioCtxRef.current = audioCtx;
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const draw = () => {
        analyser.getByteFrequencyData(dataArray);
        for (let i = 0; i < BAR_COUNT; i += 1) {
          const bar = barRefs.current[i];
          if (!bar) continue;
          const idx = Math.floor((i / BAR_COUNT) * dataArray.length);
          const val = dataArray[idx] / 255;
          const scale = Math.max(0.16, Math.min(1, val * 1.15 + 0.1));
          bar.style.transform = `scaleY(${scale.toFixed(3)})`;
        }
        rafRef.current = requestAnimationFrame(draw);
      };
      draw();

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || preferredMime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        cleanupRecording();
        setRecordSeconds(0);

        if (blob.size < 800) {
          setPhase('idle');
          setError('Recording was too short. Hold or tap again and speak clearly in Tamil.');
          return;
        }

        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (dataUrl) {
            sendToTamilAssistant({ audioBase64: dataUrl, mimeType: finalMime });
          } else {
            setPhase('idle');
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
      setPhase('recording');
    } catch {
      cleanupRecording();
      setPhase('idle');
      setError('Microphone permission denied. Allow mic access or type in Tamil below.');
    }
  };

  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      cleanupRecording();
      setPhase('idle');
    }
  };

  const handleToggleMic = () => {
    if (phase === 'recording') {
      stopRecording();
    } else if (phase === 'idle' || phase === 'speaking') {
      startRecording();
    }
  };

  const handleTypedSubmit = (overrideText?: string) => {
    const text = (overrideText ?? typedInput).trim();
    if (!text || phase === 'thinking' || phase === 'recording') return;
    setTypedInput('');
    sendToTamilAssistant({ text });
  };

  const formatTimer = (sec: number) =>
    `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  const statusLabel =
    phase === 'recording'
      ? `கேட்டுக்கொண்டிருக்கிறேன்… · ${formatTimer(recordSeconds)}`
      : phase === 'thinking'
        ? 'சிந்திக்கிறேன்…'
        : phase === 'speaking'
          ? 'பேசுகிறேன்…'
          : 'தமிழில் பேச மைக்கை அழுத்தவும்';

  const statusSubLabel =
    phase === 'recording'
      ? 'Tap stop when finished speaking'
      : phase === 'thinking'
        ? 'Transcribing & preparing Tamil reply'
        : phase === 'speaking'
          ? 'Playing Tamil voice response'
          : 'Tap mic to speak Tamil, Tanglish, or voice commands';

  const modeHint = (cmd?: VoiceCommand): AppMode | null => {
    if (cmd === 'open_text') return 'text';
    if (cmd === 'open_photos') return 'photos';
    if (cmd === 'open_videos') return 'videos';
    return null;
  };

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex items-center justify-between border-b border-neutral-200 dark:border-white/[0.08] px-6 py-3.5">
        <div>
          <h1 className="font-display text-base font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
            <span>Tamil Voice Assistant</span>
            <span className="font-tamil text-xs font-normal text-neutral-500 dark:text-neutral-400">
              தமிழ் குரல் உதவியாளர்
            </span>
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Speak naturally in Tamil or issue voice commands to control Interceptor
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showSettings
                ? 'border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                : 'border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/[0.06]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Settings
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearMessages}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-white/10 px-3 py-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Voice Settings */}
      {showSettings && (
        <div className="border-b border-neutral-200 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#10141c] px-6 py-4">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Voice
                </label>
                <div className="flex items-center gap-1 rounded-lg bg-neutral-200/70 dark:bg-white/[0.06] p-0.5">
                  {VOICE_OPTIONS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, voice: v.id })}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        settings.voice === v.id
                          ? 'bg-white dark:bg-[#1b2230] text-neutral-900 dark:text-white shadow-sm'
                          : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300">
                <input
                  type="checkbox"
                  checked={settings.autoSpeak}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, autoSpeak: e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded accent-blue-600"
                />
                Auto-speak Tamil reply
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300">
                <input
                  type="checkbox"
                  checked={settings.showTranslation}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, showTranslation: e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded accent-blue-600"
                />
                Show English translation
              </label>
            </div>

            <button
              type="button"
              onClick={() => onOpenCreators(false)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
            >
              <Info className="h-3.5 w-3.5" />
              Creators & Commands (Imraan · Tharick)
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          {/* Interactive Voice Stage */}
          <div className="flex flex-col items-center rounded-2xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#12161e] px-6 py-7 text-center">
            <button
              type="button"
              onClick={handleToggleMic}
              disabled={phase === 'thinking'}
              aria-label={phase === 'recording' ? 'Stop recording' : 'Start speaking in Tamil'}
              className={`relative flex h-20 w-20 items-center justify-center rounded-full transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#12161e] ${
                phase === 'recording'
                  ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
                  : phase === 'thinking'
                    ? 'bg-neutral-200 dark:bg-white/10 text-neutral-500 cursor-wait'
                    : 'bg-blue-600 text-white shadow-lg shadow-blue-600/25 hover:bg-blue-500'
              }`}
            >
              {phase === 'recording' ? (
                <Square className="h-6 w-6 fill-current" />
              ) : phase === 'thinking' ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : (
                <Mic className="h-7 w-7" />
              )}
            </button>

            {/* Live Audio Waveform */}
            <div className="mt-5 flex h-8 items-center justify-center gap-1" aria-hidden="true">
              {Array.from({ length: BAR_COUNT }).map((_, i) => (
                <div
                  key={i}
                  ref={(el) => {
                    barRefs.current[i] = el;
                  }}
                  style={{ transform: 'scaleY(0.18)' }}
                  className={`h-full w-1 origin-center rounded-full transition-colors ${
                    phase === 'recording'
                      ? 'bg-red-500'
                      : phase === 'speaking'
                        ? 'bg-blue-500 animate-pulse'
                        : 'bg-neutral-300 dark:bg-white/15'
                  }`}
                />
              ))}
            </div>

            <p className="mt-3 font-tamil text-sm font-semibold text-neutral-900 dark:text-white">
              {statusLabel}
            </p>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              {statusSubLabel}
            </p>

            {lastCommandNotice && (
              <p className="mt-3 text-xs font-medium text-blue-600 dark:text-blue-400">
                {lastCommandNotice}
              </p>
            )}

            {error && (
              <p className="mt-3 max-w-md text-xs text-red-600 dark:text-red-400">{error}</p>
            )}
          </div>

          {/* Starter Tamil Commands (shown when thread empty) */}
          {messages.length === 0 && (
            <div>
              <p className="mb-2.5 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Quick Tamil commands to try
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {QUICK_TAMIL_COMMANDS.map((item) => (
                  <button
                    key={item.tamil}
                    type="button"
                    disabled={phase === 'thinking' || phase === 'recording'}
                    onClick={() => handleTypedSubmit(item.tamil)}
                    className="flex flex-col items-start rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#12161e] px-4 py-3 text-left hover:border-blue-500/40 hover:bg-neutral-50 dark:hover:bg-[#171c26] disabled:opacity-50 transition-colors"
                  >
                    <span className="font-tamil text-sm font-medium text-neutral-900 dark:text-white">
                      {item.tamil}
                    </span>
                    <span className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                      {item.hint}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Voice Conversation Thread */}
          {messages.length > 0 && (
            <div className="space-y-4">
              {messages.map((msg) => {
                const targetMode = modeHint(msg.command);
                return (
                  <div
                    key={msg.id}
                    className={
                      msg.role === 'user' ? 'flex justify-end' : 'flex flex-col items-start'
                    }
                  >
                    <div
                      className={
                        msg.role === 'user'
                          ? 'max-w-[82%] rounded-2xl bg-neutral-900 text-white dark:bg-blue-600 px-4 py-2.5'
                          : 'w-full max-w-[92%] rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#12161e] px-5 py-4'
                      }
                    >
                      <p
                        className={`font-tamil text-sm leading-relaxed ${
                          msg.role === 'user'
                            ? 'text-white'
                            : 'text-neutral-900 dark:text-neutral-100'
                        }`}
                      >
                        {msg.transcript}
                      </p>

                      {msg.role === 'assistant' &&
                        settings.showTranslation &&
                        msg.replyEnglish && (
                          <p className="mt-1.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                            {msg.replyEnglish}
                          </p>
                        )}

                      {/* Creators Easter Egg Highlight */}
                      {msg.role === 'assistant' && msg.isCreatorEasterEgg && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-500/20 bg-blue-500/5 dark:bg-blue-500/10 px-3.5 py-2.5">
                          <div className="flex items-center gap-2 text-xs text-blue-700 dark:text-blue-300">
                            <Sparkles className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              Creator: <strong>Imraan</strong> · Brother:{' '}
                              <strong>Tharick</strong>
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenCreators(true)}
                            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                          >
                            View tribute
                          </button>
                        </div>
                      )}

                      {msg.role === 'assistant' && (
                        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-neutral-400">
                          <button
                            type="button"
                            onClick={() => handleReplay(msg)}
                            disabled={playingId === msg.id}
                            className="inline-flex items-center gap-1.5 font-medium text-neutral-600 dark:text-neutral-300 hover:text-blue-600 dark:hover:text-blue-400 disabled:opacity-60 transition-colors"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                            {playingId === msg.id ? 'Playing…' : 'Listen'}
                          </button>

                          {targetMode && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => onExecuteCommand(msg.command!)}
                                className="font-medium text-blue-600 dark:text-blue-400 hover:underline"
                              >
                                Open {targetMode}
                              </button>
                            </>
                          )}

                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {new Date(msg.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>

                          {msg.audioError && (
                            <span className="text-amber-600 dark:text-amber-400">
                              {msg.audioError}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>
          )}
        </div>
      </div>

      {/* Typed Tamil / Tanglish fallback input */}
      <div className="border-t border-neutral-200 dark:border-white/[0.08] bg-white/70 dark:bg-[#0e1117]/80 px-4 py-4 sm:px-6 backdrop-blur-sm">
        <div className="mx-auto flex max-w-3xl items-center gap-2.5 rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#141922] p-2 shadow-sm focus-within:border-blue-500/60 transition-colors">
          <input
            type="text"
            value={typedInput}
            onChange={(e) => setTypedInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleTypedSubmit();
              }
            }}
            placeholder="தமிழில் அல்லது Tanglish-ல் தட்டச்சு செய்க…"
            className="flex-1 bg-transparent px-3 py-2 font-tamil text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => handleTypedSubmit()}
            disabled={!typedInput.trim() || phase === 'thinking' || phase === 'recording'}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40 transition-colors"
            aria-label="Send Tamil command"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
