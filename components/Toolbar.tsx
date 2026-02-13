import React from 'react';
import { useAppStore } from '../store/useAppStore';
import { Move, RotateCw, Scaling, Grid, Undo2, Redo2, Zap, Video, Download, MousePointer2 } from 'lucide-react';

interface ToolbarProps {
    onToggleRender?: () => void;
}

export default function Toolbar({ onToggleRender }: ToolbarProps) {
  const { 
    transformMode, 
    setTransformMode, 
    renderSettings, 
    updateRenderSettings,
    undo,
    redo,
    past,
    future,
    addLightToScene,
    addCameraToScene,
    triggerExport
  } = useAppStore();

  const Divider = () => <div className="w-px h-6 bg-white/10 mx-1" />;

  const ToolBtn = ({ active, onClick, children, title, disabled }: any) => (
    <button
      onClick={onClick}
      title={title}
      disabled={disabled}
      className={`p-2.5 rounded-xl transition-all duration-200 flex items-center justify-center ${
        active 
          ? 'bg-google-blue text-google-bg shadow-md scale-105' 
          : 'text-zinc-400 hover:text-white hover:bg-white/10'
      } ${disabled ? 'opacity-30 cursor-not-allowed' : ''}`}
    >
      {children}
    </button>
  );

  return (
    <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-50 flex items-center bg-[#202124]/90 backdrop-blur-md border border-white/10 rounded-2xl shadow-2xl p-2 gap-1 animate-fade-in ring-1 ring-black/20">
      
      {/* Selection / Transform */}
      <div className="flex gap-0.5">
        <ToolBtn 
            active={transformMode === 'translate'} 
            onClick={() => setTransformMode('translate')} 
            title="Translate (W)"
        >
            <Move size={18} />
        </ToolBtn>
        <ToolBtn 
            active={transformMode === 'rotate'} 
            onClick={() => setTransformMode('rotate')} 
            title="Rotate (E)"
        >
            <RotateCw size={18} />
        </ToolBtn>
        <ToolBtn 
            active={transformMode === 'scale'} 
            onClick={() => setTransformMode('scale')} 
            title="Scale (R)"
        >
            <Scaling size={18} />
        </ToolBtn>
      </div>

      <Divider />

      {/* Creation */}
      <div className="flex gap-0.5">
         <ToolBtn onClick={addLightToScene} title="Add Directional Light">
            <Zap size={18} />
         </ToolBtn>
         <ToolBtn onClick={addCameraToScene} title="Add Camera">
            <Video size={18} />
         </ToolBtn>
      </div>

      <Divider />

      {/* History */}
      <div className="flex gap-0.5">
        <ToolBtn onClick={undo} disabled={past.length === 0} title="Undo (Ctrl+Z)">
            <Undo2 size={18} />
        </ToolBtn>
        <ToolBtn onClick={redo} disabled={future.length === 0} title="Redo (Ctrl+Y)">
            <Redo2 size={18} />
        </ToolBtn>
      </div>

      <Divider />

      {/* View & Export */}
      <div className="flex gap-0.5">
        <ToolBtn 
          active={renderSettings.gridVisible} 
          onClick={() => updateRenderSettings({ gridVisible: !renderSettings.gridVisible })}
          title="Toggle Grid"
        >
          <Grid size={18} />
        </ToolBtn>
        <ToolBtn onClick={triggerExport} title="Export Scene to GLB">
          <Download size={18} />
        </ToolBtn>
      </div>

      <Divider />
      
      {/* AI Action */}
      <button 
        onClick={onToggleRender}
        className="ml-2 px-4 py-2 bg-gradient-to-r from-google-blue to-indigo-500 hover:from-google-blueHover hover:to-indigo-400 text-white font-bold text-xs rounded-xl transition-all shadow-lg hover:shadow-indigo-500/20 active:scale-95 tracking-wide"
      >
        AI RENDER
      </button>

    </div>
  );
}