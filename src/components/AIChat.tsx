import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowUp,  User, Bot, X } from 'lucide-react';
import { WebGLCanvas, WebGLCanvasRef } from './WebGLCanvas';
import { ImageWithFallback } from './ImageWithFallback';

interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
}

import { AppModule } from '../types';

interface AIChatProps {
  module: AppModule;
  isDark: boolean;
  onClose: () => void;
  userAvatar: string;
  ownerAvatar: string;
}

export const AIChat: React.FC<AIChatProps> = ({ module, isDark, onClose, userAvatar, ownerAvatar }) => {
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
      <div className={`absolute inset-0 transition-all duration-300 ${isDark ? "bg-black/30 backdrop-blur-md" : "bg-black/20 backdrop-blur-md"}`}></div>
      <div className="absolute top-0 left-0 w-full flex flex-col" style={{ height: viewportHeight ? `${viewportHeight}px` : "100dvh" }}>
      <div 
        style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}
        className={`flex items-center justify-between px-5 pb-4 border-b ${isDark ? 'border-white/10 bg-[#090C15]/90' : 'border-gray-200 bg-white/90'} backdrop-blur-md shadow-sm sticky top-0 z-10`}>
        <div className="flex items-center gap-3">
          {module.imageUrl ? (
            <div className="w-10 h-10 rounded-2xl overflow-hidden shadow-sm shrink-0">
              <ImageWithFallback src={module.imageUrl} alt={module.name} fallbackText={module.name.substring(0, 1)} className="w-full h-full object-cover" />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-2xl bg-indigo-500 flex items-center justify-center text-white shadow-sm shrink-0">
              <Bot size={20} />
            </div>
          )}
          <div>
            <h2 className={`font-extrabold text-base leading-tight ${isDark ? 'text-white' : 'text-gray-900'}`}>{module.name}</h2>
            <p className={`text-[11px] font-medium ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`}>AI Study Bot</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className={`p-2 rounded-xl transition-all active:scale-95 ${isDark ? 'hover:bg-white/10 text-gray-300' : 'hover:bg-gray-100 text-gray-600'}`}
        >
          <X size={22} strokeWidth={2.5} />
        </button>
      </div>

      
      <div className="fixed top-0 left-0 w-screen h-[100lvh] z-0 pointer-events-none">
        <WebGLCanvas ref={webGLRef} config={{ waveSpeed: 0.6, waveThickness: 1, waveGlow: 1, particleSpeed: 1 }} />
      </div>
      


      <div className="flex-1 overflow-y-auto relative z-10 p-5 pb-32 space-y-5 scroll-smooth">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} max-w-3xl mx-auto`}>
            <div className={`px-5 py-3.5 rounded-[1.25rem] max-w-[85%] shadow-sm ${
              msg.role === 'user'
                ? 'bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white rounded-br-sm'
                : isDark
                  ? 'bg-[#1C2235] text-gray-100 rounded-bl-sm border border-[#2A3441]'
                  : 'bg-white border border-gray-100 text-gray-800 rounded-bl-sm'
            }`}>
              <div className="markdown-body text-[15.5px] leading-[1.7]">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
              </div>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start max-w-3xl mx-auto">
            <div className={`px-5 py-4 rounded-[1.25rem] ${isDark ? 'bg-[#1C2235] border border-[#2A3441]' : 'bg-white border border-gray-100 shadow-sm'} rounded-bl-sm`}>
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
          className={`max-w-[600px] mx-auto relative flex items-center w-full min-h-[72px] ${isDark ? 'bg-[#2b2d31]/70 backdrop-blur-xl border border-white/10' : 'bg-white/70 backdrop-blur-xl border border-gray-200'} px-6 sm:px-8 shadow-[0_10px_25px_rgba(0,0,0,0.08)] transition-all duration-300`}
          
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message..."
            disabled={isLoading}
            className={`w-full bg-transparent border-none outline-none text-[20px] sm:text-[24px] font-normal ${isDark ? 'text-[#e3e3e3] placeholder:text-[#8f9298]' : 'text-gray-900 placeholder:text-gray-400'} pr-12`}
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className={`absolute right-3 sm:right-4 w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-95 ${
              input.trim() && !isLoading
                ? 'bg-indigo-600 text-white shadow-md hover:bg-indigo-700'
                : 'bg-transparent text-gray-500'
            }`}
          >
            <ArrowUp size={24} strokeWidth={2.5} className="" />
          </button>
        </form>
      </div>
    </div>
    </div>
    </>
  );
};
