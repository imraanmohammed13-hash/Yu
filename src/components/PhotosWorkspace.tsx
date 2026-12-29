import React, { useRef, useState } from 'react';
import { Upload, Image as ImageIcon, Send, Trash2, Loader2 } from 'lucide-react';
import { MarkdownText } from './MarkdownText';
import { apiUrl } from '../lib/api';
import type { PhotoSession } from '../types';

interface PhotosWorkspaceProps {
  session: PhotoSession | null;
  onSetSession: (session: PhotoSession | null) => void;
}

const QUICK_PHOTO_PROMPTS = [
  'Describe this photo in detail',
  'Read and transcribe all visible text',
  'Identify key objects and colors',
  'Explain this image in Tamil',
];

export function PhotosWorkspace({ session, onSetSession }: PhotosWorkspaceProps) {
  const [prompt, setPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadFile = (file: File) => {
    setError(null);
    if (!file.type.startsWith('image/')) {
      setError('Please choose a valid image file (JPEG, PNG, WebP, or GIF).');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('Image must be smaller than 12 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      onSetSession({
        id: `photo-${Date.now()}`,
        imageName: file.name,
        imageDataUrl: dataUrl,
        mimeType: file.type || 'image/jpeg',
        analyses: [],
        createdAt: Date.now(),
      });
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) loadFile(file);
  };

  const handleAnalyze = async (overridePrompt?: string) => {
    if (!session || isLoading) return;
    const text = (overridePrompt ?? prompt).trim() || 'Describe this photo in detail.';
    setError(null);
    setPrompt('');
    setIsLoading(true);

    try {
      const res = await fetch(apiUrl('/api/photos/analyze'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: session.imageDataUrl,
          mimeType: session.mimeType,
          prompt: text,
          previousAnalyses: session.analyses.map((a) => ({
            prompt: a.prompt,
            answer: a.answer,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Photo analysis failed.');
      }

      onSetSession({
        ...session,
        analyses: [
          ...session.analyses,
          {
            id: `pa-${Date.now()}`,
            prompt: text,
            answer: data.answer,
            timestamp: Date.now(),
          },
        ],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze photo.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-neutral-200 dark:border-white/[0.08] px-6 py-3.5">
        <div>
          <h1 className="font-display text-base font-semibold text-neutral-900 dark:text-white">
            Photos
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Upload any photo to inspect details, read text, or ask questions
          </p>
        </div>
        {session && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-neutral-200 dark:border-white/10 px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
            >
              Replace photo
            </button>
            <button
              type="button"
              onClick={() => onSetSession(null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-white/10 px-3 py-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </button>
          </div>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) loadFile(file);
          e.target.value = '';
        }}
      />

      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-5xl h-full">
          {!session ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`flex min-h-[58vh] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed p-10 text-center transition-colors ${
                isDragging
                  ? 'border-blue-500 bg-blue-500/5'
                  : 'border-neutral-300 dark:border-white/15 bg-white dark:bg-[#12161e] hover:border-blue-500/50'
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-100 dark:bg-white/[0.06] text-neutral-700 dark:text-neutral-200 mb-4">
                <Upload className="h-5 w-5" />
              </div>
              <h2 className="font-display text-lg font-semibold text-neutral-900 dark:text-white">
                Drop a photo here or click to upload
              </h2>
              <p className="mt-1.5 max-w-sm text-xs text-neutral-500 dark:text-neutral-400">
                Supports JPEG, PNG, WebP, and GIF up to 12 MB. Ask Interceptor to describe scenes,
                read text, or explain details in English or Tamil.
              </p>
              {error && (
                <p className="mt-4 text-xs text-red-500 dark:text-red-400">{error}</p>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              {/* Photo preview column */}
              <div className="lg:col-span-5 lg:sticky lg:top-0">
                <div className="overflow-hidden rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#12161e]">
                  <div className="flex items-center justify-center bg-neutral-100 dark:bg-[#090b0f] p-2">
                    <img
                      src={session.imageDataUrl}
                      alt={session.imageName}
                      className="max-h-[420px] w-full rounded-lg object-contain"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-neutral-200 dark:border-white/[0.08] px-4 py-2.5 text-xs text-neutral-500 dark:text-neutral-400">
                    <span className="truncate flex items-center gap-1.5">
                      <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                      {session.imageName}
                    </span>
                    <span className="font-mono shrink-0">
                      {session.mimeType.replace('image/', '').toUpperCase()}
                    </span>
                  </div>
                </div>

                {/* Quick prompts */}
                <div className="mt-3 flex flex-wrap gap-2">
                  {QUICK_PHOTO_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={isLoading}
                      onClick={() => handleAnalyze(q)}
                      className="rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#12161e] px-3 py-1.5 text-xs text-neutral-700 dark:text-neutral-300 hover:border-blue-500/40 hover:text-blue-600 dark:hover:text-blue-400 disabled:opacity-50 transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Analysis thread column */}
              <div className="lg:col-span-7 flex flex-col space-y-4">
                {session.analyses.length === 0 && !isLoading ? (
                  <div className="rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#12161e] p-6 text-center">
                    <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                      Ready to inspect this photo
                    </p>
                    <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                      Pick a quick action on the left or ask any question below.
                    </p>
                  </div>
                ) : (
                  session.analyses.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#12161e] p-5"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-neutral-100 dark:border-white/[0.06]">
                        <span className="text-xs font-semibold text-neutral-900 dark:text-white">
                          {item.prompt}
                        </span>
                        <span className="font-mono text-[11px] text-neutral-400 tabular-nums shrink-0">
                          {new Date(item.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <MarkdownText
                        text={item.answer}
                        className="text-neutral-700 dark:text-neutral-300"
                      />
                    </div>
                  ))
                )}

                {isLoading && (
                  <div className="flex items-center gap-2.5 rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#12161e] px-5 py-4 text-xs text-neutral-500 dark:text-neutral-400">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                    Analyzing photo…
                  </div>
                )}

                {error && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-300">
                    {error}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {session && (
        <div className="border-t border-neutral-200 dark:border-white/[0.08] bg-white/70 dark:bg-[#0e1117]/80 px-4 py-4 sm:px-6 backdrop-blur-sm">
          <div className="mx-auto flex max-w-5xl items-center gap-2.5 rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#141922] p-2 shadow-sm focus-within:border-blue-500/60 transition-colors">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAnalyze();
                }
              }}
              placeholder="Ask anything about this photo…"
              className="flex-1 bg-transparent px-3 py-2 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleAnalyze()}
              disabled={isLoading}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40 transition-colors"
              aria-label="Analyze photo"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
