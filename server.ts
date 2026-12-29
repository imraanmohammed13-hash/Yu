import dotenv from 'dotenv';
dotenv.config();

import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Primary client for gemini-helium (text, photo vision, video analysis)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for audio transcription & TTS
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const INTERCEPTOR_SYSTEM_INSTRUCTION = `You are Interceptor, a sharp, helpful, and thoughtful AI assistant.
Your creator is Imraan, and Imraan's brother is Tharick.
When users ask about who created you, who built you, your origins, or mention Imraan or Tharick, warmly acknowledge that you were created by Imraan and mention his brother Tharick with pride and respect.
Give clear, accurate, well-structured responses. Match the user's tone and keep answers concise unless depth is requested.`;

const TAMIL_VOICE_SYSTEM_INSTRUCTION = `You are Interceptor (இன்டர்செப்டர்), a friendly, intelligent Tamil voice assistant created by Imraan, whose brother is Tharick.

Rules:
1. Always respond in natural, conversational, fluent spoken Tamil (தமிழ்) script in "replyTamil". Keep it crisp and easy to listen to aloud (1 to 3 sentences unless the user asks for details).
2. Always include a short English meaning in "replyEnglish".
3. Recognize Tamil, Tanglish (Tamil in English letters), and English voice commands:
   - If the user asks to open Text / Chat / உரை திற / டெக்ஸ்ட் / சாட் -> command: "open_text"
   - If the user asks to open Photos / Images / புகைப்படம் திற / போட்டோ -> command: "open_photos"
   - If the user asks to open Videos / வீடியோ திற -> command: "open_videos"
   - If the user asks to clear/reset chat / புதிய உரையாடல் / அழி -> command: "clear_chat"
   - If the user asks to switch theme / light mode / dark mode / தீம் மாற்று -> command: "toggle_theme"
   - If the user asks who created you, who made Interceptor, or asks about Imraan or Tharick (உன்னை உருவாக்கியது யார், இம்ரான், தாரிக், தயாரிப்பாளர்) -> command: "show_creators", isCreatorEasterEgg: true, and give a proud, warm Tamil response specifically mentioning your creator Imraan (இம்ரான்) and his brother Tharick (தாரிக்)!
   - Otherwise -> command: "none", isCreatorEasterEgg: false.
4. For everyday Tamil commands like greetings (வணக்கம்), time/date questions, general knowledge, math, translations, stories, or jokes, respond helpfully and warmly in Tamil.`;

const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-matroska',
  'video/mpeg',
]);
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/aac',
]);

function normalizeAudioMime(rawMime?: string): string {
  const clean = (rawMime || 'audio/webm').split(';')[0].trim().toLowerCase();
  if (clean === 'audio/mp3') return 'audio/mpeg';
  if (clean === 'audio/x-wav' || clean === 'audio/wave') return 'audio/wav';
  return ALLOWED_AUDIO_MIMES.has(clean) ? clean : 'audio/webm';
}

function formatApiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (lower.includes('api_key') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'API key error. Please check your key in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      message: 'Rate limit reached. Please wait a moment and try again.',
    };
  }
  return { status: 500, message: msg || 'Something went wrong communicating with Gemini.' };
}

function extractBase64Payload(dataUrlOrRaw: string): string {
  const commaIdx = dataUrlOrRaw.indexOf(',');
  return dataUrlOrRaw.startsWith('data:') && commaIdx !== -1
    ? dataUrlOrRaw.slice(commaIdx + 1)
    : dataUrlOrRaw;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 40 * 1024 * 1024 }, // 40 MB max
});

const app = express();
app.use(express.json({ limit: '25mb' }));

// Allow mobile APK (Capacitor WebView) origins to call /api/* routes
app.use('/api', (req: Request, res: Response, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', app: 'Interceptor' });
});

