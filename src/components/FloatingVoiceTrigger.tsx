import React, { useState, useEffect } from 'react';
import { Mic, Volume2, Square, Loader2 } from 'lucide-react';
import { voiceAgent, VoiceState } from '../utils/voiceAgent';

interface FloatingVoiceTriggerProps {
  onOpenVoiceAgent: () => void;
}

export const FloatingVoiceTrigger: React.FC<FloatingVoiceTriggerProps> = ({ onOpenVoiceAgent }) => {
  const [voiceState, setVoiceState] = useState<VoiceState>(voiceAgent.getState());

  useEffect(() => {
    const unsubscribe = voiceAgent.subscribe((state) => {
      setVoiceState(state);
    });
    return () => unsubscribe();
  }, []);

  return (
    <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-40 flex items-center space-x-2">
      {/* Active Listening / Transcribing / Speech Bar */}
      {voiceState.isListening ? (
        <div className="hidden sm:flex items-center space-x-2.5 rounded-full border border-red-500/60 bg-slate-900/95 px-4 py-2 text-xs shadow-2xl backdrop-blur-md">
          <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-ping" />
          <span className="font-semibold text-red-300 truncate max-w-[180px]">
            {voiceState.micLevel > 10 ? 'Capturing your voice...' : 'Listening to your voice...'}
          </span>
          <button
            type="button"
            onClick={() => voiceAgent.stopListening()}
            className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-red-500 transition-colors cursor-pointer"
          >
            Stop
          </button>
        </div>
      ) : voiceState.isTranscribing ? (
        <div className="hidden sm:flex items-center space-x-2 rounded-full border border-amber-500/50 bg-slate-900/95 px-4 py-2 text-xs shadow-2xl backdrop-blur-md">
          <Loader2 className="h-3.5 w-3.5 text-amber-400 animate-spin" />
          <span className="font-semibold text-amber-300">Processing voice...</span>
        </div>
      ) : voiceState.isPlaying ? (
        <div className="hidden sm:flex items-center space-x-2.5 rounded-full border border-amber-500/50 bg-slate-900/95 px-4 py-2 text-xs shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-2">
          <div className="flex space-x-0.5 items-center">
            <span className="h-3 w-1 rounded-full bg-amber-400 animate-bounce" />
            <span className="h-4 w-1 rounded-full bg-amber-400 animate-bounce [animation-delay:0.15s]" />
            <span className="h-2 w-1 rounded-full bg-amber-400 animate-bounce [animation-delay:0.3s]" />
          </div>
          <span className="font-semibold text-slate-200 truncate max-w-[180px]">
            AI Speaking on {voiceState.audioOutputMode === 'speaker' ? 'Speaker' : 'Headphone'}...
          </span>
          <button
            type="button"
            onClick={() => voiceAgent.stop()}
            className="rounded-full bg-red-950 p-1 text-red-300 hover:bg-red-900 transition-colors cursor-pointer"
            title="Stop Audio"
          >
            <Square className="h-3 w-3" />
          </button>
        </div>
      ) : null}

      {/* Main Trigger Orb */}
      <button
        type="button"
        onClick={() => {
          voiceAgent.unlockAudio();
          onOpenVoiceAgent();
        }}
        className={`group relative flex h-13 w-13 items-center justify-center rounded-full shadow-2xl transition-all duration-300 cursor-pointer ${
          voiceState.isListening
            ? 'bg-red-600 ring-4 ring-red-500/40 text-white animate-pulse'
            : voiceState.isPlaying
            ? 'bg-gradient-to-tr from-amber-500 via-orange-500 to-amber-600 ring-4 ring-amber-500/30 text-slate-950'
            : 'bg-gradient-to-tr from-amber-500 via-orange-500 to-amber-600 hover:scale-105 text-slate-950 shadow-amber-500/30'
        }`}
        title="Open AI Voice & Speaker Assistant Desk"
      >
        {voiceState.isPlaying ? (
          <Volume2 className="h-6 w-6 stroke-[2.5] animate-pulse" />
        ) : (
          <Mic className="h-6 w-6 stroke-[2.5]" />
        )}

        {/* Badge */}
        <span className="absolute -top-1 -right-1 flex h-4 w-4">
          <span
            className={`relative inline-flex h-4 w-4 rounded-full text-[9px] font-black items-center justify-center ring-2 ring-slate-950 ${
              voiceState.isListening
                ? 'bg-red-500 text-white'
                : 'bg-amber-500 text-slate-950'
            }`}
          >
            AI
          </span>
        </span>
      </button>
    </div>
  );
};
