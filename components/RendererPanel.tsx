import React from 'react';
import { useAppStore } from '../store/useAppStore';
import { Box, Layers, Eye, Sun, Video, Grid as GridIcon, Zap, Sliders, EyeOff, Lock, Unlock, Trash2, Plus, Info, Camera } from 'lucide-react';

const SectionHeader = ({ label }: { label: string }) => (
    <div className="px-4 py-3 border-b border-google-border flex items-center justify-between bg-google-surface">
        <span className="text-xs font-bold text-google-textSec uppercase tracking-wider">{label}</span>
    </div>
);

const InputGroup = ({ label, children }: { label: string, children?: React.ReactNode }) => (
    <div className="flex flex-col gap-1.5 mb-4 px-4">
        <label className="text-[11px] font-medium text-google-textSec">{label}</label>
        {children}
    </div>
);

const NumberInput = ({ value, onChange, disabled }: { value: number, onChange: (val: number) => void, disabled?: boolean }) => (
    <input 
        type="number" 
        step="0.1"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full bg-google-bg border border-google-border rounded-sm h-8 px-2 text-xs text-google-text focus:border-google-blue focus:ring-1 focus:ring-google-blue outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed font-mono"
    />
);

const Vector3Input = ({ label, value, onChange, disabled }: { label: string, value: [number, number, number], onChange: (val: [number, number, number]) => void, disabled?: boolean }) => {
     const updateVal = (index: number, val: string) => {
         const newArr = [...value] as [number, number, number];
         newArr[index] = parseFloat(val) || 0;
         onChange(newArr);
     };

     return (
        <InputGroup label={label}>
            <div className="flex gap-2">
                {['X', 'Y', 'Z'].map((axis, i) => (
                    <div key={axis} className="flex-1 relative">
                        <input 
                            type="number" step="0.1" 
                            disabled={disabled}
                            value={value[i].toFixed(2)} 
                            onChange={(e) => updateVal(i, e.target.value)}
                            className="w-full bg-google-bg border border-google-border rounded-sm h-8 pl-6 pr-2 text-xs text-google-text focus:border-google-blue focus:ring-1 focus:ring-google-blue outline-none transition-all disabled:opacity-50 font-mono" 
                        />
                        <span className="absolute left-2 top-2 text-[10px] text-google-textSec font-bold">{axis}</span>
                    </div>
                ))}
            </div>
        </InputGroup>
     );
  };

