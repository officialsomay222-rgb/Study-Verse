import React, { useState, useRef, useEffect, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowUp, Bot, ArrowLeft, MoreVertical, Copy, Check, Download, Mic, MicOff, Sparkles, RefreshCw } from 'lucide-react';
import { WebGLCanvas, WebGLCanvasRef } from './WebGLCanvas';
import { ImageWithFallback } from './ImageWithFallback';
import { AppModule } from '../types';
import { isDoomLoadingActive } from '../utils/dynamicCache';

interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp?: number;
}

interface AIChatProps {
  userName: string;
  module: AppModule;
  isDark: boolean;
  onClose: () => void;
  userAvatar: string;
  ownerAvatar: string;
}

const QUICK_SUGGESTIONS = [
  { label: '💡 Explain simply', prompt: 'Can you explain this complex concept simply with an analogy?' },
  { label: '📝 Quiz me', prompt: 'Create a 3-question multiple choice quiz on this topic to test my understanding.' },
  { label: '⚡ Study summary', prompt: 'Provide a structured study summary with bullet points and key takeaways.' },
  { label: '💻 Code example', prompt: 'Show me a clean, well-commented code example demonstrating this.' },
];

export const AIChat: React.FC<AIChatProps> = ({ module, isDark, onClose, userAvatar, ownerAvatar, userName }) => {
  const cacheKey = `manus_chat_history_${module.id}`;
  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      const saved = localStorage.getItem(cacheKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return [
      {
        id: '1',
        role: 'model',
        text: `Hello ${userName || 'friend'}! I am **Manus AI**, your personal 24/7 AI tutor and research companion.\n\nAsk me anything about your studies, projects, concepts, or code — I am ready to help you excel!`,
        timestamp: Date.now(),
      }
    ];
  });

  // Dynamically cache chat messages
  useEffect(() => {
    if (messages.length > 0) {
      try {
        localStorage.setItem(cacheKey, JSON.stringify(messages));
      } catch {
        // ignore
      }
    }
  }, [messages, cacheKey]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const webGLRef = useRef<WebGLCanvasRef>(null);

  const [viewportHeight, setViewportHeight] = useState(
    typeof window !== "undefined" ? (window.visualViewport ? window.visualViewport.height : window.innerHeight) : 0
  );

  const isKeyboardOpen = typeof window !== "undefined" && window.innerHeight - viewportHeight > 60;

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 120) + 'px';
    }
  }, [input]);

  // Initial subtle shockwave
  useEffect(() => {
    const timer = setTimeout(() => {
      if (webGLRef.current) {
        webGLRef.current.triggerShockwave(0.5, 0.2);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, []);

  const scrollToBottom = useCallback(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior: 'smooth'
      });
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // Viewport tracking for mobile keyboards
  useEffect(() => {
    const handleResize = () => {
      if (window.visualViewport) {
        setViewportHeight(window.visualViewport.height);
      } else {
        setViewportHeight(window.innerHeight);
      }
    };
    
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleResize);
    } else {
      window.addEventListener('resize', handleResize);
    }
    
    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleResize);
      } else {
        window.removeEventListener('resize', handleResize);
      }
    };
  }, []);

  // Voice speech-to-text handler
  const handleToggleVoice = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Speech recognition is not supported in this browser. Please type your message.");
      return;
    }

    if (isListening) {
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) {
          setInput(prev => (prev ? `${prev} ${transcript}` : transcript));
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch (err) {
      console.warn("Speech recognition error:", err);
      setIsListening(false);
    }
  };

  const handleCopyMessage = (text: string, id: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  const handleClearChat = () => {
    setMessages([
      {
        id: Date.now().toString(),
        role: 'model',
        text: `Chat cleared! How can I assist you right now, ${userName || 'friend'}?`,
        timestamp: Date.now(),
      }
    ]);
    setIsMenuOpen(false);
  };

  const handleExportChat = () => {
    const chatText = messages
      .map(m => `### ${m.role === 'user' ? (userName || 'User') : 'Manus AI'}\n${m.text}\n`)
      .join('\n---\n\n');
    
    const blob = new Blob([chatText], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Manus_AI_Chat_${Date.now()}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setIsMenuOpen(false);
  };

  const handleSendText = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      text: trimmed,
      timestamp: Date.now(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userName: userName,
          message: userMessage.text,
          history: messages.slice(-10).map(m => ({ role: m.role, text: m.text }))
        })
      });

      if (response.ok) {
        const data = await response.json();
        const aiMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'model',
          text: data.text,
          timestamp: Date.now(),
        };
        setMessages(prev => [...prev, aiMessage]);
      } else {
        const errData = await response.json().catch(() => ({}));
        setMessages(prev => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            role: 'model',
            text: `⚠️ **Notice**: ${errData.error || 'Temporary connectivity delay. Please retry.'}`,
            timestamp: Date.now(),
          }
        ]);
      }
    } catch {
      setMessages(prev => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: 'model',
          text: `⚠️ Network hiccup. Please check your internet connection and ask again.`,
          timestamp: Date.now(),
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col h-[100dvh] overflow-hidden select-none"
      style={{ height: viewportHeight ? `${viewportHeight}px` : "100dvh" }}
    >
      {/* Background layer */}
      <div className={`absolute inset-0 transition-all duration-300 ${isDark ? "bg-[#080B14]" : "bg-[#F7F9FD]"}`} />
      
      {/* WebGL Ambient Canvas - Stripped under Doomloading to save GPU memory on low-end phones */}
      {!isDoomLoadingActive() && (
        <div className="absolute inset-0 w-full h-full z-0 pointer-events-none opacity-60">
          <WebGLCanvas ref={webGLRef} config={{ waveSpeed: 0.8, waveThickness: 1, waveGlow: 1, particleSpeed: 1 }} />
        </div>
      )}

      {/* Top Floating Liquid Glass Header */}
      <header
        style={{ paddingTop: 'max(env(safe-area-inset-top), 14px)' }}
        className="absolute top-0 left-0 right-0 flex items-center justify-between px-4 pb-2.5 z-30 pointer-events-auto"
      >
        {/* Back Button */}
        <button
          onClick={onClose}
          aria-label="Back to Portal"
          className={`w-11 h-11 rounded-full flex items-center justify-center liquid-glass-surface liquid-specular-rim transition-all active:scale-95 ${
            isDark 
              ? 'bg-[#0E1528]/80 text-gray-200 border border-white/15 shadow-[0_4px_20px_rgba(0,0,0,0.45)]' 
              : 'bg-white/85 text-gray-700 border border-white/90 shadow-[0_4px_20px_rgba(99,102,241,0.12)]'
          }`}
        >
          <ArrowLeft size={20} strokeWidth={2.5} />
        </button>

        {/* Center Capsule */}
        <div className={`flex-1 mx-3 flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full liquid-glass-surface liquid-specular-rim transition-all ${
          isDark
            ? 'bg-[#0E1528]/85 border border-white/15 shadow-[0_4px_20px_rgba(0,0,0,0.45)]'
            : 'bg-white/85 border border-white/90 shadow-[0_4px_20px_rgba(99,102,241,0.1)]'
        }`}>
          {module.imageUrl ? (
            <div className="w-[36px] h-[36px] rounded-full overflow-hidden shrink-0 shadow-sm border border-white/20">
              <ImageWithFallback src={module.imageUrl} alt={module.name} fallbackText="M" className="w-full h-full object-cover" />
            </div>
          ) : (
            <div className="w-[36px] h-[36px] rounded-full bg-gradient-to-tr from-indigo-500 to-cyan-400 flex items-center justify-center text-white shrink-0 shadow-sm">
              <Bot size={18} />
            </div>
          )}
          <div className="flex flex-col justify-center min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className={`font-bold text-[14px] truncate leading-tight ${isDark ? 'text-white' : 'text-gray-900'}`}>
                {module.name || 'Manus AI'}
              </h2>
              <span className="inline-flex items-center px-1.5 py-0.2 text-[9px] font-black rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                PRO
              </span>
            </div>
            <p className="text-[10.5px] font-medium leading-tight text-emerald-400 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              Gemini 3.8 Flash • Online
            </p>
          </div>
        </div>

        {/* Options Menu Button */}
        <div className="relative">
          <button
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            aria-label="Options"
            className={`w-11 h-11 rounded-full flex items-center justify-center liquid-glass-surface liquid-specular-rim transition-all active:scale-95 ${
              isDark 
                ? 'bg-[#0E1528]/80 text-gray-200 border border-white/15 shadow-[0_4px_20px_rgba(0,0,0,0.45)]' 
                : 'bg-white/85 text-gray-700 border border-white/90 shadow-[0_4px_20px_rgba(99,102,241,0.12)]'
            }`}
          >
            <MoreVertical size={20} strokeWidth={2.5} />
          </button>
          
          {isMenuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setIsMenuOpen(false)}></div>
              <div className={`absolute right-0 top-13 w-52 rounded-2xl shadow-2xl z-50 overflow-hidden border backdrop-blur-2xl liquid-glass-surface ${
                isDark ? 'bg-[#12192E]/95 border-white/15' : 'bg-white/95 border-gray-200/80'
              }`}>
                <button 
                  onClick={handleExportChat}
                  className={`w-full flex items-center gap-2.5 px-4 py-3 text-xs font-semibold transition-colors ${
                    isDark ? 'text-gray-200 hover:bg-white/10' : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <Download size={15} />
                  Export Chat (.md)
                </button>
                <button 
                  onClick={handleClearChat}
                  className={`w-full flex items-center gap-2.5 px-4 py-3 text-xs font-semibold border-t transition-colors ${
                    isDark ? 'text-rose-400 border-white/10 hover:bg-rose-500/10' : 'text-rose-600 border-gray-100 hover:bg-rose-50'
                  }`}
                >
                  <RefreshCw size={15} />
                  Clear Conversation
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Messages Scroll View */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto overscroll-none z-10 px-4 pt-24 pb-36 space-y-4"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} w-full max-w-4xl mx-auto items-end gap-2.5`}
          >
            <div
              className={`group relative px-4.5 py-3.5 rounded-[1.4rem] transition-all ${
                msg.role === 'user'
                  ? 'max-w-[85%] bg-gradient-to-tr from-indigo-600 via-indigo-600 to-indigo-500 text-white rounded-br-xs shadow-[0_6px_20px_rgba(79,70,229,0.35)]'
                  : isDark
                  ? 'max-w-full w-full bg-[#11172A]/85 border border-white/10 text-gray-100 rounded-bl-xs shadow-[0_8px_25px_rgba(0,0,0,0.35)]'
                  : 'max-w-full w-full bg-white/90 border border-gray-200/80 text-gray-900 rounded-bl-xs shadow-[0_6px_22px_rgba(99,102,241,0.08)]'
              }`}
            >
              <div className="markdown-body text-[14.5px] sm:text-[15.5px] leading-[1.65]">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {msg.text}
                </ReactMarkdown>
              </div>

              {/* Copy button for AI replies */}
              {msg.role === 'model' && (
                <div className="flex items-center justify-end gap-2 mt-2 pt-2 border-t border-white/5">
                  <button
                    onClick={() => handleCopyMessage(msg.text, msg.id)}
                    className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md transition-all ${
                      isDark ? 'text-gray-400 hover:text-white bg-white/5' : 'text-gray-500 hover:text-gray-900 bg-black/5'
                    }`}
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check size={12} className="text-emerald-400" />
                        <span className="text-emerald-400">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy size={12} />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex justify-start w-full max-w-4xl mx-auto">
            <div className={`px-4 py-3 rounded-2xl ${isDark ? 'bg-[#11172A]/80 border border-white/10' : 'bg-white/80 border border-gray-200'}`}>
              <div className="flex items-center gap-2">
                <Sparkles size={14} className="text-indigo-400 animate-spin" />
                <span className="text-xs font-semibold text-indigo-400">Manus AI is thinking...</span>
                <div className="flex items-center gap-1 ml-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce" style={{ animationDelay: '0s' }} />
                  <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce" style={{ animationDelay: '0.2s' }} />
                  <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce" style={{ animationDelay: '0.4s' }} />
                </div>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Floating Bottom Input Dock with Quick Action Pills */}
      <footer
        style={{ paddingBottom: isKeyboardOpen ? '10px' : 'calc(env(safe-area-inset-bottom, 16px) + 8px)' }}
        className="absolute bottom-0 left-0 right-0 p-3 z-20 pointer-events-none"
      >
        <div className="w-full max-w-[680px] mx-auto flex flex-col gap-2">
          {/* Quick Starter Suggestions Bar (Horizontal Scrollable) */}
          {messages.length <= 2 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pointer-events-auto px-1 py-0.5">
              {QUICK_SUGGESTIONS.map((item, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSendText(item.prompt)}
                  disabled={isLoading}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border backdrop-blur-xl liquid-glass-surface transition-all active:scale-95 ${
                    isDark
                      ? 'bg-[#10172B]/85 border-white/15 text-gray-200 hover:border-indigo-400/60'
                      : 'bg-white/85 border-gray-200/90 text-gray-700 hover:border-indigo-500'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          {/* Liquid Glass Input Capsule */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendText(input);
            }}
            className={`pointer-events-auto relative flex items-end w-full min-h-[58px] rounded-[1.75rem] ${
              isDark
                ? 'bg-[#10172B]/90 border border-white/15 shadow-[0_12px_40px_rgba(0,0,0,0.6)]'
                : 'bg-white/90 border border-gray-200/90 shadow-[0_10px_35px_rgba(99,102,241,0.12)]'
            } backdrop-blur-2xl liquid-glass-surface overflow-hidden`}
          >
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (input.trim() && !isLoading) handleSendText(input);
                }
              }}
              placeholder="Ask Manus AI anything..."
              disabled={isLoading}
              rows={1}
              style={{ minHeight: '58px' }}
              className={`flex-1 bg-transparent border-none outline-none text-[15.5px] font-normal ${
                isDark ? 'text-white placeholder:text-gray-400' : 'text-gray-900 placeholder:text-gray-500'
              } py-4.5 pl-5 pr-22 resize-none overflow-y-auto max-h-[130px]`}
            />

            {/* Mic / Voice Button */}
            <button
              type="button"
              onClick={handleToggleVoice}
              title={isListening ? "Listening..." : "Voice input"}
              className={`absolute right-13 bottom-2.5 w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                isListening
                  ? 'bg-rose-500 text-white animate-pulse shadow-[0_0_12px_rgba(244,63,94,0.6)]'
                  : isDark
                  ? 'text-gray-400 hover:text-white'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              {isListening ? <MicOff size={18} /> : <Mic size={18} />}
            </button>

            {/* Send Arrow Button */}
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              aria-label="Send message"
              className={`absolute right-2.5 bottom-2.5 w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-95 ${
                input.trim() && !isLoading
                  ? 'bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white shadow-[0_0_14px_rgba(99,102,241,0.6)]'
                  : 'bg-transparent text-gray-500 opacity-40'
              }`}
            >
              <ArrowUp size={19} strokeWidth={2.6} />
            </button>
          </form>
        </div>
      </footer>
    </div>
  );
};
