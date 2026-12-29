import React, { useEffect, useRef, useState } from 'react';
import { Send, Copy, Check, Square, Trash2, ArrowUpRight } from 'lucide-react';
import { MarkdownText } from './MarkdownText';
import { InterceptorMark } from './InterceptorMark';
import { apiUrl } from '../lib/api';
import type { ChatSession, TextMessage } from '../types';

interface TextWorkspaceProps {
  session: ChatSession;
  onUpdateMessages: (messages: TextMessage[]) => void;
  onClearSession: () => void;
}

const STARTER_PROMPTS = [
  'Explain quantum computing in simple terms',
  'Write a crisp daily study plan for learning Tamil',
  'Draft a short thank-you note to my brother Tharick',
  'Who created Interceptor?',
];

export function TextWorkspace({
  session,
  onUpdateMessages,
  onClearSession,
}: TextWorkspaceProps) {
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session.messages, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || isStreaming) return;

    setError(null);
    setInput('');

    const userMsg: TextMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: Date.now(),
    };
    const assistantId = `a-${Date.now() + 1}`;
    const assistantMsg: TextMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
    };

    const nextMessages = [...session.messages, userMsg];
    onUpdateMessages([...nextMessages, assistantMsg]);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch(apiUrl('/api/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to get a response.');
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('Streaming response unavailable.');

      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';

        for (const chunk of chunks) {
          const line = chunk.trim();
          if (!line.startsWith('data:')) continue;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr) continue;

          const payload = JSON.parse(payloadStr) as {
            type: 'delta' | 'done' | 'error';
            text?: string;
            error?: string;
          };

          if (payload.type === 'error') {
            throw new Error(payload.error || 'Streaming error occurred.');
          }
          if (payload.type === 'delta' && payload.text) {
            accumulated += payload.text;
            onUpdateMessages([
              ...nextMessages,
              { ...assistantMsg, content: accumulated },
            ]);
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        const msg = err instanceof Error ? err.message : 'Unable to reach Interceptor server.';
        setError(msg);
        onUpdateMessages(nextMessages);
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const handleCopy = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex items-center justify-between border-b border-neutral-200 dark:border-white/[0.08] px-6 py-3.5">
        <div>
          <h1 className="font-display text-base font-semibold text-neutral-900 dark:text-white">
            Text
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Fast answers, writing, reasoning, and Tamil or English chat
          </p>
        </div>
        {session.messages.length > 0 && (
          <button
            type="button"
            onClick={onClearSession}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-white/10 px-3 py-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear chat
          </button>
        )}
      </div>

      {/* Messages Viewport */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-3xl">
          {session.messages.length === 0 ? (
            <div className="flex min-h-[52vh] flex-col items-center justify-center text-center">
              <InterceptorMark className="h-11 w-11 mb-4" />
              <h2 className="font-display text-2xl font-semibold tracking-tight text-neutral-900 dark:text-white [text-wrap:balance]">
                Ask Interceptor anything
              </h2>
              <p className="mt-2 max-w-md text-sm text-neutral-500 dark:text-neutral-400">
                Write, brainstorm, summarize, or chat in English and Tamil. Built by Imraan.
              </p>

              <div className="mt-8 grid w-full max-w-xl grid-cols-1 gap-2.5 sm:grid-cols-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSend(prompt)}
                    className="group flex items-center justify-between gap-3 rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#12161e] px-4 py-3 text-left text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:border-blue-500/40 hover:bg-neutral-50 dark:hover:bg-[#171c26] transition-colors"
                  >
                    <span className="leading-snug">{prompt}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-neutral-400 group-hover:text-blue-500 transition-colors" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {session.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={
                    msg.role === 'user'
                      ? 'flex justify-end'
                      : 'flex items-start gap-3.5'
                  }
                >
                  {msg.role === 'assistant' && (
                    <InterceptorMark className="mt-0.5 h-6 w-6 shrink-0" />
                  )}
                  <div
                    className={
                      msg.role === 'user'
                        ? 'max-w-[82%] rounded-2xl bg-neutral-900 text-white dark:bg-blue-600 px-4 py-2.5 text-sm leading-relaxed'
                        : 'min-w-0 flex-1 text-neutral-800 dark:text-neutral-200'
                    }
                  >
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : msg.content ? (
                      <div>
                        <MarkdownText text={msg.content} />
                        <div className="mt-2 flex items-center gap-3 text-xs text-neutral-400">
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.content)}
                            className="inline-flex items-center gap-1 hover:text-neutral-700 dark:hover:text-neutral-200 transition-colors"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-500" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                Copy
                              </>
                            )}
                          </button>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {new Date(msg.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 py-1 text-xs text-neutral-400">
                        <span className="inline-block h-1.5 w-1.5 rounded-full bg-blue-500 animate-pulse" />
                        Thinking…
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div ref={endRef} />
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-300">
              {error}
            </div>
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-neutral-200 dark:border-white/[0.08] bg-white/70 dark:bg-[#0e1117]/80 px-4 py-4 sm:px-6 backdrop-blur-sm">
        <div className="mx-auto flex max-w-3xl items-end gap-2.5 rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#141922] p-2 shadow-sm focus-within:border-blue-500/60 transition-colors">
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Message Interceptor…"
            className="flex-1 resize-none bg-transparent px-3 py-2 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none max-h-40"
          />
          {isStreaming ? (
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-neutral-200 dark:bg-white/10 text-neutral-900 dark:text-white hover:bg-neutral-300 dark:hover:bg-white/20 transition-colors"
              aria-label="Stop generating"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={!input.trim()}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
