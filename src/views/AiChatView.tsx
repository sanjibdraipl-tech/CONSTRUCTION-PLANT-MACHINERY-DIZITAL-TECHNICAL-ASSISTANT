import React, { useState, useRef, useEffect } from 'react';
import {
  Bot,
  Send,
  User,
  RotateCcw,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Square,
  Headphones,
  Speaker,
  FileText,
  Loader2,
  Mic,
  MicOff,
  AlertCircle,
  Globe,
} from 'lucide-react';
import { Equipment } from '../types';
import { voiceAgent, VoiceState, VoiceLanguage } from '../utils/voiceAgent';
import { apiUrl } from '../utils/apiConfig';

interface AiChatViewProps {
  equipmentList: Equipment[];
  selectedEquipmentId?: string;
  onOpenVoiceAgent?: () => void;
}

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  source?: string;
}

export const AiChatView: React.FC<AiChatViewProps> = ({
  equipmentList,
  selectedEquipmentId,
  onOpenVoiceAgent,
}) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'msg-1',
      sender: 'assistant',
      text: `Hello! I am **PLANT AND MACHINERY AI** – your Digital Technical Assistant for Indian Construction Plant & Machinery.

I specialize in **equipment diagnostics, PM schedules, breakdown workflows, fuel variance audits, and owned vs. hired costing** for highway, metro, bridge, and pipeline operations.

Speak using the microphone button or type your question below to receive answers in **Audio + Text** (or switch to **Text Only** anytime).`,
      timestamp: 'Just now',
      source: 'plant-and-machinery-engine',
    },
  ]);

  const [inputQuery, setInputQuery] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceState>(voiceAgent.getState());
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsub = voiceAgent.subscribe((state) => {
      setVoiceState(state);
    });
    return () => unsub();
  }, []);

  const [selectedVertical, setSelectedVertical] = useState<'all' | 'nhai' | 'metro' | 'bridge' | 'pipeline'>('all');

  const verticalPrompts: Record<string, string[]> = {
    all: [
      'Why is Excavator EX210 consuming high diesel?',
      'Why is hydraulic pressure low on EX-01?',
      'Prepare PM schedule for this month.',
      'Show top breakdown machines and downtime.',
      'Calculate equipment cost per hour for 20T excavator.',
      'Compare owned versus hired excavator.',
      'Prepare monthly P&M executive report.',
      'Analyze fuel variance and abnormal consumption.',
      'Prepare RCA for repeated hydraulic failure.',
    ],
    nhai: [
      'Vögele Super 1800-3 sensor paver screed temperature imbalance (112°C vs 165°C)',
      'Apollo HMP 160 TPH burner flame failure and baghouse differential pressure >145 mm WC',
      'Hamm 311 compactor vibration amplitude dropping during DBM compaction',
      'Wirtgen W100H cold milling machine drum cutter stalling at 80mm milling depth',
      'Compare owned vs hired motor grader hourly cost for NHAI expressway package',
    ],
    metro: [
      'Herrenknecht EPB TBM cutterhead torque exceeding 1200 kNm in mixed quartzite',
      'Segment Launching Girder SLG-50 twin 75T hoist winch brake differential slip',
      'TBM tail skin grease pressure drop and bi-component annular grout leakage',
      'Elevated metro pier segment erection gantry crane wind cutoff safety limit',
      'U-girder launch cycle time analysis and mechanical availability benchmark',
    ],
    bridge: [
      'Is the machine available, productive, fuel-efficient, economically justified, and costing within the approved budget?',
      'Calculate bridge piling machinery budget from BOQ (300 piles × 35m = 10,500m)',
      'Bauer BG28 rotary piling rig Kelly bar stalling during 38m rock socketing',
      'Kobelco CKE2500 250T crawler crane LMI anti-two-block trip on marine barge',
      'Freyssinet multi-strand prestressing jack elongation variance exceeding ±5%',
      'Bridge cantilever form traveler hydraulic jack sync and anchor tie-rod torque',
    ],
    pipeline: [
      'CAT 572R side boom winch hydraulic brake slip under 24T pipe lowering',
      'Vermeer D220x300 HDD rig pullback pressure spike to 1800 psi & mud loss',
      'GAIL 36-inch cross-country pipeline 24-hr hydrostatic test pressure drop audit',
      'CRC Evans pipe bending machine internal mandrel hydraulic seal leakage',
      'Cross-country pipeline trenching equipment fuel consumption variance',
    ],
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const handleMicToggle = async () => {
    if (voiceState.isListening) {
      voiceAgent.stopListening();
      return;
    }

    voiceAgent.unlockAudio();
    if (voiceState.responseMode !== 'audio-text') {
      voiceAgent.setResponseMode('audio-text');
    }

    await voiceAgent.startListening(
      (text, isFinal) => {
        setInputQuery(text);
        if (isFinal && text.trim()) {
          handleSend(text.trim());
        }
      },
      () => {},
      (err) => {
        console.warn('Chat mic notice:', err);
      }
    );
  };

  const handleSend = async (queryText?: string) => {
    const q = queryText || inputQuery;
    if (!q.trim() || isTyping) return;

    voiceAgent.stop();
    if (voiceAgent.getState().responseMode === 'audio-text') {
      voiceAgent.unlockAudio();
    }

    const userMsg: Message = {
      id: `usr-${Date.now()}`,
      sender: 'user',
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputQuery('');
    setIsTyping(true);

    try {
      const activeEq = equipmentList.find((e) => e.equipmentId === selectedEquipmentId) || equipmentList[0];

      const activeLang = voiceAgent.getState().language;
      const res = await fetch(apiUrl('/api/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: q,
          conversationHistory: messages.map((m) => ({
            role: m.sender === 'user' ? 'user' : 'model',
            text: m.text,
          })),
          contextEquipment: activeEq,
          language: activeLang,
          voiceMode: false,
        }),
      });

      const data = await res.json();
      const replyLang: VoiceLanguage = data.language || activeLang;
      const replyText = data.reply || 'Analysis completed with Plant & Machinery technical rules.';

      const aiMsgId = `ai-${Date.now()}`;
      const aiMsg: Message = {
        id: aiMsgId,
        sender: 'assistant',
        text: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        source: data.source || 'gemini-4-hydrogen',
      };

      setMessages((prev) => [...prev, aiMsg]);

      if (voiceAgent.getState().responseMode === 'audio-text') {
        voiceAgent.speak(replyText, { messageId: aiMsgId, language: replyLang });
      }
    } catch (err) {
      console.error('Chat error:', err);
      const errId = `err-${Date.now()}`;
      const errorMsg: Message = {
        id: errId,
        sender: 'assistant',
        text: `### Technical Guidance
Under Indian site operating conditions, we cross-reference your query with the registered equipment units.
Please ensure equipment model, HMR, error codes, and field symptoms are noted before executing physical interventions. Always apply Lockout/Tagout (LOTO).`,
        timestamp: 'Now',
        source: 'plant-and-machinery-fallback',
      };
      setMessages((prev) => [...prev, errorMsg]);
      if (voiceAgent.getState().responseMode === 'audio-text') {
        voiceAgent.speak(errorMsg.text, { messageId: errId });
      }
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-7.5rem)] sm:h-[calc(100dvh-8.5rem)] min-h-[420px] space-y-3 sm:space-y-4">
      {/* Title & Mode Toggle Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between border-b border-slate-800 pb-3 gap-2.5 sm:gap-3 shrink-0">
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/40">
            <Bot className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <h1 className="text-sm sm:text-lg font-black text-white leading-tight">
                PLANT AND MACHINERY – AI Technical Assistant
              </h1>
              <span className="rounded bg-amber-500 text-slate-950 px-1.5 py-0.5 text-[9px] font-black uppercase shrink-0">
                Voice + Text
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate sm:whitespace-normal">
              Grounded in OEM manuals, hydraulic schematics, and structured Indian infrastructure fleet data
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
          {/* Voice & Reply Language Switcher */}
          <div className="flex items-center rounded-xl bg-slate-950 p-0.5 border border-slate-800 text-[11px]">
            <Globe className="h-3 w-3 text-amber-400 mx-1.5 shrink-0" />
            {(
              [
                { id: 'auto', label: 'Auto' },
                { id: 'bn-IN', label: 'বাংলা' },
                { id: 'hi-IN', label: 'हिन्दी' },
                { id: 'en-IN', label: 'EN' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => voiceAgent.setLanguage(opt.id)}
                className={`px-2 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  voiceState.language === opt.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Dual Response Mode Toggle Switch: "Audio + Text Reply" vs "Text Only" */}
          <div
            className="flex items-center rounded-xl bg-slate-950 p-0.5 border border-slate-800 text-xs"
            role="group"
            aria-label="Response Mode Toggle"
          >
            <button
              type="button"
              onClick={() => {
                voiceAgent.unlockAudio();
                voiceAgent.setResponseMode('audio-text');
              }}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                voiceState.responseMode === 'audio-text'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Speaks every answer aloud and displays text on screen"
            >
              <Volume2 className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>Audio + Text Reply</span>
            </button>
            <button
              type="button"
              onClick={() => voiceAgent.setResponseMode('text-only')}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                voiceState.responseMode === 'text-only'
                  ? 'bg-slate-200 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Silent text-only chat when quiet reading is needed"
            >
              <FileText className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>Text Only</span>
            </button>
          </div>

          {/* Audio Output Mode Switcher: Normal Speaking Mode vs Headphone Mode */}
          <div className="flex items-center rounded-xl bg-slate-950 p-0.5 border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => voiceAgent.setAudioOutputMode('speaker')}
              className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                voiceState.audioOutputMode === 'speaker'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Normal Speaking Mode (No Headphone Required) - Boosted Loudspeaker Gents Voice"
            >
              <Speaker className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Normal Speaker</span>
            </button>
            <button
              type="button"
              onClick={() => voiceAgent.setAudioOutputMode('headphone')}
              className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                voiceState.audioOutputMode === 'headphone'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Headphone Mode - Studio Crisp Gents Voice"
            >
              <Headphones className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Headphone</span>
            </button>
          </div>

          {/* Dedicated Voice & Audio Studio Launcher */}
          {onOpenVoiceAgent && (
            <button
              type="button"
              onClick={() => {
                voiceAgent.unlockAudio();
                onOpenVoiceAgent();
              }}
              className="flex items-center space-x-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-sm hover:from-amber-400 hover:to-amber-500 transition-all cursor-pointer"
              title="Open AI Voice & Audio Studio"
            >
              <Volume2 className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>Voice Studio</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              voiceAgent.stop();
              setMessages([
                {
                  id: 'msg-reset',
                  sender: 'assistant',
                  text: 'Conversation reset. Speak or type your Plant & Machinery question below.',
                  timestamp: 'Just now',
                },
              ]);
            }}
            className="flex items-center space-x-1 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Mic / Audio Diagnostic Banner if any error occurred */}
      {(voiceState.micError || voiceState.audioError) && (
        <div className="flex items-center justify-between rounded-xl border border-red-500/40 bg-red-950/60 px-3 py-2 text-xs text-red-200 shrink-0">
          <div className="flex items-center space-x-2">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
            <span>{voiceState.micError || voiceState.audioError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              voiceAgent.unlockAudio();
              voiceAgent.speak('Speaker output test active.', { messageId: 'chat-speaker-test' });
            }}
            className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400 cursor-pointer shrink-0 ml-2"
          >
            Test Speaker
          </button>
        </div>
      )}

      {/* Messages Thread Container */}
      <div className="flex-1 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-4 shadow-inner">
        {messages.map((m) => {
          const isCurrentMessage = voiceState.currentMessageId === m.id;
          const isThisLoading = isCurrentMessage && voiceState.isLoading;
          const isThisPlaying = isCurrentMessage && voiceState.isPlaying;
          const isThisPaused = isCurrentMessage && voiceState.isPaused;

          return (
            <div
              key={m.id}
              className={`flex items-start space-x-3 ${
                m.sender === 'user' ? 'flex-row-reverse space-x-reverse' : ''
              }`}
            >
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  m.sender === 'user'
                    ? 'bg-amber-500 text-slate-950 font-bold text-xs'
                    : 'bg-slate-800 text-amber-400 border border-amber-500/30'
                }`}
              >
                {m.sender === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </div>

              <div
                className={`max-w-[85%] rounded-2xl p-4 text-xs shadow-md ${
                  m.sender === 'user'
                    ? 'bg-amber-500 text-slate-950 font-medium'
                    : 'bg-slate-950 border border-slate-800 text-slate-200'
                }`}
              >
                <div className="whitespace-pre-wrap leading-relaxed space-y-2">
                  {m.text.split('\n\n').map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>

                <div
                  className={`mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] pt-2.5 border-t ${
                    m.sender === 'user' ? 'border-amber-600 text-slate-900' : 'border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="flex items-center space-x-2">
                    <span>{m.timestamp}</span>
                    {m.source && <span className="font-mono text-slate-500">[{m.source}]</span>}
                    {m.sender === 'assistant' && voiceState.responseMode === 'text-only' && (
                      <span className="inline-flex items-center space-x-1 rounded bg-slate-900 px-1.5 py-0.5 text-[9px] text-slate-400 border border-slate-800">
                        <VolumeX className="h-2.5 w-2.5" />
                        <span>Silent Mode</span>
                      </span>
                    )}
                  </div>

                  {/* Audio Playback Controls on Every AI Message Bubble */}
                  {m.sender === 'assistant' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isThisLoading ? (
                        <>
                          <span className="inline-flex items-center space-x-1 rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-1 text-[10px] font-bold text-amber-300">
                            <Loader2 className="h-2.5 w-2.5 animate-spin" />
                            <span>Generating Audio...</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => voiceAgent.stop()}
                            className="flex items-center space-x-1 rounded-md bg-red-950 border border-red-800 px-2 py-1 text-[10px] font-bold text-red-300 hover:bg-red-900 transition-colors cursor-pointer"
                            title="Stop audio generation"
                          >
                            <Square className="h-2.5 w-2.5 fill-current" />
                            <span>Stop</span>
                          </button>
                        </>
                      ) : isThisPlaying ? (
                        <>
                          <button
                            type="button"
                            onClick={() => voiceAgent.pause()}
                            className="flex items-center space-x-1 rounded-md bg-amber-500 text-slate-950 px-2.5 py-1 text-[10px] font-bold hover:bg-amber-400 transition-colors cursor-pointer"
                            title="Pause voice mid-sentence"
                          >
                            <Pause className="h-2.5 w-2.5 fill-current" />
                            <span>Pause</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => voiceAgent.stop()}
                            className="flex items-center space-x-1 rounded-md bg-red-950 border border-red-800 px-2.5 py-1 text-[10px] font-bold text-red-300 hover:bg-red-900 transition-colors cursor-pointer"
                            title="Stop speaking"
                          >
                            <Square className="h-2.5 w-2.5 fill-current" />
                            <span>Stop</span>
                          </button>
                        </>
                      ) : isThisPaused ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              voiceAgent.unlockAudio();
                              voiceAgent.resume();
                            }}
                            className="flex items-center space-x-1 rounded-md bg-amber-500 text-slate-950 px-2.5 py-1 text-[10px] font-bold hover:bg-amber-400 transition-colors cursor-pointer"
                            title="Resume voice playback"
                          >
                            <Play className="h-2.5 w-2.5 fill-current" />
                            <span>Play</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => voiceAgent.stop()}
                            className="flex items-center space-x-1 rounded-md bg-red-950 border border-red-800 px-2.5 py-1 text-[10px] font-bold text-red-300 hover:bg-red-900 transition-colors cursor-pointer"
                            title="Stop playback"
                          >
                            <Square className="h-2.5 w-2.5 fill-current" />
                            <span>Stop</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            voiceAgent.unlockAudio();
                            voiceAgent.speak(m.text, { messageId: m.id });
                          }}
                          className="flex items-center space-x-1 rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1 text-[10px] font-bold text-amber-400 hover:bg-amber-500 hover:text-slate-950 transition-colors cursor-pointer"
                          title="Play audio response"
                        >
                          <Play className="h-2.5 w-2.5 fill-current" />
                          <span>Play</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          voiceAgent.unlockAudio();
                          voiceAgent.speak(m.text, { messageId: m.id });
                        }}
                        className="flex items-center space-x-1 rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1 text-[10px] font-semibold text-slate-300 hover:border-amber-500/60 hover:text-amber-300 transition-colors cursor-pointer"
                        title="Replay this answer aloud from the beginning"
                      >
                        <RotateCcw className="h-2.5 w-2.5" />
                        <span>Replay Audio</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {isTyping && (
          <div className="flex items-center space-x-2 text-xs text-slate-400 p-2">
            <div className="flex space-x-1">
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-bounce" />
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-bounce [animation-delay:0.2s]" />
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-bounce [animation-delay:0.4s]" />
            </div>
            <span>Plant & Machinery AI is formulating technical recommendations...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Infrastructure Project Vertical Tabs and Prompt Chips */}
      <div className="space-y-1.5 shrink-0">
        <div className="flex items-center space-x-1.5 overflow-x-auto text-[11px] no-scrollbar">
          {(
            [
              { id: 'all', label: 'All Operations' },
              { id: 'nhai', label: '🛣️ NHAI Roads' },
              { id: 'metro', label: '🚇 Metro & TBM' },
              { id: 'bridge', label: '🌉 River Bridges' },
              { id: 'pipeline', label: '🛢️ Pipelines' },
            ] as const
          ).map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setSelectedVertical(v.id)}
              className={`shrink-0 px-2.5 py-0.5 rounded-full font-bold transition-all cursor-pointer ${
                selectedVertical === v.id
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>

        <div className="flex items-center space-x-1.5 overflow-x-auto py-0.5 text-xs no-scrollbar">
          <span className="text-[10px] font-bold uppercase text-slate-500 shrink-0">Tap to Ask:</span>
          {verticalPrompts[selectedVertical]?.map((prompt, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSend(prompt)}
              className="shrink-0 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1 text-[11px] text-slate-300 hover:border-amber-500/50 hover:text-amber-300 transition-colors cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Voice Speak + Text Chat Input Box & Send Button */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="shrink-0 flex items-center space-x-2"
      >
        <div className="relative flex-1 flex items-center">
          <input
            type="text"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            placeholder={
              voiceState.isListening
                ? `Listening (${voiceState.micLevel}% signal)... Speak now and click Stop when done...`
                : voiceState.isTranscribing
                ? 'Transcribing your voice...'
                : 'Type your Plant & Machinery question or click Mic to speak...'
            }
            className={`w-full rounded-xl border bg-slate-900 px-4 py-3 pr-12 text-xs text-white placeholder-slate-500 focus:outline-none transition-all ${
              voiceState.isListening
                ? 'border-red-500 ring-2 ring-red-500/25'
                : 'border-slate-700 focus:border-amber-500 focus:ring-1 focus:ring-amber-500'
            }`}
          />

          <button
            type="button"
            onClick={handleMicToggle}
            disabled={isTyping || voiceState.isTranscribing}
            className={`absolute right-2 p-1.5 rounded-lg transition-colors cursor-pointer ${
              voiceState.isListening
                ? 'bg-red-600 text-white animate-pulse'
                : voiceState.isTranscribing
                ? 'text-amber-400'
                : 'text-slate-400 hover:bg-slate-800 hover:text-amber-400'
            }`}
            title={voiceState.isListening ? 'Stop speaking and send' : 'Speak question using microphone'}
          >
            {voiceState.isTranscribing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : voiceState.isListening ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>
        </div>

        <button
          type="submit"
          disabled={!inputQuery.trim() || isTyping}
          className="flex h-10 items-center justify-center space-x-1.5 rounded-xl bg-amber-500 px-4 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40 transition-colors shadow-md shadow-amber-500/20 cursor-pointer shrink-0"
          title="Send message"
        >
          <Send className="h-4 w-4 stroke-[2.5]" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
};