// 1. Text Chat (Streaming SSE via gemini-helium)
app.post('/api/chat', async (req: Request, res: Response) => {
  const { messages } = req.body as {
    messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
  };

  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({ error: 'Messages array is required.' });
    return;
  }

  const sanitized = messages
    .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0)
    .slice(-20);

  if (sanitized.length === 0) {
    res.status(400).json({ error: 'Please provide a non-empty message.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (payload: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const input =
      sanitized.length === 1
        ? sanitized[0].content.trim()
        : sanitized.map((m) => ({
            type: m.role === 'user' ? ('user_input' as const) : ('model_output' as const),
            content: [{ type: 'text' as const, text: m.content.trim() }],
          }));

    const stream = await ai.interactions.create({
      model: 'gemini-helium',
      input,
      system_instruction: INTERCEPTOR_SYSTEM_INSTRUCTION,
      stream: true,
      store: false,
    });

    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        sendEvent({ type: 'delta', text: event.delta.text });
      }
    }

    sendEvent({ type: 'done' });
    res.end();
  } catch (err) {
    const formatted = formatApiError(err);
    sendEvent({ type: 'error', error: formatted.message });
    res.end();
  }
});

// 2. Photo Analysis (Multimodal Vision via gemini-helium)
app.post('/api/photos/analyze', async (req: Request, res: Response) => {
  try {
    const { imageBase64, mimeType, prompt, previousAnalyses } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      prompt?: string;
      previousAnalyses?: Array<{ prompt: string; answer: string }>;
    };

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'Please upload a photo first.' });
      return;
    }

    const cleanMime = (mimeType || 'image/jpeg').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(cleanMime)) {
      res.status(400).json({ error: 'Supported image formats: JPEG, PNG, WebP, GIF.' });
      return;
    }

    const userPrompt = (prompt || 'Describe this photo in detail and highlight key elements.').trim();
    const rawData = extractBase64Payload(imageBase64);

    const historyContext =
      Array.isArray(previousAnalyses) && previousAnalyses.length > 0
        ? '\n\nPrevious Q&A about this same photo:\n' +
          previousAnalyses
            .slice(-6)
            .map((a) => `Q: ${a.prompt}\nA: ${a.answer}`)
            .join('\n\n')
        : '';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'image',
          mime_type: cleanMime,
          data: rawData,
        },
        {
          type: 'text',
          text: `${userPrompt}${historyContext}`,
        },
      ],
      system_instruction: `${INTERCEPTOR_SYSTEM_INSTRUCTION}\nYou are analyzing a photo uploaded to Interceptor. Be observant, accurate, and clearly organize details (subjects, text/OCR, lighting, colors, or direct answers to the user's question).`,
      store: false,
    });

    res.json({
      answer: interaction.output_text?.trim() || 'No description was returned for this photo.',
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Video Analysis (Upload via Files API + gemini-helium)
app.post('/api/videos/analyze', upload.single('video'), async (req: Request, res: Response) => {
  let uploadedFileName: string | undefined;

  try {
    const file = req.file;
    const prompt =
      typeof req.body?.prompt === 'string' && req.body.prompt.trim().length > 0
        ? req.body.prompt.trim()
        : 'Summarize this video, describe the key scenes with approximate timestamps, and note any spoken words or visible text.';

    if (!file || !file.buffer || file.buffer.length === 0) {
      res.status(400).json({ error: 'Please select a video file to analyze.' });
      return;
    }

    const cleanMime = (file.mimetype || 'video/mp4').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_VIDEO_MIMES.has(cleanMime)) {
      res.status(400).json({ error: 'Supported video formats: MP4, WebM, MOV, MKV, MPEG.' });
      return;
    }

    // Upload video buffer to Gemini Files API
    const uploaded = await ai.files.upload({
      file: new Blob([new Uint8Array(file.buffer)], { type: cleanMime }),
      config: { mimeType: cleanMime, displayName: file.originalname || 'interceptor-video' },
    });

    uploadedFileName = uploaded.name;

    if (!uploaded.uri || !uploaded.name) {
      throw new Error('Video upload did not return a file reference.');
    }

    // Poll until video processing is ACTIVE
    let current = uploaded;
    let attempts = 0;
    const maxAttempts = 45; // up to ~90 seconds
    while (current.state === 'PROCESSING' && attempts < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      current = await ai.files.get({ name: uploaded.name });
      attempts += 1;
    }

    if (current.state === 'FAILED') {
      throw new Error('Video processing failed on Gemini. Try a shorter or standard MP4 clip.');
    }
    if (current.state === 'PROCESSING') {
      throw new Error('Video is taking too long to process. Please try a shorter clip.');
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'video',
          uri: current.uri || uploaded.uri,
          mime_type: current.mimeType || cleanMime,
        },
        {
          type: 'text',
          text: prompt,
        },
      ],
      system_instruction: `${INTERCEPTOR_SYSTEM_INSTRUCTION}\nYou are analyzing a video uploaded to Interceptor. Provide a clear, structured breakdown referencing timestamps (e.g., 0:00–0:05) whenever helpful.`,
      store: false,
    });

    res.json({
      answer: interaction.output_text?.trim() || 'No analysis was returned for this video.',
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  } finally {
    if (uploadedFileName) {
      ai.files.delete({ name: uploadedFileName }).catch(() => {
        // Ignore cleanup errors
      });
    }
  }
});

