import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowUp, User, Bot, X, ArrowLeft, MoreVertical, Paperclip } from 'lucide-react';
import { WebGLCanvas, WebGLCanvasRef } from './WebGLCanvas';
import { ImageWithFallback } from './ImageWithFallback';

interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
}

import { AppModule } from '../types';

interface AIChatProps {
  userName: string;
  module: AppModule;
  isDark: boolean;
  onClose: () => void;
  userAvatar: string;
  ownerAvatar: string;
}

export const AIChat: React.FC<AIChatProps> = ({ module, isDark, onClose, userAvatar, ownerAvatar, userName }) => {
  const [messages, setMessages] = useState<Message[]>([
    { id: '1', role: 'model', text: `Hello! I am ${module.name}. I am an advanced AI Study Bot. How can I help you today?` }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [viewportHeight, setViewportHeight] = useState(typeof window !== "undefined" ? window.innerHeight : 0);
  const webGLRef = useRef<WebGLCanvasRef>(null);
  const isKeyboardOpen = typeof window !== "undefined" && window.innerHeight - viewportHeight > 50;

  useEffect(() => {
    // Trigger shockwave after a tiny delay to ensure canvas is ready
    const timer = setTimeout(() => {
      if (webGLRef.current) {
        // center bottom relative to screen: x=0.5, y=0.85 (approx for bottom-32)
        const yPos = 0.15;
        webGLRef.current.triggerShockwave(0.5, yPos);
      }
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);


  useEffect(() => {
    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = `-${window.scrollY}px`;
    document.body.style.width = '100%';
    
    const handleResize = () => {
      if (window.visualViewport) {
        setViewportHeight(window.visualViewport.height);
      } else {
        setViewportHeight(window.innerHeight);
      }
    };
    
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleResize);
      handleResize();
    } else {
      window.addEventListener('resize', handleResize);
      handleResize();
    }
    
    return () => {
      document.body.style.overflow = '';
      const scrollY = document.body.style.top;
      document.body.style.position = '';
      document.body.style.top = '';
      window.scrollTo(0, parseInt(scrollY || '0') * -1);
      document.body.style.width = '';
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleResize);
      } else {
        window.removeEventListener('resize', handleResize);
      }
    };
  }, []);



  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: Message = { id: Date.now().toString(), role: 'user', text: input.trim() };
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
          history: messages.map(m => ({ role: m.role, text: m.text }))
        })
      });

      if (response.ok) {
        const data = await response.json();
        const aiMessage: Message = { id: Date.now().toString() + 'ai', role: 'model', text: data.text };
        setMessages(prev => [...prev, aiMessage]);
      } else {
        const errData = await response.json();
        setMessages(prev => [...prev, { id: Date.now().toString() + 'err', role: 'model', text: `Error: ${errData.error || 'Failed to get response'}` }]);
      }
    } catch (error) {
      setMessages(prev => [...prev, { id: Date.now().toString() + 'err', role: 'model', text: 'Network error. Please try again.' }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
  

    <div className="fixed inset-0 z-[100]">
      <div className={`absolute inset-0 transition-all duration-300 ${isDark ? "bg-[#090C15]/50 backdrop-blur-[40px]" : "bg-[#f4f6f9]/60 backdrop-blur-[40px]"}`}></div>
      <div className="absolute top-0 left-0 w-full flex flex-col" style={{ height: viewportHeight ? `${viewportHeight}px` : "100dvh" }}>
      <div 
        style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}
        className="flex items-center justify-between px-4 pb-2 sticky top-0 z-10"
      >
        {/* Left Circle (Back/Close) */}
        <button
          onClick={onClose}
          className={`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-xl transition-all active:scale-95 ${
            isDark 
              ? 'bg-[#1C2235]/80 text-gray-200 border border-white/5 shadow-[0_4px_20px_rgba(0,0,0,0.3)]' 
              : 'bg-white/80 text-gray-700 border border-gray-200/60 shadow-[0_4px_20px_rgba(0,0,0,0.06)]'
          }`}
        >
          <ArrowLeft size={22} strokeWidth={2.5} />
        </button>

        {/* Center Capsule */}
        <div className={`flex-1 mx-3 flex items-center gap-3 pl-[1px] pr-4 py-[1px] rounded-full backdrop-blur-xl transition-all ${
          isDark
            ? 'bg-[#1C2235]/80 border border-white/5 shadow-[0_4px_20px_rgba(0,0,0,0.3)]'
            : 'bg-white/80 border border-gray-200/60 shadow-[0_4px_20px_rgba(0,0,0,0.06)]'
        }`}>
          {module.imageUrl ? (
            <div className="w-[40px] h-[40px] rounded-full overflow-hidden shrink-0 shadow-sm">
              <ImageWithFallback src={module.imageUrl} alt={module.name} fallbackText={module.name.substring(0, 1)} className="w-full h-full object-cover" />
            </div>
          ) : (
            <div className="w-[40px] h-[40px] rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white shrink-0 shadow-sm">
              <Bot size={20} />
            </div>
          )}
          <div className="flex flex-col justify-center">
            <h2 className={`font-bold text-[14.5px] leading-tight ${isDark ? 'text-white' : 'text-gray-900'}`}>{module.name}</h2>
            <p className={`text-[11px] font-medium leading-tight ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`}>online</p>
          </div>
        </div>

        {/* Right Circle (Options) */}
        <button
          className={`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-xl transition-all active:scale-95 ${
            isDark 
              ? 'bg-[#1C2235]/80 text-gray-200 border border-white/5 shadow-[0_4px_20px_rgba(0,0,0,0.3)]' 
              : 'bg-white/80 text-gray-700 border border-gray-200/60 shadow-[0_4px_20px_rgba(0,0,0,0.06)]'
          }`}
        >
          <MoreVertical size={22} strokeWidth={2.5} />
        </button>
      </div>

      
      <div className="fixed top-0 left-0 w-screen h-[100lvh] z-0 pointer-events-none">
        <WebGLCanvas ref={webGLRef} config={{ waveSpeed: 0.6, waveThickness: 1, waveGlow: 1, particleSpeed: 1 }} />
      </div>
      


      <div className="flex-1 overflow-y-auto relative z-10 p-5 pb-32 space-y-5 scroll-smooth">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} w-full max-w-5xl mx-auto`}>
            <div className={`px-5 py-3.5 rounded-[1.25rem] ${msg.role === 'user' ? 'max-w-[85%]' : 'max-w-full w-full'} shadow-sm ${
              msg.role === 'user'
                ? 'bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white rounded-br-sm'
                : isDark
                  ? 'bg-transparent text-gray-100 !shadow-none !px-2'
                  : 'bg-transparent text-gray-900 !shadow-none !px-2'
            }`}>
              <div className="markdown-body text-[15.5px] leading-[1.7]">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
              </div>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start w-full max-w-5xl mx-auto">
            <div className={`px-5 py-4 ${isDark ? 'bg-transparent' : 'bg-transparent'} rounded-bl-sm`}>
              <div className="flex gap-1.5">
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce"></div>
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0.15s' }}></div>
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0.3s' }}></div>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div 
        style={{ paddingBottom: isKeyboardOpen ? '4px' : 'calc(env(safe-area-inset-bottom, 24px) + 6px)' }}
        className="absolute bottom-0 left-0 right-0 p-4 z-20 pointer-events-none">
        <form 
          style={{ pointerEvents: "auto", borderRadius: input.length > 40 ? "24px" : "50px" }}
          onSubmit={handleSend} 
          className={`max-w-[700px] mx-auto relative flex items-center gap-2 w-full min-h-[64px] sm:min-h-[72px] ${isDark ? 'bg-[#1C2235]/90 border-indigo-500/30' : 'bg-white/90 border-indigo-500/30'} backdrop-blur-2xl border pl-2 pr-2 shadow-[0_0_30px_rgba(99,102,241,0.2)] ring-1 ring-indigo-500/20 transition-all duration-300`}
        >
          <button type="button" className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center shrink-0 transition-all ${isDark ? 'text-gray-400 hover:text-gray-200 hover:bg-white/5' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-100'}`}>
            <Paperclip size={22} strokeWidth={2} />
          </button>
          
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message"
            disabled={isLoading}
            className={`flex-1 bg-transparent border-none outline-none text-[17px] sm:text-[19px] font-normal ${isDark ? 'text-white placeholder:text-[#8f9298]' : 'text-gray-900 placeholder:text-gray-500'} py-2`}
          />

          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 ${
              input.trim() && !isLoading
                ? 'bg-[#007AFF] text-white shadow-md hover:bg-blue-600'
                : 'bg-transparent text-gray-500'
            }`}
          >
            <ArrowUp size={24} strokeWidth={2.5} />
          </button>
        </form>
      </div>
    </div>
    </div>
    </>
  );
};
