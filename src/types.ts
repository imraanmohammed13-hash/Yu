export type AppMode = 'text' | 'photos' | 'videos' | 'voice';

export type VoiceCommand =
  | 'none'
  | 'open_text'
  | 'open_photos'
  | 'open_videos'
  | 'clear_chat'
  | 'show_creators'
  | 'toggle_theme';

export type TtsVoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export interface TextMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface PhotoAnalysisItem {
  id: string;
  prompt: string;
  answer: string;
  timestamp: number;
}

export interface PhotoSession {
  id: string;
  imageName: string;
  imageDataUrl: string;
  mimeType: string;
  analyses: PhotoAnalysisItem[];
  createdAt: number;
}

export interface VideoAnalysisItem {
  id: string;
  prompt: string;
  answer: string;
  timestamp: number;
}

export interface VideoSession {
  id: string;
  videoName: string;
  mimeType: string;
  durationSec?: number;
  sizeBytes: number;
  analyses: VideoAnalysisItem[];
  createdAt: number;
}

export interface VoiceMessage {
  id: string;
  role: 'user' | 'assistant';
  transcript: string;
  replyEnglish?: string;
  audioDataUrl?: string;
  audioError?: string;
  command?: VoiceCommand;
  isCreatorEasterEgg?: boolean;
  timestamp: number;
}

export interface VoiceSettings {
  voice: TtsVoiceName;
  autoSpeak: boolean;
  showTranslation: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: TextMessage[];
  updatedAt: number;
}