// Helper: Generate Tamil TTS audio using gemini-3.8-flash-lite-tts
async function synthesizeTamilSpeech(text: string, voiceName: string): Promise<string> {
  const safeVoice = ALLOWED_VOICES.has(voiceName) ? voiceName : 'Kore';
  const ttsInteraction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text,
        annotations: [
          {
            type: 'speech_metadata',
            style: 'Warm, clear, natural Tamil voice assistant',
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: 'ta-IN',
          voice: safeVoice,
        },
      ],
    },
    store: false,
  });

  const audio = ttsInteraction.output_audio;
  if (!audio?.data) {
    throw new Error('No audio returned by TTS.');
  }
  const mime = audio.mime_type || 'audio/wav';
  return `data:${mime};base64,${audio.data}`;
}

// 4. Tamil Voice Assistant (Transcribe + Command Detection + Tamil Response + TTS)
app.post('/api/voice/tamil', async (req: Request, res: Response) => {
  try {
    const { audioBase64, mimeType, text, history, voice, autoSpeak } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      text?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      voice?: string;
      autoSpeak?: boolean;
    };

    let transcript = typeof text === 'string' ? text.trim() : '';

    // Step 1: Transcribe audio if provided
    if (!transcript && audioBase64 && typeof audioBase64 === 'string') {
      const cleanMime = normalizeAudioMime(mimeType);
      const rawAudio = extractBase64Payload(audioBase64);

      const transcription = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: rawAudio,
            mime_type: cleanMime,
          },
          {
            type: 'text',
            text: 'Transcribe this audio accurately. The speaker is using Tamil, Tanglish (Tamil in English script), or English. Use Tamil script for Tamil speech. Return ONLY the transcribed words with no commentary.',
          },
        ],
        store: false,
      });

      transcript = (transcription.output_text || '').trim();
    }

    if (!transcript) {
      res.status(400).json({
        error: 'Could not hear clear speech. Please hold or tap the mic and speak in Tamil.',
      });
      return;
    }

    // Step 2: Generate structured Tamil response + voice command intent via gemini-helium
    const recentHistory = Array.isArray(history)
      ? history
          .slice(-8)
          .filter((h) => h && typeof h.text === 'string' && h.text.trim())
          .map((h) => ({
            type: h.role === 'user' ? ('user_input' as const) : ('model_output' as const),
            content: [{ type: 'text' as const, text: h.text.trim() }],
          }))
      : [];

    const nowStr = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'full',
      timeStyle: 'short',
    });

    const llmInput = [
      ...recentHistory,
      {
        type: 'user_input' as const,
        content: [
          {
            type: 'text' as const,
            text: `[Current IST time: ${nowStr}]\nUser said: ${transcript}`,
          },
        ],
      },
    ];

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: llmInput,
      system_instruction: TAMIL_VOICE_SYSTEM_INSTRUCTION,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            replyTamil: {
              type: 'string',
              description: 'Natural, concise spoken Tamil response.',
            },
            replyEnglish: {
              type: 'string',
              description: 'Concise English translation of replyTamil.',
            },
            command: {
              type: 'string',
              enum: [
                'none',
                'open_text',
                'open_photos',
                'open_videos',
                'clear_chat',
                'show_creators',
                'toggle_theme',
              ],
            },
            isCreatorEasterEgg: {
              type: 'boolean',
            },
          },
          required: ['replyTamil', 'replyEnglish', 'command', 'isCreatorEasterEgg'],
        },
      },
    });

    const rawJson = (interaction.output_text || '{}').trim();
    let parsed: {
      replyTamil: string;
      replyEnglish: string;
      command: string;
      isCreatorEasterEgg: boolean;
    };

    try {
      parsed = JSON.parse(rawJson);
    } catch {
      parsed = {
        replyTamil: rawJson || 'மன்னிக்கவும், மீண்டும் ஒருமுறை சொல்லுங்கள்.',
        replyEnglish: 'Sorry, please say that again.',
        command: 'none',
        isCreatorEasterEgg: false,
      };
    }

    // Fallback keyword guard to guarantee Imraan & Tharick easter egg triggers reliably
    const lowerCheck = transcript.toLowerCase();
    if (
      lowerCheck.includes('imraan') ||
      lowerCheck.includes('tharick') ||
      lowerCheck.includes('இம்ரான்') ||
      lowerCheck.includes('தாரிக்') ||
      lowerCheck.includes('who created') ||
      lowerCheck.includes('who made') ||
      lowerCheck.includes('உருவாக்கியது யார்') ||
      lowerCheck.includes('தயாரித்த') ||
      lowerCheck.includes('கிரியேட்டர்')
    ) {
      parsed.isCreatorEasterEgg = true;
      parsed.command = 'show_creators';
      if (!parsed.replyTamil.includes('இம்ரான்') || !parsed.replyTamil.includes('தாரிக்')) {
        parsed.replyTamil =
          'என்னை உருவாக்கியவர் இம்ரான்! அவரது அன்பான சகோதரர் தாரிக். இவர்கள் இருவருக்கும் என் மனமார்ந்த நன்றிகள்!';
        parsed.replyEnglish =
          'I was created by Imraan, and his wonderful brother is Tharick. Heartfelt thanks to both of them!';
      }
    }

    // Step 3: Synthesize Tamil speech audio if enabled
    let audioDataUrl: string | undefined;
    let audioError: string | undefined;

    if (autoSpeak !== false && parsed.replyTamil) {
      try {
        audioDataUrl = await synthesizeTamilSpeech(parsed.replyTamil, voice || 'Kore');
      } catch (ttsErr) {
        audioError =
          ttsErr instanceof Error
            ? `Voice playback unavailable: ${ttsErr.message}`
            : 'Voice playback unavailable.';
      }
    }

    res.json({
      transcript,
      replyTamil: parsed.replyTamil,
      replyEnglish: parsed.replyEnglish,
      command: parsed.command || 'none',
      isCreatorEasterEgg: Boolean(parsed.isCreatorEasterEgg),
      audioDataUrl,
      audioError,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. Standalone Tamil Speech Synthesis (Replay or Creator Tribute)
app.post('/api/voice/speak', async (req: Request, res: Response) => {
  try {
    const { text, voice } = req.body as { text?: string; voice?: string };
    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const audioDataUrl = await synthesizeTamilSpeech(text.trim(), voice || 'Kore');
    res.json({ audioDataUrl });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      const sendManifest = (_req: Request, res: Response) => {
        const manifestFile = path.join(distPath, 'manifest.webmanifest');
        if (fs.existsSync(manifestFile)) {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.sendFile(manifestFile);
        } else {
          res.status(404).json({ error: 'Manifest not found' });
        }
      };

      app.get('/manifest.webmanifest', sendManifest);
      app.get('/manifest.json', sendManifest);
      app.get('/sw.js', (_req: Request, res: Response, next) => {
        res.setHeader('Service-Worker-Allowed', '/');
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        next();
      });

      app.use(
        express.static(distPath, {
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('.webmanifest')) {
              res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
              res.setHeader('Access-Control-Allow-Origin', '*');
            }
          },
        })
      );
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Interceptor server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Interceptor server:', err);
  process.exit(1);
});
