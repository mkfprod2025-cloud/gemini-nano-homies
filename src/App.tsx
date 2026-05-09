import React, { useState, useEffect, useRef } from 'react';
import { Send, Trash2, Cpu, Settings2, RefreshCw } from 'lucide-react';

declare global {
  interface Window {
    ai?: {
      languageModel?: {
        capabilities: () => Promise<{ available: 'no' | 'readily' | 'after-download' }>;
        create: (options?: { temperature?: number; topK?: number }) => Promise<any>;
      };
      assistant?: any;
    };
  }
}

type Message = {
  role: 'user' | 'assistant';
  text: string;
};

export default function App() {
  const [status, setStatus] = useState<'checking' | 'unsupported' | 'not_downloaded' | 'ready' | 'error' | 'iframe'>('checking');
  const [temperature, setTemperature] = useState(0.7);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  
  const chatRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<any>(null);

  useEffect(() => {
    initNano();
    
    return () => {
      if (sessionRef.current) {
        sessionRef.current.destroy?.();
      }
    };
  }, []);

  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [messages, isGenerating]);

  const initNano = async () => {
    setStatus('checking');
    // Délai artificiel pour donner un retour visuel lors du clic sur le bouton
    await new Promise(resolve => setTimeout(resolve, 600));

    if (typeof window === 'undefined') return;

    try {
      if (window !== window.parent) {
        setStatus('iframe');
        return;
      }
    } catch (e) {
      setStatus('iframe');
      return;
    }

    const aiObj = (window as any).ai || (navigator as any).ai || (window as any).model;
    if (!aiObj || (!aiObj.languageModel && !aiObj.assistant && !aiObj.createTextSession)) {
      setStatus('unsupported');
      return;
    }

    try {
      // Support for newer API iterations if languageModel doesn't exist
      const lModel = aiObj.languageModel || aiObj.assistant || aiObj; 
      
      const capabilities = await (typeof lModel.capabilities === 'function' ? lModel.capabilities() : lModel.available());
      if (capabilities.available === 'no' || capabilities === 'no') {
        setStatus('not_downloaded');
        return;
      }
      setStatus('ready');
    } catch (error) {
      console.error(error);
      setStatus('error');
    }
  };

  const getSession = async () => {
    const aiObj = (window as any).ai || (navigator as any).ai || (window as any).model;
    const lModel = aiObj?.languageModel || aiObj?.assistant || aiObj;
    if (!sessionRef.current && lModel && typeof lModel.create === 'function') {
      sessionRef.current = await lModel.create({
        temperature,
        topK: 3
      });
    } else if (!sessionRef.current && lModel && typeof lModel.createTextSession === 'function') {
      sessionRef.current = await lModel.createTextSession();
    }
    return sessionRef.current;
  };

  const handleSend = async () => {
    const prompt = input.trim();
    if (!prompt || isGenerating || status !== 'ready') return;

    setInput('');
    setMessages(prev => [...prev, { role: 'user', text: prompt }]);
    setIsGenerating(true);

    try {
      const session = await getSession();
      const stream = session.promptStreaming(prompt);
      
      let fullResponse = "";
      setMessages(prev => [...prev, { role: 'assistant', text: '' }]);
      
      for await (const chunk of stream) {
        fullResponse = chunk;
        setMessages(prev => {
          const newMessages = [...prev];
          newMessages[newMessages.length - 1].text = fullResponse;
          return newMessages;
        });
      }
    } catch (err: any) {
      console.error("AI Error:", err);
      setMessages(prev => [...prev, { role: 'assistant', text: `Erreur : ${err.message || 'Une erreur est survenue'}` }]);
      sessionRef.current = null;
    } finally {
      setIsGenerating(false);
    }
  };

  const handleClear = () => {
    setMessages([]);
    if (sessionRef.current) {
      try { sessionRef.current.destroy?.(); } catch(e) {}
      sessionRef.current = null;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const StatusBadge = () => {
    switch (status) {
      case 'checking': return <div className="px-4 py-1 rounded-full text-xs font-bold bg-yellow-500/10 text-yellow-500 border border-yellow-500/20">Vérification...</div>;
      case 'iframe': return <div className="px-4 py-1 rounded-full text-xs font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20">Nouvel Onglet Requis</div>;
      case 'unsupported': return <div className="px-4 py-1 rounded-full text-xs font-bold bg-red-500/10 text-red-400 border border-red-500/20">Non supporté</div>;
      case 'not_downloaded': return <div className="px-4 py-1 rounded-full text-xs font-bold bg-orange-500/10 text-orange-400 border border-orange-500/20">Modèle non téléchargé</div>;
      case 'ready': return <div className="px-4 py-1 rounded-full text-xs font-bold bg-green-500/10 text-green-400 border border-green-500/20">Prêt (Local)</div>;
      case 'error': return <div className="px-4 py-1 rounded-full text-xs font-bold bg-red-500/10 text-red-400 border border-red-500/20">Erreur d'initialisation</div>;
      default: return null;
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 p-4 md:p-10 font-sans text-neutral-200">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="bg-neutral-900/80 border border-yellow-500/20 backdrop-blur-md rounded-2xl p-6 mb-6 shadow-2xl flex flex-col md:flex-row gap-4 justify-between items-center sm:items-start md:items-center">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-gradient-to-br from-yellow-600 to-yellow-400 rounded-xl text-neutral-950 shadow-lg shadow-yellow-500/20">
              <Cpu size={28} />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-yellow-500 tracking-tight">Gemini Nano Dashboard</h1>
              <p className="text-sm text-neutral-400">IA locale s'exécutant dans votre navigateur</p>
            </div>
          </div>
          <StatusBadge />
        </div>

        {/* Main Interface */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          
          {/* Sidebar Controls */}
          <div className="bg-neutral-900/80 border border-yellow-500/20 backdrop-blur-md rounded-2xl p-6 shadow-xl h-fit flex flex-col gap-6">
            <div className="flex items-center gap-2 text-yellow-500 border-b border-neutral-800 pb-3">
              <Settings2 size={20} />
              <h2 className="font-semibold">Configuration</h2>
            </div>
            
            <div className="space-y-6">
              <div>
                <label className="flex justify-between text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-3">
                  <span>Température</span>
                  <span className="text-yellow-500 font-bold">{temperature.toFixed(1)}</span>
                </label>
                <input 
                  type="range" 
                  min="0.1" 
                  max="1.0" 
                  step="0.1" 
                  value={temperature} 
                  onChange={(e) => {
                    setTemperature(parseFloat(e.target.value));
                    sessionRef.current = null; // reset session when config changes
                  }}
                  className="w-full h-2 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-yellow-500 focus:outline-none focus:ring-2 focus:ring-yellow-500/50"
                />
                <p className="text-[10px] text-neutral-500 mt-2 text-center">Détermine la créativité des réponses</p>
              </div>
              
              <button 
                onClick={handleClear}
                className="w-full py-2.5 px-4 bg-neutral-950 border border-neutral-800 rounded-xl text-sm font-medium text-neutral-300 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30 transition-colors flex items-center justify-center gap-2"
              >
                <Trash2 size={16} />
                Effacer l'historique
              </button>

              <button 
                onClick={initNano}
                className="w-full py-2.5 px-4 bg-neutral-950 border border-neutral-800 rounded-xl text-sm font-medium text-neutral-300 hover:bg-yellow-500/10 hover:text-yellow-500 hover:border-yellow-500/30 transition-colors flex items-center justify-center gap-2"
              >
                <RefreshCw size={16} />
                Revérifier l'API
              </button>

              <div className="bg-yellow-500/5 p-4 rounded-xl border border-yellow-500/10 mt-4">
                <h4 className="text-xs font-bold text-yellow-500 mb-1 uppercase tracking-wide">Confidentialité</h4>
                <p className="text-[11px] text-neutral-400 leading-relaxed">
                  Ce dashboard utilise le modèle embarqué dans Chrome. L'inférence est 100% locale, vos données ne quittent pas cet appareil.
                </p>
              </div>
            </div>
          </div>

          {/* Chat / Prompt Area */}
          <div className="md:col-span-2 flex flex-col gap-4">
            <div 
              ref={chatRef}
              className="bg-neutral-900/80 border border-yellow-500/20 backdrop-blur-md rounded-2xl p-6 shadow-xl h-[500px] overflow-y-auto flex flex-col gap-4 scroll-smooth"
            >
              {status === 'iframe' ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-4">
                  <div className="w-16 h-16 bg-blue-500/10 rounded-full flex items-center justify-center mb-4 text-blue-400 ring-4 ring-blue-500/20 shadow-sm">
                    <Settings2 size={32} />
                  </div>
                  <h3 className="text-xl font-bold text-neutral-200 mb-2">Impossible dans AI Studio</h3>
                  <p className="text-sm text-neutral-400 mb-6 max-w-md">
                    L'API Gemini Nano ne peut pas s'exécuter à l'intérieur d'un iFrame (la vue de l'éditeur) pour des raisons de sécurité imposées par Google Chrome.
                  </p>
                  <a 
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl shadow-md font-medium transition-colors inline-block"
                  >
                    Ouvrir dans un nouvel onglet
                  </a>
                  <p className="text-xs text-neutral-500 mt-4 max-w-sm">
                    <strong>Note :</strong> Si le bouton ci-dessus est bloqué, utilisez l'icône <b>"Ouvrir dans un nouvel onglet"</b> située tout en haut à droite de l'interface AI Studio.
                  </p>
                  <button 
                    onClick={initNano}
                    className="mt-2 px-4 py-2 bg-transparent text-neutral-400 hover:text-neutral-200 text-sm flex items-center justify-center gap-2 mx-auto"
                  >
                    <RefreshCw size={14} /> J'ai revérifié, tout est bon
                  </button>
                </div>
              ) : status === 'unsupported' ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-4">
                  <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mb-4 text-red-500 ring-4 ring-red-500/20 shadow-sm">
                    <Settings2 size={32} />
                  </div>
                  <h3 className="text-xl font-bold text-neutral-200 mb-2">Activation Requise</h3>
                  <p className="text-sm text-neutral-400 mb-6 max-w-md">
                    L'API Gemini Nano n'est pas détectée. (Assurez-vous d'avoir redémarré Chrome après avoir activé les flags).
                  </p>
                  
                  <div className="text-left space-y-3 bg-neutral-950 border border-neutral-800 rounded-xl p-6 text-sm w-full max-w-md shadow-sm">
                    <h4 className="font-bold text-yellow-500 mb-2 text-xs uppercase tracking-wider">Guide de dépannage :</h4>
                    <ol className="list-decimal list-inside text-neutral-300 space-y-2">
                        <li>Vérifiez <code className="bg-neutral-800 border border-neutral-700 px-1 py-0.5 rounded text-yellow-500 font-mono text-[10px]">chrome://flags/#prompt-api-for-gemini-nano</code> (Mettre sur <b>Enabled</b>)</li>
                        <li>Vérifiez <code className="bg-neutral-800 border border-neutral-700 px-1 py-0.5 rounded text-yellow-500 font-mono text-[10px]">chrome://flags/#optimization-guide-on-device-model</code> (Mettre sur <b>Enabled BypassPerfRequirement</b>)</li>
                        <li><strong>Relancez</strong> complètement Chrome (fermez toutes les fenêtres).</li>
                    </ol>

                    <div className="mt-4 p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-xl text-yellow-500 text-xs">
                        <strong>💡 Attention aux restrictions de domaine :</strong><br />
                        Même avec les flags activés, Chrome peut bloquer l'API <code>window.ai</code> sur des sites distants (comme cette URL <code>.run.app</code>) sans un jeton "Origin Trial".<br/><br/>
                        <strong>Solution :</strong> Utilisez le menu en haut à droite pour <b>Exporter en ZIP</b> le projet complet, puis lancez-le en local sur votre machine (par exemple avec <code>npm run dev</code>). Chrome autorise toujours <code>localhost</code>.
                    </div>

                    <div className="mt-4 p-3 bg-neutral-900 rounded border border-neutral-800">
                        <p className="text-xs text-neutral-500 font-mono break-all">
                           <strong>Info de Débogage:</strong><br />
                           typeof window.ai: {typeof (window as any).ai}<br />
                           typeof navigator.ai: {typeof (navigator as any).ai}<br />
                           URL: {window.location.hostname}
                        </p>
                    </div>
                  </div>
                </div>
              ) : status === 'not_downloaded' ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-4">
                  <div className="w-16 h-16 bg-orange-500/10 rounded-full flex items-center justify-center mb-4 text-orange-500 ring-4 ring-orange-500/20 shadow-sm">
                    <Cpu size={32} />
                  </div>
                  <h3 className="text-xl font-bold text-neutral-200 mb-2">Téléchargement du modèle</h3>
                  <p className="text-sm text-neutral-400 mb-6 max-w-md">
                    L'API est activée, mais le modèle Gemini Nano n'est pas encore téléchargé sur votre appareil.
                  </p>
                  
                  <ol className="text-left space-y-3 bg-neutral-950 border border-neutral-800 rounded-xl p-6 text-sm w-full max-w-md list-decimal list-inside text-neutral-300 shadow-sm">
                    <li>Allez sur <code className="bg-neutral-800 border border-neutral-700 px-2 py-0.5 rounded text-yellow-500 font-mono text-xs select-all">chrome://components</code></li>
                    <li>Cherchez <b>Optimization Guide On Device Model</b></li>
                    <li>Cliquez sur <b>Rechercher des mises à jour</b> et attendez le téléchargement complet</li>
                    <li>Rechargez cette page</li>
                  </ol>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center opacity-70">
                  <div className="w-16 h-16 bg-gradient-to-tr from-yellow-500/20 to-yellow-500/5 rounded-full flex items-center justify-center mb-4 text-yellow-500 shadow-inner border border-yellow-500/20">
                    <Cpu size={32} />
                  </div>
                  <p className="text-neutral-300 font-medium">L'IA est prête à vous répondre localement</p>
                  <p className="text-sm text-neutral-500 mt-2 max-w-sm">Posez une question pour commencer. Le modèle tourne dans votre navigateur.</p>
                </div>
              ) : (
                messages.map((msg, index) => (
                  <div 
                    key={index} 
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div 
                      className={`p-4 rounded-2xl max-w-[85%] shadow-sm ${
                        msg.role === 'user' 
                          ? 'bg-gradient-to-br from-yellow-600 to-yellow-500 text-neutral-950 rounded-br-sm shadow-yellow-500/20 font-medium' 
                          : 'bg-neutral-800 text-neutral-200 border border-neutral-700 rounded-bl-sm'
                      }`}
                    >
                      {msg.text ? (
                         <div className="whitespace-pre-wrap leading-relaxed text-sm">
                           {msg.text}
                         </div>
                      ) : (
                        <div className="flex items-center gap-1 h-5">
                          <div className="w-2 h-2 bg-neutral-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                          <div className="w-2 h-2 bg-neutral-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                          <div className="w-2 h-2 bg-neutral-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] text-neutral-500 mt-1 mx-1 font-medium select-none">
                      {msg.role === 'user' ? 'Vous' : 'Gemini Nano'}
                    </span>
                  </div>
                ))
              )}
            </div>

            {/* Input form */}
            <div className="bg-neutral-900/80 border border-yellow-500/20 backdrop-blur-md rounded-2xl shadow-xl p-2 flex items-end gap-2 focus-within:ring-2 focus-within:ring-yellow-500/50 transition-shadow">
              <textarea 
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={status !== 'ready' || isGenerating}
                placeholder={status === 'ready' ? "Posez une question..." : "Interface indisponible..."} 
                rows={1}
                className="flex-1 max-h-32 min-h-[44px] p-3 mx-2 bg-transparent resize-none border-none outline-none text-neutral-200 placeholder-neutral-600 text-sm disabled:cursor-not-allowed"
                style={{ height: 'auto', minHeight: '44px' }}
                onInput={(e) => {
                  const target = e.target as HTMLTextAreaElement;
                  target.style.height = 'auto';
                  target.style.height = `${Math.min(target.scrollHeight, 128)}px`;
                }}
              />
              <button 
                onClick={handleSend}
                disabled={!input.trim() || status !== 'ready' || isGenerating}
                className="h-11 w-11 shrink-0 flex items-center justify-center bg-yellow-500 hover:bg-yellow-400 disabled:bg-neutral-800 disabled:text-neutral-600 disabled:cursor-not-allowed text-neutral-950 rounded-xl shadow-md transition-colors relative"
              >
                <Send size={18} className={isGenerating ? "opacity-0" : ""} />
                {isGenerating && (
                  <div className="absolute w-4 h-4 border-2 border-neutral-950 border-t-transparent rounded-full animate-spin"></div>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
