import { useEffect, useState } from 'react';
import {
  MessageSquare,
  Image as ImageIcon,
  Film,
  Mic,
  Plus,
  Moon,
  Sun,
  Menu,
  X,
} from 'lucide-react';
import { InterceptorMark } from './components/InterceptorMark';
import { TextWorkspace } from './components/TextWorkspace';
import { PhotosWorkspace } from './components/PhotosWorkspace';
import { VideosWorkspace } from './components/VideosWorkspace';
import { TamilVoiceWorkspace } from './components/TamilVoiceWorkspace';
import { CreatorsModal } from './components/CreatorsModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useOnlineStatus } from './hooks/usePWAInstall';
import type {
  AppMode,
  ChatSession,
  PhotoSession,
  TextMessage,
  VideoSession,
  VoiceCommand,
  VoiceMessage,
  VoiceSettings,
} from './types';

const STORAGE_KEYS = {
  chats: 'interceptor_chats_v1',
  voiceMessages: 'interceptor_voice_messages_v1',
  voiceSettings: 'interceptor_voice_settings_v1',
  theme: 'interceptor_theme_v1',
};

function createEmptyChat(): ChatSession {
  return {
    id: `chat-${Date.now()}`,
    title: 'New chat',
    messages: [],
    updatedAt: Date.now(),
  };
}

const NAV_ITEMS: Array<{
  mode: AppMode;
  label: string;
  sublabel?: string;
  icon: typeof MessageSquare;
}> = [
  { mode: 'text', label: 'Text', icon: MessageSquare },
  { mode: 'photos', label: 'Photos', icon: ImageIcon },
  { mode: 'videos', label: 'Videos', icon: Film },
  { mode: 'voice', label: 'Voice Assistant', sublabel: 'தமிழ்', icon: Mic },
];

