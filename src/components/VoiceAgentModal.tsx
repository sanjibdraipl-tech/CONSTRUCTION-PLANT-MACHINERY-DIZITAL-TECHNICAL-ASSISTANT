import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Play,
  Pause,
  RotateCcw,
  Square,
  Radio,
  Settings2,
  X,
  Headphones,
  Speaker,
  Compass,
  Send,
  FileText,
  User,
  Loader2,
  AlertCircle,
  Globe,
  PhoneOff,
  RefreshCw,
} from 'lucide-react';
import { voiceAgent, VoiceState, AudioOutputMode, VoiceLanguage } from '../utils/voiceAgent';
import { liveVoiceClient, LiveVoiceState, LIVE_VOICE_MODEL } from '../utils/liveVoiceClient';
import { apiUrl } from '../utils/apiConfig';
import { Equipment } from '../types';

interface VoiceAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  equipmentList: Equipment[];
  selectedEquipmentId: string;
  onNavigate?: (view: string) => void;
}

interface VoiceTurn {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  language?: VoiceLanguage;
  wavBase64?: string;
  viaLive?: boolean;
}

type ProjectCategory = 'nhai-road' | 'metro-tunnel' | 'bridge-making' | 'pipeline';

const LANGUAGE_OPTIONS: { id: VoiceLanguage; label: string; testPhrase: string }[] = [
  {
    id: 'auto',
    label: 'Auto',
    testPhrase: 'PlantMitra speaker check successful. Tap Start Live Voice to talk in English, Hindi, or Bengali.',
  },
  {
    id: 'bn-IN',
    label: 'বাংলা',
    testPhrase: 'নমস্কার! PlantMitra স্পিকার ঠিকমতো কাজ করছে। এখন Start Live Voice চাপুন এবং বাংলায় কথা বলুন।',
  },
  {
    id: 'hi-IN',
    label: 'हिन्दी',
    testPhrase: 'नमस्ते! PlantMitra स्पीकर सही काम कर रहा है। अब Start Live Voice दबाकर हिन्दी में बात करें।',
  },
  {
    id: 'en-IN',
    label: 'English',
    testPhrase: 'Hello! PlantMitra speaker output is working clearly. Tap Start Live Voice to begin.',
  },
];