const SceneTreeItem = ({ obj, active, onSelect, onToggleVisible, onDelete, onToggleLock }: any) => {
    const Icon = obj.type === 'light' ? Zap : obj.type === 'camera' ? Camera : Box;
    
    return (
        <div 
            onClick={onSelect}
            className={`group flex items-center gap-2 px-3 py-2 cursor-pointer text-xs border-l-2 transition-colors ${
                active 
                ? 'bg-[#174ea6] border-google-blue text-white' 
                : 'border-transparent text-google-text hover:bg-white/5'
            }`}
        >
            <Icon size={14} className={active ? 'text-white' : 'text-google-icon'} />
            <span className="flex-1 truncate font-medium">{obj.name}</span>
            
            <div className={`flex items-center gap-1 ${active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                <button onClick={(e) => { e.stopPropagation(); onToggleLock(); }} className="p-1 hover:bg-white/20 rounded">
                    {obj.locked ? <Lock size={12} /> : <Unlock size={12} />}
                </button>
                <button onClick={(e) => { e.stopPropagation(); onToggleVisible(); }} className="p-1 hover:bg-white/20 rounded">
                    {obj.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                </button>
                <button onClick={(e) => { e.stopPropagation(); onDelete(); }} className="p-1 hover:bg-white/20 rounded hover:text-red-300">
                    <Trash2 size={12} />
                </button>
            </div>
        </div>
    );
}

export default function RendererPanel() {
  const { 
    sceneObjects, 
    selectedObjectId, 
    setSelectedObjectId, 
    updateSelectedObjectTransform, 
    removeSceneObject, 
    updateSceneObject,
    renderSettings,
    updateRenderSettings,
    cameraState,
    setCameraState,
    activeCameraId,
    setActiveCameraId
  } = useAppStore();

  const selectedObject = sceneObjects.find(o => o.id === selectedObjectId);

  return (
    <div className="flex flex-col h-full bg-google-surface border-l border-google-border overflow-y-auto custom-scrollbar">
      
      {/* 1. SCENE GRAPH */}
      <div className="flex-1 min-h-[200px] border-b border-google-border flex flex-col">
          <SectionHeader label="Hierarchy" />
          <div className="flex-1 py-2">
            {sceneObjects.map(obj => (
                <SceneTreeItem 
                    key={obj.id}
                    obj={obj}
                    active={selectedObjectId === obj.id}
                    onSelect={() => setSelectedObjectId(obj.id)}
                    onToggleVisible={() => updateSceneObject(obj.id, { visible: !obj.visible })}
                    onToggleLock={() => updateSceneObject(obj.id, { locked: !obj.locked })}
                    onDelete={() => removeSceneObject(obj.id)}
                />
            ))}
            {sceneObjects.length === 0 && (
                <div className="px-4 py-8 text-center text-xs text-google-textSec italic">
                    Scene is empty
                </div>
            )}
          </div>
      </div>

      {/* 2. INSPECTOR */}
      <div className="flex-none">
          <SectionHeader label="Inspector" />
          
          {selectedObject ? (
             <div className="py-4">
                 <div className="px-4 mb-4 flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-green-500"></div>
                    <span className="text-sm font-bold truncate text-google-text">{selectedObject.name}</span>
                    <span className="text-[10px] px-1.5 py-0.5 bg-google-border rounded text-google-textSec uppercase">{selectedObject.type}</span>
                 </div>

                 <Vector3Input 
                    label="Position" 
                    value={selectedObject.transform.position} 
                    onChange={(val) => updateSelectedObjectTransform({ position: val })}
                    disabled={selectedObject.locked}
                 />
                 <Vector3Input 
                    label="Rotation" 
                    value={selectedObject.transform.rotation} 
                    onChange={(val) => updateSelectedObjectTransform({ rotation: val })}
                    disabled={selectedObject.locked}
                 />
                 <Vector3Input 
                    label="Scale" 
                    value={selectedObject.transform.scale} 
                    onChange={(val) => updateSelectedObjectTransform({ scale: val })}
                    disabled={selectedObject.locked}
                 />

                 {/* Light Specific Properties */}
                 {selectedObject.type === 'light' && selectedObject.lightProps && (
                     <div className="mt-4 border-t border-google-border pt-4">
                        <div className="px-4 mb-3 text-xs font-bold text-google-textSec">LIGHT SETTINGS</div>
                        <InputGroup label="Intensity">
                            <div className="flex items-center gap-2">
                                <input 
                                    type="range" min="0" max="5" step="0.1" 
                                    value={selectedObject.lightProps.intensity}
                                    onChange={(e) => updateSceneObject(selectedObject.id, { lightProps: { ...selectedObject.lightProps!, intensity: parseFloat(e.target.value) } })}
                                    className="flex-1 accent-google-blue h-1 bg-google-border rounded-lg appearance-none cursor-pointer"
                                />
                                <span className="text-xs font-mono w-8 text-right">{selectedObject.lightProps.intensity.toFixed(1)}</span>
                            </div>
                        </InputGroup>
                        <InputGroup label="Color">
                            <div className="flex gap-2">
                                <input 
                                    type="color" 
                                    value={selectedObject.lightProps.color}
                                    onChange={(e) => updateSceneObject(selectedObject.id, { lightProps: { ...selectedObject.lightProps!, color: e.target.value } })}
                                    className="h-8 w-full bg-transparent cursor-pointer rounded-sm border border-google-border"
                                />
                            </div>
                        </InputGroup>
                     </div>
                 )}

                 {/* Camera Specific Properties */}
                 {selectedObject.type === 'camera' && selectedObject.cameraProps && (
                     <div className="mt-4 border-t border-google-border pt-4">
                        <div className="px-4 mb-3 text-xs font-bold text-google-textSec flex justify-between items-center">
                            <span>CAMERA SETTINGS</span>
                            <button 
                                onClick={() => setActiveCameraId(activeCameraId === selectedObject.id ? null : selectedObject.id)}
                                className={`text-[10px] px-2 py-1 rounded border ${activeCameraId === selectedObject.id ? 'bg-red-500/20 text-red-400 border-red-500/50' : 'border-google-border hover:bg-white/5'}`}
                            >
                                {activeCameraId === selectedObject.id ? 'ACTIVE VIEW' : 'SET ACTIVE'}
                            </button>
                        </div>
                        <InputGroup label="Field of View (FOV)">
                             <div className="flex items-center gap-2">
                                <input 
                                    type="range" min="10" max="120" step="1" 
                                    value={selectedObject.cameraProps.fov}
                                    onChange={(e) => updateSceneObject(selectedObject.id, { cameraProps: { ...selectedObject.cameraProps!, fov: parseFloat(e.target.value) } })}
                                    className="flex-1 accent-google-blue h-1 bg-google-border rounded-lg appearance-none cursor-pointer"
                                />
                                <span className="text-xs font-mono w-8 text-right">{selectedObject.cameraProps.fov}</span>
                            </div>
                        </InputGroup>
                     </div>
                 )}

             </div>
          ) : (
              <div className="px-4 py-8 text-center">
                  <Info className="mx-auto mb-2 text-google-textSec" size={24} />
                  <span className="text-xs text-google-textSec">Select an object to view properties</span>
              </div>
          )}
      </div>

      {/* 3. GLOBAL SETTINGS */}
      <div className="flex-none border-t border-google-border bg-google-surfaceHighlight/30 pb-4">
          <SectionHeader label="Viewport Settings" />
          <div className="px-4 pt-3 space-y-3">
              <label className="flex items-center justify-between cursor-pointer group">
                  <div className="flex items-center gap-2 text-xs text-google-text">
                      <GridIcon size={14} className="text-google-textSec group-hover:text-google-text"/> Show Grid
                  </div>
                  <input 
                    type="checkbox" 
                    checked={renderSettings.gridVisible} 
                    onChange={(e) => updateRenderSettings({ gridVisible: e.target.checked })}
                    className="accent-google-blue"
                  />
              </label>
              
              <label className="flex items-center justify-between cursor-pointer group">
                  <div className="flex items-center gap-2 text-xs text-google-text">
                      <Sun size={14} className="text-google-textSec group-hover:text-google-text"/> Auto Rotate
                  </div>
                  <input 
                    type="checkbox" 
                    checked={renderSettings.autoRotate} 
                    onChange={(e) => updateRenderSettings({ autoRotate: e.target.checked })}
                    className="accent-google-blue"
                  />
              </label>
          </div>
      </div>
    </div>
  );
}