export default function App() {
  const [mode, setMode] = useState<AppMode>('voice');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isOnline = useOnlineStatus();
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.theme);
    return saved ? saved === 'dark' : true;
  });

  const [chats, setChats] = useState<ChatSession[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.chats);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatSession[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore parse errors
    }
    return [createEmptyChat()];
  });

  const [activeChatId, setActiveChatId] = useState<string>(() => chats[0]?.id || '');
  const [photoSession, setPhotoSession] = useState<PhotoSession | null>(null);
  const [videoSession, setVideoSession] = useState<VideoSession | null>(null);

  const [voiceMessages, setVoiceMessages] = useState<VoiceMessage[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.voiceMessages);
      if (raw) {
        const parsed = JSON.parse(raw) as VoiceMessage[];
        if (Array.isArray(parsed)) {
          // Strip cached audio dataURLs on reload to stay light in storage
          return parsed.map((m) => ({ ...m, audioDataUrl: undefined }));
        }
      }
    } catch {
      // Ignore parse errors
    }
    return [];
  });

  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.voiceSettings);
      if (raw) return JSON.parse(raw) as VoiceSettings;
    } catch {
      // Ignore parse errors
    }
    return {
      voice: 'Kore',
      autoSpeak: true,
      showTranslation: true,
    };
  });

  const [creatorsOpen, setCreatorsOpen] = useState(false);
  const [creatorsFromVoice, setCreatorsFromVoice] = useState(false);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(STORAGE_KEYS.theme, isDark ? 'dark' : 'light');
  }, [isDark]);

  // Persist chats
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.chats, JSON.stringify(chats.slice(0, 15)));
    } catch {
      // Ignore quota errors
    }
  }, [chats]);

  // Persist voice history (text only, no heavy base64 audio)
  useEffect(() => {
    try {
      const compact = voiceMessages
        .slice(-30)
        .map(({ audioDataUrl: _omit, ...rest }) => rest);
      localStorage.setItem(STORAGE_KEYS.voiceMessages, JSON.stringify(compact));
    } catch {
      // Ignore quota errors
    }
  }, [voiceMessages]);

  // Persist voice settings
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.voiceSettings, JSON.stringify(voiceSettings));
    } catch {
      // Ignore quota errors
    }
  }, [voiceSettings]);

  const activeChat = chats.find((c) => c.id === activeChatId) || chats[0];

  const handleUpdateChatMessages = (messages: TextMessage[]) => {
    setChats((prev) =>
      prev.map((chat) => {
        if (chat.id !== activeChat.id) return chat;
        const firstUser = messages.find((m) => m.role === 'user');
        const nextTitle = firstUser
          ? firstUser.content.slice(0, 36) + (firstUser.content.length > 36 ? '…' : '')
          : 'New chat';
        return {
          ...chat,
          title: nextTitle,
          messages,
          updatedAt: Date.now(),
        };
      })
    );
  };

  const handleNewChat = () => {
    const fresh = createEmptyChat();
    setChats((prev) => [fresh, ...prev].slice(0, 15));
    setActiveChatId(fresh.id);
    setMode('text');
    setMobileMenuOpen(false);
  };

  const handleClearActiveChat = () => {
    handleUpdateChatMessages([]);
  };

  const handleExecuteVoiceCommand = (command: VoiceCommand) => {
    if (command === 'open_text') setMode('text');
    else if (command === 'open_photos') setMode('photos');
    else if (command === 'open_videos') setMode('videos');
    else if (command === 'clear_chat') setVoiceMessages([]);
    else if (command === 'toggle_theme') setIsDark((d) => !d);
    else if (command === 'show_creators') {
      setCreatorsFromVoice(true);
      setCreatorsOpen(true);
    }
  };

  const openCreatorsModal = (fromVoice = false) => {
    setCreatorsFromVoice(fromVoice);
    setCreatorsOpen(true);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#f6f7f9] dark:bg-[#0b0d12] text-neutral-900 dark:text-[#f3f5f8]">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#0e1117] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 dark:border-white/[0.06]">
          <button
            type="button"
            onClick={() => {
              setMode('voice');
              setMobileMenuOpen(false);
            }}
            className="flex items-center gap-2.5 text-left"
          >
            <InterceptorMark className="h-7 w-7 shrink-0" />
            <span className="font-display text-base font-semibold tracking-tight text-neutral-900 dark:text-white">
              Interceptor
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation — Strictly the 4 requested modalities */}
        <nav className="p-3 space-y-1" aria-label="Primary workspaces">
          {NAV_ITEMS.map(({ mode: itemMode, label, sublabel, icon: Icon }) => {
            const active = mode === itemMode;
            return (
              <button
                key={itemMode}
                type="button"
                onClick={() => {
                  setMode(itemMode);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-neutral-100 dark:bg-white/[0.08] text-neutral-900 dark:text-white'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100/70 dark:hover:bg-white/[0.04] hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-blue-600 dark:text-blue-400' : ''
                    }`}
                  />
                  <span>{label}</span>
                </span>
                {sublabel && (
                  <span className="font-tamil text-[11px] font-normal text-neutral-400">
                    {sublabel}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Recent Text Chats */}
        <div className="flex-1 overflow-y-auto px-3 pt-4 pb-2 border-t border-neutral-100 dark:border-white/[0.05] mt-2">
          <div className="mb-2 flex items-center justify-between px-2">
            <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Chats
            </span>
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-white/[0.06] dark:hover:text-white transition-colors"
              title="New text chat"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </button>
          </div>
          <div className="space-y-0.5">
            {chats.map((chat) => {
              const isSelected = mode === 'text' && chat.id === activeChat.id;
              return (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => {
                    setActiveChatId(chat.id);
                    setMode('text');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full truncate rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                    isSelected
                      ? 'bg-neutral-100 dark:bg-white/[0.06] text-neutral-900 dark:text-white font-medium'
                      : 'text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100/70 dark:hover:bg-white/[0.04] hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  {chat.title}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer: Install button, theme toggle & quiet creator attribution (Easter Egg trigger) */}
        <div className="border-t border-neutral-200 dark:border-white/[0.06] p-3 space-y-2.5">
          <PWAInstallButton />
          <div className="flex items-center justify-between px-2">
            <button
              type="button"
              onClick={() => openCreatorsModal(false)}
              className="text-left text-xs text-neutral-500 dark:text-neutral-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
            >
              Imraan <span aria-hidden="true">·</span> Tharick
            </button>
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-white transition-colors"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Light mode' : 'Dark mode'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Mobile Top Bar */}
        <header className="flex items-center justify-between border-b border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#0e1117] px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-display text-sm font-semibold text-neutral-900 dark:text-white">
              Interceptor
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMode(mode === 'voice' ? 'text' : 'voice')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 whitespace-nowrap shrink-0"
          >
            {mode === 'voice' ? 'Text' : 'Tamil Voice'}
          </button>
        </header>

        <main className="min-h-0 flex-1 overflow-hidden">
          {mode === 'text' && (
            <TextWorkspace
              session={activeChat}
              onUpdateMessages={handleUpdateChatMessages}
              onClearSession={handleClearActiveChat}
            />
          )}
          {mode === 'photos' && (
            <PhotosWorkspace
              session={photoSession}
              onSetSession={setPhotoSession}
            />
          )}
          {mode === 'videos' && (
            <VideosWorkspace
              session={videoSession}
              onSetSession={setVideoSession}
            />
          )}
          {mode === 'voice' && (
            <TamilVoiceWorkspace
              messages={voiceMessages}
              onUpdateMessages={setVoiceMessages}
              onClearMessages={() => setVoiceMessages([])}
              settings={voiceSettings}
              onUpdateSettings={setVoiceSettings}
              onExecuteCommand={handleExecuteVoiceCommand}
              onOpenCreators={openCreatorsModal}
            />
          )}
        </main>
      </div>

      {/* Creators Easter Egg & Tamil Voice Commands Modal */}
      <CreatorsModal
        isOpen={creatorsOpen}
        onClose={() => setCreatorsOpen(false)}
        voice={voiceSettings.voice}
        triggeredByVoice={creatorsFromVoice}
      />

      {!isOnline && (
        <div className="fixed bottom-4 right-4 z-50 rounded-xl border border-amber-500/30 bg-amber-500/95 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
          You are offline — reconnect to send new AI requests.
        </div>
      )}
    </div>
  );
}
