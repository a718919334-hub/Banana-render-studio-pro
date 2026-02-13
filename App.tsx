import React, { useEffect, useState } from 'react';
import AssetManager from './components/AssetManager';
import SceneViewer from './components/SceneViewer';
import RendererPanel from './components/RendererPanel';
import { useAppStore } from './store/useAppStore';
import { CheckCircle, AlertCircle, Info, X, Search, Menu, Bell, HelpCircle, Grip, User, ChevronDown } from 'lucide-react';

const ToastContainer = () => {
    const { notifications, removeNotification } = useAppStore();
    return (
        <div className="fixed bottom-6 left-6 z-[100] flex flex-col gap-2 pointer-events-none">
            {notifications.map(n => (
                <div key={n.id} className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded shadow-lg text-sm font-medium transition-all animate-in slide-in-from-left duration-300 ${
                    n.type === 'success' ? 'bg-[#1e8e3e] text-white' :
                    n.type === 'error' ? 'bg-[#d93025] text-white' :
                    'bg-[#323232] text-white'
                }`}>
                    {n.type === 'success' && <CheckCircle size={18} />}
                    {n.type === 'error' && <AlertCircle size={18} />}
                    {n.type === 'info' && <Info size={18} />}
                    <span>{n.message}</span>
                    <button onClick={() => removeNotification(n.id)} className="ml-2 opacity-70 hover:opacity-100">
                        <X size={14} />
                    </button>
                </div>
            ))}
        </div>
    )
};

export default function App() {
  const { backendUrl, setBackendUrl } = useAppStore();
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const [tempUrl, setTempUrl] = useState(backendUrl);
  
  const DEFAULT_BACKEND_URL = 'https://soft-wave-9c83.a718919334.workers.dev';

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        if (e.ctrlKey || e.metaKey) {
            if (e.key === 'z') {
                e.preventDefault();
                if (e.shiftKey) {
                    useAppStore.getState().redo();
                } else {
                    useAppStore.getState().undo();
                }
            }
            if (e.key === 'y') {
                e.preventDefault();
                useAppStore.getState().redo();
            }
        }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []); 

  const handleUrlSubmit = () => {
      let finalUrl = tempUrl.trim();
      if (!finalUrl) finalUrl = DEFAULT_BACKEND_URL;
      else if (!finalUrl.startsWith('/') && !finalUrl.startsWith('http')) {
          finalUrl = finalUrl.includes('localhost') ? `http://${finalUrl}` : `https://${finalUrl}`;
      }
      if (finalUrl.endsWith('/')) finalUrl = finalUrl.slice(0, -1);

      setBackendUrl(finalUrl);
      setTempUrl(finalUrl); 
      setIsEditingUrl(false);
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden text-google-text font-sans bg-google-bg">
      {/* Google Cloud Console Header */}
      <div className="h-12 bg-[#202124] flex items-center px-2 justify-between shrink-0 z-50 border-b border-google-border shadow-sm">
         <div className="flex items-center gap-2">
             <button className="p-2 text-google-icon hover:bg-white/10 rounded-full transition-colors"><Menu size={20} /></button>
             <div className="flex items-center gap-2 pr-4">
                 <img src="https://www.gstatic.com/images/branding/product/2x/google_cloud_48dp.png" alt="GCP" className="h-6 w-6" />
                 <span className="text-lg font-normal text-google-text hidden sm:block">Google Cloud</span>
             </div>
             
             {/* Project Selector */}
             <div className="hidden md:flex items-center gap-2 px-3 py-1.5 hover:bg-white/5 rounded cursor-pointer border border-transparent hover:border-google-border transition-colors">
                 <span className="text-sm font-medium">Vertex AI 3D Pipeline</span>
                 <ChevronDown size={14} className="text-google-icon" />
             </div>
         </div>
         
         {/* Search Bar */}
         <div className="flex-1 max-w-2xl mx-4">
            <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Search size={18} className="text-google-icon group-focus-within:text-google-blue" />
                </div>
                <input 
                    type="text" 
                    className="block w-full pl-10 pr-3 py-1.5 border-none rounded-lg leading-5 bg-[#2d2e31] text-google-text placeholder-google-textSec focus:outline-none focus:bg-white focus:text-black focus:ring-0 transition-colors sm:text-sm"
                    placeholder="Search resources, docs, products, and more" 
                />
            </div>
         </div>
         
         {/* Right Icons */}
         <div className="flex items-center gap-1 sm:gap-2 text-google-icon">
             {/* Backend Config Link disguised as terminal icon or similar */}
             <button 
                onClick={() => setIsEditingUrl(!isEditingUrl)}
                className={`p-2 hover:bg-white/10 rounded-full transition-colors relative ${backendUrl !== DEFAULT_BACKEND_URL ? 'text-google-blue' : ''}`}
                title="Configure Backend"
             >
                <div className="font-mono text-xs font-bold border border-current px-1 rounded">{backendUrl === DEFAULT_BACKEND_URL ? 'PROD' : 'DEV'}</div>
             </button>

             {isEditingUrl && (
                 <div className="absolute top-14 right-20 bg-google-surface border border-google-border p-3 rounded shadow-xl flex flex-col gap-2 z-[100] w-72">
                     <label className="text-xs text-google-textSec font-bold">Backend API URL</label>
                     <input 
                        value={tempUrl}
                        onChange={(e) => setTempUrl(e.target.value)}
                        onBlur={handleUrlSubmit}
                        onKeyDown={(e) => e.key === 'Enter' && handleUrlSubmit()}
                        className="bg-google-bg border border-google-border text-sm p-2 rounded text-google-text focus:border-google-blue outline-none"
                     />
                 </div>
             )}

             <button className="p-2 hover:bg-white/10 rounded-full transition-colors hidden sm:block"><HelpCircle size={20} /></button>
             <button className="p-2 hover:bg-white/10 rounded-full transition-colors hidden sm:block"><Bell size={20} /></button>
             <button className="p-2 hover:bg-white/10 rounded-full transition-colors hidden sm:block"><Grip size={20} /></button>
             <button className="p-1 hover:bg-white/10 rounded-full ml-1">
                 <div className="w-7 h-7 bg-purple-600 rounded-full flex items-center justify-center text-xs text-white font-bold">D</div>
             </button>
         </div>
      </div>

      {/* Main Layout */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* Left Sidebar: Navigation / Assets */}
        <div className="w-72 flex flex-col bg-google-surface border-r border-google-border z-10 flex-shrink-0">
             <div className="h-10 flex items-center px-4 border-b border-google-border">
                 <span className="text-sm font-medium text-google-textSec uppercase tracking-wider">Asset Library</span>
             </div>
            <AssetManager />
        </div>
        
        {/* Center: Viewport */}
        <div className="flex-1 flex flex-col bg-[#171717] relative">
            <SceneViewer />
        </div>
        
        {/* Right Sidebar: Inspector */}
        <div className="w-80 flex flex-col bg-google-surface border-l border-google-border z-10 flex-shrink-0">
             <div className="h-10 flex items-center px-4 border-b border-google-border bg-google-surface">
                 <span className="text-sm font-medium text-google-textSec uppercase tracking-wider">Properties</span>
             </div>
            <RendererPanel />
        </div>
      </div>

      <ToastContainer />
    </div>
  );
}