export const VoiceAgentModal: React.FC<VoiceAgentModalProps> = ({
  isOpen,
  onClose,
  equipmentList,
  selectedEquipmentId,
}) => {
  const [voiceState, setVoiceState] = useState<VoiceState>(voiceAgent.getState());
  const [liveState, setLiveState] = useState<LiveVoiceState>(liveVoiceClient.getState());
  const [inputText, setInputText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState(voiceState.voiceName || 'Fenrir');
  const [outputMode, setOutputMode] = useState<AudioOutputMode>(voiceState.audioOutputMode || 'speaker');
  const [language, setLanguage] = useState<VoiceLanguage>(voiceState.language || 'auto');
  const [speedRate, setSpeedRate] = useState(voiceState.speedRate || 1.0);
  const [showSettings, setShowSettings] = useState(false);
  const [selectedProjectCategory, setSelectedProjectCategory] = useState<ProjectCategory>('nhai-road');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const conversationRef = useRef<VoiceTurn[]>([]);

  const [conversation, setConversation] = useState<VoiceTurn[]>([
    {
      id: 'turn-welcome',
      sender: 'assistant',
      text: 'Namaste! I am PlantMitra — powered by Gemini Live for real-time two-way voice (English, हिन्दी, বাংলা) and Gemini 4 Hydrogen for typed text reasoning.\n\nTap the microphone or "Start Live Voice" to speak naturally with automatic speaker playback and instant interruption.',
      timestamp: 'Just now',
      language: 'auto',
    },
  ]);

  useEffect(() => {
    conversationRef.current = conversation;
  }, [conversation]);

  useEffect(() => {
    const unsubscribe = voiceAgent.subscribe((state) => {
      setVoiceState(state);
      setOutputMode(state.audioOutputMode);
      setSelectedVoice(state.voiceName);
      setLanguage(state.language);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    liveVoiceClient.setCallbacks({
      onStateChange: (next) => {
        setLiveState(next);
      },
      onUserTurnFinalized: (text) => {
        setConversation((prev) => [
          ...prev,
          {
            id: `usr-live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: 'user',
            text,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            viaLive: true,
          },
        ]);
      },
      onModelTurnFinalized: (text, wavBase64) => {
        setConversation((prev) => [
          ...prev,
          {
            id: `ai-live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: 'assistant',
            text,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            wavBase64,
            viaLive: true,
          },
        ]);
      },
    });
  }, []);

  useEffect(() => {
    if (isOpen) {
      liveVoiceClient.checkMicPermission();
    } else {
      liveVoiceClient.disconnect();
      voiceAgent.stop();
    }
  }, [isOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [
    conversation,
    liveState.liveUserTranscript,
    liveState.liveModelTranscript,
    liveState.isModelSpeaking,
    isProcessing,
    voiceState.isPlaying,
  ]);

  if (!isOpen) return null;

  const currentEquipment = equipmentList.find((e) => e.equipmentId === selectedEquipmentId) || equipmentList[0];
  const isLiveConnected = liveState.status === 'connected';
  const isLiveConnecting = liveState.status === 'connecting';
  const isLiveReconnecting = liveState.status === 'reconnecting';
  const isLiveBusy = isLiveConnecting || isLiveReconnecting;
  const activeOrbSpeaking = liveState.isModelSpeaking || voiceState.isPlaying;

  const startLiveWithConfig = async (overrides?: {
    voiceName?: string;
    outputMode?: AudioOutputMode;
    language?: VoiceLanguage;
  }) => {
    voiceAgent.stop();
    voiceAgent.unlockAudio();
    if (voiceAgent.getState().responseMode !== 'audio-text') {
      voiceAgent.setResponseMode('audio-text');
    }

    await liveVoiceClient.connect({
      voiceName: overrides?.voiceName ?? selectedVoice,
      outputMode: overrides?.outputMode ?? outputMode,
      language: overrides?.language ?? language,
      equipmentContext: currentEquipment,
      withMic: true,
    });
  };

  const handleToggleLiveSession = async () => {
    if (isLiveConnected || isLiveBusy) {
      liveVoiceClient.disconnect();
      return;
    }
    await startLiveWithConfig();
  };

  const handleUserQuery = async (queryText?: string) => {
    const q = (queryText ?? inputText).trim();
    if (!q || isProcessing) return;

    const currentState = voiceAgent.getState();
    const activeLang = currentState.language;

    // When Gemini Live is active in Audio + Text mode, send directly into the live WebSocket stream
    if (isLiveConnected && currentState.responseMode === 'audio-text') {
      const sent = liveVoiceClient.sendText(q);
      if (sent) {
        setConversation((prev) => [
          ...prev,
          {
            id: `usr-live-${Date.now()}`,
            sender: 'user',
            text: q,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            language: activeLang,
            viaLive: true,
          },
        ]);
        if (!queryText) setInputText('');
        return;
      }
    }

    // Otherwise use Gemini 4 Hydrogen (/api/chat) for text reasoning
    voiceAgent.stop();
    if (currentState.responseMode === 'audio-text') {
      voiceAgent.unlockAudio();
    }

    const userTurn: VoiceTurn = {
      id: `usr-${Date.now()}`,
      sender: 'user',
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      language: activeLang,
    };

    setConversation((prev) => [...prev, userTurn]);
    if (!queryText) setInputText('');
    setIsProcessing(true);

    try {
      const res = await fetch(apiUrl('/api/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: q,
          conversationHistory: conversationRef.current.slice(-10).map((c) => ({
            role: c.sender === 'user' ? 'user' : 'model',
            text: c.text,
          })),
          contextEquipment: currentEquipment,
          language: activeLang,
          voiceMode: currentState.responseMode === 'audio-text',
        }),
      });

      const data = await res.json();
      const replyLang: VoiceLanguage = data.language || activeLang;
      const replyText =
        data.reply ||
        (activeLang === 'bn-IN'
          ? 'দুঃখিত, এই মুহূর্তে উত্তর তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
          : activeLang === 'hi-IN'
          ? 'माफ़ कीजिए, अभी उत्तर तैयार नहीं हो सका। कृपया दोबारा प्रयास करें।'
          : 'Unable to generate a response right now. Please try again.');

      const aiTurnId = `ai-${Date.now()}`;
      setConversation((prev) => [
        ...prev,
        {
          id: aiTurnId,
          sender: 'assistant',
          text: replyText,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          language: replyLang,
        },
      ]);
      setIsProcessing(false);

      if (voiceAgent.getState().responseMode === 'audio-text') {
        await voiceAgent.speak(replyText, {
          messageId: aiTurnId,
          voiceName: currentState.voiceName,
          outputMode: currentState.audioOutputMode,
          language: replyLang,
        });
      }
    } catch (err) {
      console.error('Assistant query error:', err);
      setIsProcessing(false);
      setConversation((prev) => [
        ...prev,
        {
          id: `ai-err-${Date.now()}`,
          sender: 'assistant',
          text: 'Connection issue while contacting the assistant. Please try again.',
          timestamp: 'Now',
          language: activeLang,
        },
      ]);
    }
  };

  const handleOutputModeChange = (mode: AudioOutputMode) => {
    setOutputMode(mode);
    voiceAgent.setAudioOutputMode(mode);
    liveVoiceClient.setOutputMode(mode);
  };

  const handleLanguageChange = (lang: VoiceLanguage) => {
    setLanguage(lang);
    voiceAgent.setLanguage(lang);
    if (isLiveConnected) {
      startLiveWithConfig({ language: lang });
    }
  };

  const handleVoiceChange = (voiceName: string) => {
    setSelectedVoice(voiceName);
    voiceAgent.setVoiceName(voiceName);
    if (isLiveConnected) {
      startLiveWithConfig({ voiceName });
    }
  };

  const handleTestSpeaker = () => {
    voiceAgent.unlockAudio();
    const chosen = LANGUAGE_OPTIONS.find((l) => l.id === language) || LANGUAGE_OPTIONS[0];
    voiceAgent.speak(chosen.testPhrase, {
      messageId: 'speaker-test',
      voiceName: selectedVoice,
      outputMode,
      language: language === 'auto' ? 'en-IN' : language,
      forceRefresh: true,
    });
  };

  const projectPrompts: Record<ProjectCategory, { prompts: { text: string; sub: string }[] }> = {
    'nhai-road': {
      prompts: [
        {
          text: 'Vögele Super 1800-3 sensor paver electric screed heating fault during bituminous laydown',
          sub: 'Screed plate temp (165°C), Niveltronic 3D ski sensor calibration',
        },
        {
          text: 'এক্সকাভেটর বেশি ডিজেল খাচ্ছে কেন এবং কী কী চেক করতে হবে?',
          sub: 'বাংলা • Diesel variance, air/fuel filter, injector & relief valve check',
        },
        {
          text: 'Hot Mix Plant 160 TPH का burner बार-बार trip हो रहा है, क्या जांच करें?',
          sub: 'हिन्दी • Flame sensor, heavy oil preheat (105°C), baghouse ΔP',
        },
        {
          text: 'Hamm 311 compactor vibration frequency drop at high amplitude',
          sub: 'Exciter shaft bearing lubrication, 30/40 Hz hydraulic motor relief pressure',
        },
      ],
    },
    'metro-tunnel': {
      prompts: [
        {
          text: 'Herrenknecht EPB TBM cutterhead torque overload (>1200 kNm) in mixed rock strata',
          sub: 'Foam Expansion Ratio (FER 11), cutter ring wear, chamber pressure (2.2 bar)',
        },
        {
          text: 'Segment Launching Girder SLG-50 twin 75T hoist winch brake differential slip',
          sub: 'Winch disc brake holding test, load cell sync (<5%), safety pawl',
        },
        {
          text: 'মেট্রো টানেলের TBM টেইল স্কিন গ্রিস প্রেসার কমে গেলে কী করণীয়?',
          sub: 'বাংলা • Grease pump pressure (4 bar), wire brush seal, grout gel time',
        },
        {
          text: 'Elevated metro pier segment gantry crane trolley rail deflection and limit switch fault',
          sub: 'Rail alignment tolerance, storm brake anchor, hoist overload limit',
        },
      ],
    },
    'bridge-making': {
      prompts: [
        {
          text: 'Calculate bridge piling machinery budget from BOQ (300 piles × 35m = 10,500m)',
          sub: 'BOQ-first rig count (1.2 rigs), 6-part budget structure, and ₹/m cost',
        },
        {
          text: 'পাইলিং রিগের কেলি বার ৩৮ মিটার গভীরতায় শক্ত পাথরে আটকে যাচ্ছে, সমাধান কী?',
          sub: 'বাংলা • Rotary head torque (280 kNm), mast relief, polymer mud sand <1.5%',
        },
        {
          text: '250T crawler crane का LMI anti-two-block sensor barge पर trip हो रहा है',
          sub: 'हिन्दी • Pontoon heel angle (<1.5°), boom angle transducer, SWL limit',
        },
        {
          text: 'Freyssinet multi-strand prestressing jack elongation variance exceeding ±5%',
          sub: 'Jack calibration deadweight test, duct friction loss, strand slip check',
        },
      ],
    },
    pipeline: {
      prompts: [
        {
          text: 'Caterpillar 572R side boom winch hydraulic brake slip under 24T pipe load',
          sub: 'Wet disc brake holding test, counterweight extension, cradle sync',
        },
        {
          text: 'Vermeer HDD rig pullback pressure spike and bentonite mud loss under riverbed',
          sub: 'Downhole mud circulation (1200 LPM), annular velocity, reamer torque',
        },
        {
          text: 'পাইপলাইনের ২৪ ঘণ্টার হাইড্রোস্ট্যাটিক টেস্টে প্রেসার কমে গেলে কীভাবে লিক খুঁজব?',
          sub: 'বাংলা • 1.5x MAOP holding test, temp-pressure log, pigging check',
        },
        {
          text: 'CRC Evans 48-inch hydraulic pipe bending machine mandrel seal leakage',
          sub: 'Mandrel expansion pressure (210 bar), cold bend ovality (<2.5% dia)',
        },
      ],
    },
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/85 backdrop-blur-md p-0 sm:p-4 animate-in fade-in duration-200">
      <div className="relative flex flex-col w-full max-w-5xl h-[100dvh] sm:h-[90dvh] sm:max-h-[820px] rounded-none sm:rounded-3xl border-0 sm:border sm:border-amber-500/40 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 shadow-2xl shadow-amber-500/10 overflow-hidden">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-3.5 sm:px-5 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-3 bg-slate-900/90 gap-2 sm:gap-3 shrink-0">
          <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
            <div className="relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl sm:rounded-2xl bg-gradient-to-br from-amber-500 via-orange-500 to-amber-600 text-slate-950 shadow-lg shadow-amber-500/30 shrink-0">
              {isLiveConnected ? (
                <Radio className="h-4 w-4 sm:h-5 sm:w-5 stroke-[2.5] animate-pulse" />
              ) : voiceState.responseMode === 'text-only' ? (
                <FileText className="h-4 w-4 sm:h-5 sm:w-5 stroke-[2.5]" />
              ) : outputMode === 'headphone' ? (
                <Headphones className="h-4 w-4 sm:h-5 sm:w-5 stroke-[2.5]" />
              ) : (
                <Speaker className="h-4 w-4 sm:h-5 sm:w-5 stroke-[2.5]" />
              )}
              {(isLiveConnected || activeOrbSpeaking) && (
                <span className="absolute -top-1 -right-1 flex h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-slate-950 animate-pulse" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-black tracking-wide text-white truncate">
                  PlantMitra Live Voice
                </h2>
                <span
                  className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${
                    liveState.displayStatus === 'Listening'
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : liveState.displayStatus === 'AI Responding'
                      ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                      : liveState.displayStatus === 'Connected'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                      : liveState.displayStatus === 'Connecting' || liveState.displayStatus === 'Reconnecting'
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  {liveState.displayStatus === 'Reconnecting'
                    ? `Reconnecting (${liveState.reconnectAttempt}/${liveState.maxReconnectAttempts})`
                    : liveState.displayStatus}
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-slate-400 truncate">
                Two-way real-time voice ({LIVE_VOICE_MODEL}) • Text reasoning (gemini-4-hydrogen) • Auto reconnect
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Desktop Inline Quick Controls (hidden on mobile/tablet — available in Settings drawer below) */}
            <div className="hidden lg:flex items-center gap-2">
              {/* Language Switcher */}
              <div
                className="flex items-center rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs"
                role="group"
                aria-label="Voice Language"
              >
                <Globe className="h-3.5 w-3.5 text-amber-400 mx-1.5 shrink-0" />
                {LANGUAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleLanguageChange(opt.id)}
                    className={`px-2 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                      language === opt.id
                        ? 'bg-amber-500 text-slate-950 shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Dual Response Mode Toggle */}
              <div className="flex items-center rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    voiceAgent.unlockAudio();
                    voiceAgent.setResponseMode('audio-text');
                  }}
                  className={`flex items-center space-x-1 px-2 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                    voiceState.responseMode === 'audio-text'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title="Audio + Text Reply"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">Audio + Text</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    liveVoiceClient.disconnect();
                    voiceAgent.setResponseMode('text-only');
                  }}
                  className={`flex items-center space-x-1 px-2 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                    voiceState.responseMode === 'text-only'
                      ? 'bg-slate-200 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title="Text Only"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">Text Only</span>
                </button>
              </div>

              {/* Speaker vs Headphone Switcher */}
              <div className="flex items-center rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => handleOutputModeChange('speaker')}
                  className={`flex items-center space-x-1 px-2 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                    outputMode === 'speaker'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title="Normal Speaker Mode (1.45x Loudspeaker Boost)"
                >
                  <Speaker className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleOutputModeChange('headphone')}
                  className={`flex items-center space-x-1 px-2 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                    outputMode === 'headphone'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title="Headphone Mode"
                >
                  <Headphones className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleTestSpeaker}
                className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20 flex items-center space-x-1 cursor-pointer"
                title="Test speaker output"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Test</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowSettings(!showSettings)}
              className={`rounded-xl border p-2 transition-colors cursor-pointer ${
                showSettings
                  ? 'border-amber-500 bg-amber-500/10 text-amber-400'
                  : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
              }`}
              title="Voice & Audio Settings"
              aria-label="Toggle voice settings"
            >
              <Settings2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                liveVoiceClient.disconnect();
                voiceAgent.stop();
                onClose();
              }}
              className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
              title="Close"
              aria-label="Close voice assistant"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Voice Settings Drawer (also surfaces Language / Mode / Output / Test on mobile & tablet) */}
        {showSettings && (
          <div className="border-b border-slate-800 bg-slate-900/95 px-3.5 sm:px-6 py-3.5 sm:py-4 text-xs space-y-3 sm:space-y-4 max-h-[45dvh] overflow-y-auto shrink-0">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 lg:hidden">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  Language
                </label>
                <div className="flex flex-wrap gap-1 rounded-xl bg-slate-950 p-1 border border-slate-800">
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleLanguageChange(opt.id)}
                      className={`flex-1 px-2 py-1.5 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                        language === opt.id
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  Response Mode
                </label>
                <div className="flex gap-1 rounded-xl bg-slate-950 p-1 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      voiceAgent.unlockAudio();
                      voiceAgent.setResponseMode('audio-text');
                    }}
                    className={`flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                      voiceState.responseMode === 'audio-text'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Audio + Text</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      liveVoiceClient.disconnect();
                      voiceAgent.setResponseMode('text-only');
                    }}
                    className={`flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                      voiceState.responseMode === 'text-only'
                        ? 'bg-slate-200 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Text Only</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  Audio Output
                </label>
                <div className="flex gap-1 rounded-xl bg-slate-950 p-1 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleOutputModeChange('speaker')}
                    className={`flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer ${
                      outputMode === 'speaker'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Speaker className="h-3.5 w-3.5" />
                    <span>Speaker</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOutputModeChange('headphone')}
                    className={`flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer ${
                      outputMode === 'headphone'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Headphones className="h-3.5 w-3.5" />
                    <span>Headphone</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">
                  Voice Persona (Gemini Live &amp; Replay)
                </label>
                <select
                  value={selectedVoice}
                  onChange={(e) => handleVoiceChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200 focus:outline-none focus:border-amber-500 font-medium"
                >
                  <option value="Fenrir">Fenrir (Senior Chief P&amp;M Engineer — Gents, Default)</option>
                  <option value="Puck">Puck (Field Site Manager — Clear &amp; Loud Gents)</option>
                  <option value="Charon">Charon (Deep Technical Specialist — Gents)</option>
                  <option value="Zephyr">Zephyr (Balanced Field Advisor — Gents)</option>
                  <option value="Kore">Kore (Senior Technical Advisor — Female)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">
                  Replay Speed ({speedRate.toFixed(2)}x)
                </label>
                <input
                  type="range"
                  min="0.8"
                  max="1.4"
                  step="0.05"
                  value={speedRate}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setSpeedRate(val);
                    voiceAgent.setSpeedRate(val);
                  }}
                  className="w-full accent-amber-500 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-500 mt-0.5">
                  <span>0.8x (Slow)</span>
                  <span>1.0x (Normal)</span>
                  <span>1.4x (Fast)</span>
                </div>
              </div>
            </div>

            <div className="flex lg:hidden justify-end">
              <button
                type="button"
                onClick={handleTestSpeaker}
                className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20 flex items-center space-x-1.5 cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Test Speaker Output</span>
              </button>
            </div>

            {/* Mobile Diagnostic Panel (never displays API secrets or authentication tokens) */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-amber-400">
                <span>Mobile Voice Diagnostics</span>
                <span className="font-mono text-slate-500">No secrets or tokens shown</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1.5 text-[10px] font-mono text-slate-400">
                <div className="truncate">
                  Device: <strong className="text-slate-200">{liveState.deviceLabel}</strong>
                </div>
                <div>
                  Mic Permission:{' '}
                  <strong
                    className={
                      liveState.micPermission === 'granted'
                        ? 'text-emerald-300'
                        : liveState.micPermission === 'denied' || liveState.micPermission === 'unsupported'
                        ? 'text-red-300'
                        : 'text-amber-300'
                    }
                  >
                    {liveState.micPermission}
                  </strong>
                </div>
                <div>
                  Internet:{' '}
                  <strong className={liveState.internetStatus === 'online' ? 'text-emerald-300' : 'text-red-300'}>
                    {liveState.internetStatus} ({liveState.networkType})
                  </strong>
                </div>
                <div className="truncate" title={liveState.wsTarget}>
                  WebSocket:{' '}
                  <strong
                    className={
                      liveState.wsReadyState === 'OPEN'
                        ? 'text-emerald-300'
                        : liveState.wsReadyState === 'CONNECTING'
                        ? 'text-amber-300'
                        : 'text-slate-200'
                    }
                  >
                    {liveState.wsReadyState}
                  </strong>{' '}
                  <span className="text-slate-500">({liveState.wsTarget})</span>
                </div>
                <div>
                  Auth Status:{' '}
                  <strong
                    className={
                      liveState.authStatus === 'valid'
                        ? 'text-emerald-300'
                        : liveState.authStatus === 'missing_backend' || liveState.authStatus === 'failed'
                        ? 'text-red-300'
                        : 'text-amber-300'
                    }
                  >
                    {liveState.authStatus}
                  </strong>
                </div>
                <div>
                  setupComplete:{' '}
                  <strong className={liveState.setupComplete ? 'text-emerald-300' : 'text-slate-300'}>
                    {liveState.setupComplete ? 'Yes' : 'No'}
                  </strong>
                </div>
                <div>
                  Audio Input:{' '}
                  <strong className={liveState.isMicActive ? 'text-emerald-300' : 'text-slate-300'}>
                    {liveState.isMicActive
                      ? liveState.isMuted
                        ? 'Muted'
                        : `Active • 16kHz PCM16 mono`
                      : 'Idle'}
                  </strong>{' '}
                  {liveState.audioInputEngine !== 'none' && (
                    <span className="text-slate-500">({liveState.audioInputEngine})</span>
                  )}
                </div>
                <div>
                  Audio Output:{' '}
                  <strong
                    className={
                      liveState.audioOutputStatus === 'running' || liveState.audioOutputStatus === 'fallback_wav'
                        ? 'text-emerald-300'
                        : liveState.audioOutputStatus === 'suspended' || liveState.audioOutputStatus === 'interrupted'
                        ? 'text-amber-300'
                        : 'text-slate-300'
                    }
                  >
                    {liveState.audioOutputStatus} (24kHz PCM16)
                  </strong>
                </div>
                <div>
                  Reconnect Attempts:{' '}
                  <strong className="text-slate-200">
                    {liveState.reconnectAttempt}/{liveState.maxReconnectAttempts}
                  </strong>
                </div>
                <div>
                  Resumption:{' '}
                  <strong className="text-slate-200">
                    {liveState.resumptionStatus}
                    {liveState.hasSessionHandle ? ' (handle saved)' : ''}
                  </strong>
                </div>
                <div>
                  WS Close Code:{' '}
                  <strong className={liveState.lastCloseCode && liveState.lastCloseCode !== 1000 ? 'text-amber-300' : 'text-slate-200'}>
                    {liveState.lastCloseCode !== null ? liveState.lastCloseCode : '—'}
                    {liveState.lastCloseReason ? ` (${liveState.lastCloseReason})` : ''}
                  </strong>
                </div>
                <div>
                  GoAway:{' '}
                  <strong className="text-slate-200">{liveState.lastGoAwayTimeLeft || '—'}</strong>
                </div>
              </div>
              {(liveState.error || liveState.audioError) && (
                <div className="pt-1.5 border-t border-slate-800/80 text-[10px] font-mono text-red-300 space-y-0.5 break-words">
                  {liveState.error && <div>Last Connection Error: {liveState.error}</div>}
                  {liveState.audioError && <div>Last Audio Error: {liveState.audioError}</div>}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Main Scrollable Area */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4 sm:space-y-5">
          {/* Central Gemini Live Orb */}
          <div className="flex flex-col items-center justify-center p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-800 bg-slate-900/45 relative overflow-hidden">
            <div
              className={`absolute h-52 w-52 rounded-full blur-3xl transition-all duration-500 pointer-events-none ${
                isLiveConnected
                  ? activeOrbSpeaking
                    ? 'bg-amber-500/25 scale-125'
                    : liveState.isMuted
                    ? 'bg-red-500/15 scale-100'
                    : 'bg-emerald-500/25 scale-125'
                  : isLiveBusy
                  ? 'bg-amber-500/20 scale-110'
                  : 'bg-slate-800/20 scale-100'
              }`}
            />

            <button
              type="button"
              onClick={handleToggleLiveSession}
              className="relative mb-4 flex items-center justify-center cursor-pointer group focus:outline-none"
              title={isLiveConnected ? 'End Gemini Live conversation' : 'Tap to start real-time Gemini Live voice'}
            >
              <div
                className={`flex h-20 w-20 items-center justify-center rounded-full transition-all duration-300 shadow-2xl ${
                  isLiveBusy || voiceState.isLoading
                    ? 'bg-amber-500/20 border-2 border-amber-400'
                    : isLiveConnected
                    ? activeOrbSpeaking
                      ? 'bg-gradient-to-tr from-amber-500 via-orange-500 to-amber-600 shadow-amber-500/50 ring-4 ring-amber-500/40'
                      : liveState.isMuted
                      ? 'bg-slate-800 border-2 border-red-500/60'
                      : 'bg-gradient-to-tr from-emerald-500 via-teal-500 to-emerald-600 shadow-emerald-500/45 ring-4 ring-emerald-500/35'
                    : voiceState.responseMode === 'text-only'
                    ? 'bg-slate-800 border-2 border-slate-700 group-hover:border-amber-400'
                    : 'bg-gradient-to-tr from-emerald-500 to-teal-500 shadow-emerald-500/30 group-hover:scale-105'
                }`}
              >
                {isLiveBusy || voiceState.isLoading ? (
                  <Loader2 className="h-9 w-9 text-amber-400 animate-spin" />
                ) : activeOrbSpeaking ? (
                  outputMode === 'headphone' ? (
                    <Headphones className="h-9 w-9 text-slate-950 animate-pulse" />
                  ) : (
                    <Volume2 className="h-9 w-9 text-slate-950 animate-pulse" />
                  )
                ) : isLiveConnected ? (
                  liveState.isMuted ? (
                    <MicOff className="h-9 w-9 text-red-400" />
                  ) : (
                    <Mic className="h-9 w-9 text-slate-950 stroke-[2.5] animate-pulse" />
                  )
                ) : voiceState.responseMode === 'text-only' ? (
                  <VolumeX className="h-9 w-9 text-slate-300" />
                ) : (
                  <Mic className="h-9 w-9 text-slate-950 stroke-[2.5]" />
                )}
              </div>

              {(isLiveConnected || activeOrbSpeaking) && (
                <div className="absolute flex space-x-1.5 items-center justify-center -bottom-3">
                  {[0.35, 0.65, 0.9, 1.0, 0.9, 0.65, 0.35].map((mult, i) => {
                    const barHeight = activeOrbSpeaking
                      ? Math.round(22 * mult)
                      : Math.max(6, Math.round(6 + (liveState.micLevel / 100) * 28 * mult));
                    return (
                      <span
                        key={i}
                        style={{ height: `${barHeight}px` }}
                        className={`w-1.5 rounded-full transition-all duration-100 ${
                          activeOrbSpeaking ? 'bg-amber-400 animate-bounce' : 'bg-emerald-400'
                        }`}
                      />
                    );
                  })}
                </div>
              )}
            </button>

            <div className="text-center z-10">
              <h3 className="text-sm font-black text-white tracking-wide">
                {isLiveConnecting
                  ? 'Connecting to Gemini Live WebSocket...'
                  : isLiveReconnecting
                  ? `Reconnecting automatically (attempt ${liveState.reconnectAttempt} of ${liveState.maxReconnectAttempts})...`
                  : isLiveConnected
                  ? liveState.isModelSpeaking
                    ? `PlantMitra Speaking (${selectedVoice}) — Speak anytime to interrupt`
                    : liveState.isMuted
                    ? 'Microphone Muted — Unmute or Type Below'
                    : 'LIVE — Speak Naturally (Auto Speaker Playback Active)'
                  : isProcessing
                  ? 'Generating reply with Gemini 4 Hydrogen...'
                  : voiceState.isPlaying
                  ? `Playing audio (${selectedVoice})...`
                  : 'Tap Mic or "Start Live Voice" for Real-Time Two-Way Conversation'}
              </h3>

              <p className="text-xs text-slate-400 mt-1 max-w-2xl mx-auto">
                {liveState.liveUserTranscript
                  ? `You: “${liveState.liveUserTranscript}”`
                  : liveState.liveModelTranscript
                  ? `PlantMitra: “${liveState.liveModelTranscript}”`
                  : `Active Machine: ${currentEquipment.equipmentId} – ${currentEquipment.make} ${currentEquipment.model} (${currentEquipment.capacity})${
                      isLiveConnected && liveState.latencyMs ? ` • ${liveState.latencyMs}ms first audio` : ''
                    }`}
              </p>

              {/* Compact 4-Stage Mobile Voice Status Strip (Mic -> WSS -> Live AI -> Speaker) */}
              {(isLiveConnected || isLiveBusy || liveState.status === 'error') && (
                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-bold">
                  {(
                    [
                      { key: 'mic', label: 'Mic', state: liveState.pipeline.mic },
                      { key: 'ws', label: 'WSS', state: liveState.pipeline.ws },
                      { key: 'ai', label: 'Live AI', state: liveState.pipeline.ai },
                      { key: 'speaker', label: 'Speaker', state: liveState.pipeline.speaker },
                    ] as const
                  ).map((step, idx) => (
                    <React.Fragment key={step.key}>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${
                          step.state === 'ok'
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : step.state === 'pending'
                            ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                            : step.state === 'warn'
                            ? 'border-amber-500/50 bg-amber-500/20 text-amber-200'
                            : step.state === 'error'
                            ? 'border-red-500/50 bg-red-500/15 text-red-300'
                            : 'border-slate-700 bg-slate-900 text-slate-400'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            step.state === 'ok'
                              ? 'bg-emerald-400'
                              : step.state === 'pending'
                              ? 'bg-amber-400 animate-pulse'
                              : step.state === 'warn'
                              ? 'bg-amber-300 animate-pulse'
                              : step.state === 'error'
                              ? 'bg-red-400'
                              : 'bg-slate-500'
                          }`}
                        />
                        {step.label}
                      </span>
                      {idx < 3 && <span className="text-slate-600">→</span>}
                    </React.Fragment>
                  ))}
                </div>
              )}

              {liveState.speakerBlocked && (
                <div className="mt-2.5 flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      voiceAgent.unlockAudio();
                      liveVoiceClient.unlockSpeaker();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-black text-slate-950 shadow-lg hover:bg-amber-400 transition-colors cursor-pointer"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Tap to Enable Mobile Speaker</span>
                  </button>
                </div>
              )}

              {liveState.micPermission === 'denied' && !liveState.error && (
                <div className="mt-2.5 inline-flex items-center space-x-2 rounded-xl border border-amber-500/40 bg-amber-950/60 px-3 py-1.5 text-xs text-amber-200">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <span>Microphone access is blocked. Allow microphone permission in browser settings (lock icon).</span>
                </div>
              )}

              {(liveState.error || voiceState.audioError) && (
                <div className="mt-2.5 inline-flex flex-wrap items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-950/70 px-3 py-1.5 text-xs text-red-200">
                  <AlertCircle className="h-3.5 w-3.5 text-red-400 shrink-0" />
                  <span>{liveState.error || voiceState.audioError}</span>
                  <button
                    type="button"
                    onClick={() => setShowSettings(true)}
                    className="rounded-lg border border-red-500/40 bg-red-900/50 px-2 py-0.5 text-[11px] font-bold text-red-100 hover:bg-red-800/70 cursor-pointer"
                  >
                    Diagnostics
                  </button>
                  {liveState.status === 'error' && liveState.authStatus !== 'missing_backend' && (
                    <button
                      type="button"
                      onClick={() => liveVoiceClient.reconnectNow()}
                      className="rounded-lg bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400 flex items-center space-x-1 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Reconnect</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Active Live Session Action Controls */}
            {(isLiveConnected || isLiveBusy) && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 z-10">
                {isLiveConnected && (
                  <button
                    type="button"
                    onClick={() => liveVoiceClient.setMuted(!liveState.isMuted)}
                    className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold flex items-center space-x-1.5 cursor-pointer transition-colors ${
                      liveState.isMuted
                        ? 'bg-red-500/20 border-red-500/50 text-red-300'
                        : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {liveState.isMuted ? (
                      <MicOff className="h-3.5 w-3.5" />
                    ) : (
                      <Mic className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                    <span>{liveState.isMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
                  </button>
                )}

                {liveState.isModelSpeaking && (
                  <button
                    type="button"
                    onClick={() => liveVoiceClient.clearPlaybackQueue()}
                    className="rounded-xl bg-amber-500/20 border border-amber-500/50 px-3.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/30 flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>Silence AI Turn</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => liveVoiceClient.disconnect()}
                  className="rounded-xl bg-red-950 border border-red-800 px-3.5 py-1.5 text-xs font-bold text-red-300 hover:bg-red-900 flex items-center space-x-1.5 cursor-pointer"
                >
                  <PhoneOff className="h-3.5 w-3.5" />
                  <span>End Live Session</span>
                </button>
              </div>
            )}

            {/* Replay Audio Pause/Resume Controls when playing saved clip */}
            {!isLiveConnected && voiceState.isPlaying && (
              <div className="mt-3 flex items-center space-x-2 z-10">
                <button
                  type="button"
                  onClick={() => voiceAgent.pause()}
                  className="rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 flex items-center space-x-1.5 cursor-pointer"
                >
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </button>
                <button
                  type="button"
                  onClick={() => voiceAgent.stop()}
                  className="rounded-xl bg-red-950 border border-red-800 px-3.5 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-900 flex items-center space-x-1.5 cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5" />
                  <span>Stop</span>
                </button>
              </div>
            )}

            {!isLiveConnected && voiceState.isPaused && (
              <div className="mt-3 flex items-center space-x-2 z-10">
                <button
                  type="button"
                  onClick={() => {
                    voiceAgent.unlockAudio();
                    voiceAgent.resume();
                  }}
                  className="rounded-xl bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 flex items-center space-x-1.5 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  onClick={() => voiceAgent.stop()}
                  className="rounded-xl bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 cursor-pointer"
                >
                  Stop
                </button>
              </div>
            )}
          </div>

          {/* Conversation Transcript */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800 pb-1.5 flex items-center justify-between">
              <span>Conversation Transcript</span>
              <span className="text-[10px] text-slate-500 font-normal">
                {isLiveConnected ? `Streaming via ${liveState.modelName}` : 'Typed queries use gemini-4-hydrogen'}
              </span>
            </h4>

            {conversation.map((turn) => {
              const isCurrent = voiceState.currentMessageId === turn.id;
              const isTurnLoading = isCurrent && voiceState.isLoading;
              const isTurnPlaying = isCurrent && voiceState.isPlaying;
              const isTurnPaused = isCurrent && voiceState.isPaused;

              const triggerTurnPlayback = () => {
                voiceAgent.unlockAudio();
                if (turn.wavBase64) {
                  voiceAgent.playWavBase64Clip(turn.wavBase64, turn.text, turn.id);
                } else {
                  voiceAgent.speak(turn.text, {
                    messageId: turn.id,
                    voiceName: selectedVoice,
                    outputMode,
                    language: turn.language || language,
                  });
                }
              };

              return (
                <div
                  key={turn.id}
                  className={`p-4 rounded-2xl text-xs space-y-2 ${
                    turn.sender === 'user'
                      ? 'ml-auto max-w-[85%] bg-amber-500/15 border border-amber-500/40 text-amber-50'
                      : 'mr-auto max-w-[94%] bg-slate-900 border border-slate-800 text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span className="font-bold uppercase tracking-wider flex items-center space-x-1.5">
                      {turn.sender === 'user' ? (
                        <>
                          {turn.viaLive ? (
                            <Mic className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <User className="h-3 w-3 text-amber-400" />
                          )}
                          <span>You {turn.viaLive ? '(Live)' : ''}</span>
                        </>
                      ) : (
                        <>
                          {turn.viaLive ? (
                            <Radio className="h-3 w-3 text-emerald-400" />
                          ) : outputMode === 'headphone' ? (
                            <Headphones className="h-3 w-3 text-amber-400" />
                          ) : (
                            <Speaker className="h-3 w-3 text-amber-400" />
                          )}
                          <span>
                            PlantMitra ({selectedVoice} • {turn.viaLive ? 'Gemini Live' : 'Gemini 4 Hydrogen'})
                          </span>
                        </>
                      )}
                    </span>
                    <span>{turn.timestamp}</span>
                  </div>

                  <div className="text-[13px] leading-relaxed whitespace-pre-wrap font-sans">{turn.text}</div>

                  {turn.sender === 'assistant' && (
                    <div className="pt-2 flex flex-wrap items-center gap-2 border-t border-slate-800/80">
                      {isTurnLoading ? (
                        <>
                          <span className="inline-flex items-center space-x-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            <span>Preparing Audio...</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => voiceAgent.stop()}
                            className="flex items-center space-x-1 rounded-lg bg-red-950 border border-red-800 px-2.5 py-1 text-[11px] font-bold text-red-300 hover:bg-red-900 cursor-pointer"
                          >
                            <Square className="h-2.5 w-2.5 fill-current" />
                            <span>Stop</span>
                          </button>
                        </>
                      ) : isTurnPlaying ? (
                        <>
                          <button
                            type="button"
                            onClick={() => voiceAgent.pause()}
                            className="flex items-center space-x-1 rounded-lg bg-amber-500 px-3 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                          >
                            <Pause className="h-3 w-3 fill-current" />
                            <span>Pause</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => voiceAgent.stop()}
                            className="flex items-center space-x-1 rounded-lg bg-red-950 border border-red-800 px-2.5 py-1 text-[11px] font-bold text-red-300 hover:bg-red-900 cursor-pointer"
                          >
                            <Square className="h-2.5 w-2.5 fill-current" />
                            <span>Stop</span>
                          </button>
                        </>
                      ) : isTurnPaused ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              voiceAgent.unlockAudio();
                              voiceAgent.resume();
                            }}
                            className="flex items-center space-x-1 rounded-lg bg-amber-500 px-3 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            <span>Resume</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => voiceAgent.stop()}
                            className="flex items-center space-x-1 rounded-lg bg-red-950 border border-red-800 px-2.5 py-1 text-[11px] font-bold text-red-300 hover:bg-red-900 cursor-pointer"
                          >
                            <Square className="h-2.5 w-2.5 fill-current" />
                            <span>Stop</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={triggerTurnPlayback}
                          className="flex items-center space-x-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 px-3 py-1 text-[11px] font-bold text-amber-400 hover:bg-amber-500 hover:text-slate-950 transition-colors cursor-pointer"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          <span>Play</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={triggerTurnPlayback}
                        className="flex items-center space-x-1.5 rounded-lg bg-slate-800 border border-slate-700 px-3 py-1 text-[11px] font-semibold text-slate-300 hover:border-amber-500/60 hover:text-amber-300 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Replay</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Infrastructure Prompts */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
              <div className="flex items-center space-x-2 text-xs font-bold uppercase text-slate-300">
                <Compass className="h-4 w-4 text-amber-400" />
                <span>Quick Field Questions (Click to Ask)</span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono">IRC / MORTH / RDSO</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'nhai-road', label: 'NHAI Roads' },
                  { id: 'metro-tunnel', label: 'Metro & TBM' },
                  { id: 'bridge-making', label: 'Bridges & Piling' },
                  { id: 'pipeline', label: 'Pipelines' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedProjectCategory(cat.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold text-left transition-all cursor-pointer ${
                    selectedProjectCategory === cat.id
                      ? 'bg-amber-500/20 border border-amber-500 text-amber-300'
                      : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {projectPrompts[selectedProjectCategory].prompts.map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleUserQuery(q.text)}
                  className="flex flex-col text-left p-3 rounded-xl border border-slate-800 bg-slate-900/60 hover:bg-amber-500/10 hover:border-amber-500/50 transition-all cursor-pointer group"
                >
                  <div className="flex items-start space-x-2">
                    <Volume2 className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span className="text-xs font-semibold text-slate-200 group-hover:text-amber-300 leading-snug">
                      {q.text}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 pl-5 mt-1">{q.sub}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Gemini Live + Text Input Bar */}
        <div className="border-t border-slate-800 bg-slate-900/95 p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleUserQuery();
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
          >
            <button
              type="button"
              onClick={handleToggleLiveSession}
              disabled={isProcessing}
              className={`flex items-center justify-center space-x-2 rounded-xl px-4 py-3 text-xs font-black tracking-wide shadow-lg transition-all cursor-pointer shrink-0 disabled:opacity-50 ${
                isLiveConnected
                  ? 'bg-red-600 text-white shadow-red-600/30 hover:bg-red-500'
                  : isLiveBusy
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 shadow-emerald-500/25 hover:from-emerald-400 hover:to-teal-400'
              }`}
            >
              {isLiveBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{isLiveReconnecting ? 'Reconnecting...' : 'Connecting...'}</span>
                </>
              ) : isLiveConnected ? (
                <>
                  <PhoneOff className="h-4 w-4" />
                  <span>End Live</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4 stroke-[2.5]" />
                  <span>Start Live Voice</span>
                </>
              )}
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                isLiveConnected
                  ? 'Speak directly into your mic, or type to send to Gemini Live...'
                  : 'Type a question (Gemini 4 Hydrogen) or start Live Voice...'
              }
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />

            <button
              type="submit"
              disabled={!inputText.trim() || isProcessing}
              className="flex items-center justify-center space-x-1.5 rounded-xl bg-amber-500 px-4 py-3 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            >
              <Send className="h-4 w-4 stroke-[2.5]" />
              <span>Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
