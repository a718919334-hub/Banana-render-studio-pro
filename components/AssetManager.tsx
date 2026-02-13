import React, { useState, Suspense, useMemo, useRef, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { Stage, OrbitControls, useGLTF } from '@react-three/drei';
import { useAppStore } from '../store/useAppStore';
import { AssetStatus } from '../types';
import { testApiConnection, uploadImageToTripo, createImageTo3DTask, pollTripoTask, downloadTripoModel, getProxyUrl, createTextTo3DTask } from '../services/tripoService';
import { optimizePromptFor3D } from '../services/geminiService';
import { v4 as uuidv4 } from 'uuid';
import { Loader2, Image as ImageIcon, Box, MoreVertical, Upload, RefreshCw, Check, AlertCircle, FileBox, Sparkles, Mic, MicOff, Send, Plus } from 'lucide-react';
import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";

// --- Audio Helpers for Live API ---
function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function createBlob(data: Float32Array): any {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    int16[i] = data[i] * 32768;
  }
  return {
    data: encode(new Uint8Array(int16.buffer)),
    mimeType: 'audio/pcm;rate=16000',
  };
}

function AssetPreview3D({ url }: { url: string }) {
    const processedUrl = useMemo(() => {
        if (!url) return "";
        if (url.startsWith('blob:') || url.startsWith('data:')) return url;
        if (url.includes('/proxy?url=')) return url;
        return getProxyUrl(url);
    }, [url]);

    const { scene } = useGLTF(processedUrl || "", true);
    return <primitive object={scene} />;
}

export default function AssetManager() {
  const { assets, addModelToScene, addAsset, updateAsset, removeAsset, addNotification } = useAppStore();
  const [apiStatus, setApiStatus] = useState<'idle' | 'checking' | 'ok' | 'error'>('idle');
  const [hoveredAsset, setHoveredAsset] = useState<{ id: string, url: string, name: string, top: number } | null>(null);

  // --- GENERATION STATE ---
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');

  // --- VOICE INPUT STATE ---
  const [isRecording, setIsRecording] = useState(false);
  // Ref to hold the active session object to allow closing it
  const activeSessionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const transcriptionRef = useRef<string>("");

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const files = Array.from(e.target.files) as File[];
    files.forEach(file => {
      const fileId = uuidv4();
      addAsset({
        id: fileId,
        originalName: file.name,
        imageUrl: URL.createObjectURL(file),
        status: AssetStatus.PENDING,
        modelUrl: null,
        createdAt: Date.now()
      });
    });
    e.target.value = '';
  };

  const handleModelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const files = Array.from(e.target.files) as File[];

    files.forEach(file => {
      const fileId = uuidv4();
      const localModelUrl = URL.createObjectURL(file);

      addAsset({
        id: fileId,
        originalName: file.name,
        imageUrl: "https://placehold.co/100x100/202124/3c4043?text=GLB", 
        status: AssetStatus.COMPLETED,
        modelUrl: localModelUrl,
        createdAt: Date.now()
      });
      
      addNotification('success', `Model "${file.name}" imported.`);
      addModelToScene(localModelUrl, file.name);
    });

    e.target.value = '';
  };

  const handleGenerate = async (e: React.MouseEvent, assetId: string, imageUrl: string, originalName: string) => {
    e.stopPropagation();
    
    if (apiStatus === 'idle' || apiStatus === 'error') {
        const result = await checkConnection();
        if (!result) return;
    }

    updateAsset(assetId, { status: AssetStatus.PROCESSING });

    try {
        const response = await fetch(imageUrl);
        const blob = await response.blob();
        
        const fileExtension = originalName.split('.').pop() || 'png';
        const safeExtension = fileExtension.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        const safeFileName = `upload_${Date.now()}_${uuidv4()}.${safeExtension}`;
        const file = new File([blob], safeFileName, { type: blob.type });

        const imageToken = await uploadImageToTripo(file);
        const taskId = await createImageTo3DTask(imageToken, safeExtension);

        pollTripoTask(taskId, async (status, remoteModelUrl) => {
            if (status === AssetStatus.COMPLETED && remoteModelUrl) {
                try {
                    addNotification('info', 'Downloading artifact...');
                    const modelBlob = await downloadTripoModel(remoteModelUrl);
                    const localBlobUrl = URL.createObjectURL(modelBlob);
                    
                    updateAsset(assetId, { status, modelUrl: localBlobUrl });
                    addNotification('success', `Generation complete: ${originalName}`);
                    addModelToScene(localBlobUrl, originalName);

                } catch (downloadErr: any) {
                    addNotification('info', `Using remote URL (proxy fallback)`);
                    updateAsset(assetId, { status, modelUrl: remoteModelUrl });
                    addModelToScene(remoteModelUrl, originalName);
                }
            } else {
                updateAsset(assetId, { status, modelUrl: remoteModelUrl });
                if (status === AssetStatus.ERROR) {
                     updateAsset(assetId, { errorMsg: "API Error" });
                     addNotification('error', `Generation failed: ${originalName}`);
                }
            }
        });
    } catch (err: any) {
        updateAsset(assetId, { status: AssetStatus.ERROR, errorMsg: err.message });
        addNotification('error', `Error: ${err.message}`);
    }
  };

  const checkConnection = async (): Promise<boolean> => {
      setApiStatus('checking');
      const result = await testApiConnection();
      if (result.success) {
          setApiStatus('ok');
          setTimeout(() => { if(apiStatus === 'ok') setApiStatus('idle'); }, 3000);
          return true;
      } else {
          setApiStatus('error');
          addNotification('error', result.message);
          return false;
      }
  };

  // --- PROMPT BAR LOGIC ---
  const handleMicToggle = async () => {
    if (isRecording) {
      // STOPPING
      setIsRecording(false);

      // Clean up Audio
      if (scriptProcessorRef.current) {
         scriptProcessorRef.current.disconnect();
         scriptProcessorRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }

      // Close Session
      if (activeSessionRef.current) {
          try {
              activeSessionRef.current.close();
          } catch(e) { console.error("Error closing session", e); }
          activeSessionRef.current = null;
      }
      
      addNotification('info', 'Voice input stopped');

      // AUTO-TRIGGER GENERATION if text exists
      const capturedText = transcriptionRef.current.trim();
      if (capturedText) {
          addNotification('success', 'Processing Voice Command...');
          // Pass captured text directly to avoid state update lag
          handleTextTo3D(capturedText);
      }
      return;
    }

    // STARTING
    try {
      if (!process.env.API_KEY) {
          addNotification('error', 'Missing API Key for Voice Input');
          return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      
      // Init UI state
      setIsRecording(true);
      
      // Reset ref and prompt for new command session
      // We start with current prompt if user typed something, to allow appending
      transcriptionRef.current = prompt; 
      
      addNotification('info', 'Listening... Speak now');

      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      // Connect
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
            onopen: () => {
                console.log("Gemini Live Session Opened");
                // Start Audio Processing ONLY after open to prevent race conditions
                const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
                audioContextRef.current = audioCtx;

                const source = audioCtx.createMediaStreamSource(stream);
                const scriptProcessor = audioCtx.createScriptProcessor(4096, 1, 1);
                scriptProcessorRef.current = scriptProcessor;

                scriptProcessor.onaudioprocess = (e) => {
                    if (!activeSessionRef.current) return; // Guard
                    const inputData = e.inputBuffer.getChannelData(0);
                    const pcmBlob = createBlob(inputData);
                    activeSessionRef.current.sendRealtimeInput({ media: pcmBlob });
                };

                source.connect(scriptProcessor);
                scriptProcessor.connect(audioCtx.destination);
            },
            onmessage: (msg: LiveServerMessage) => {
                 // Handle Transcription
                 if (msg.serverContent?.inputTranscription) {
                     const text = msg.serverContent.inputTranscription.text;
                     if (text) {
                         // Update Ref for synchronous access on stop
                         transcriptionRef.current += text;
                         // Update UI state
                         setPrompt(transcriptionRef.current); 
                     }
                 }
                 // Optional: Handle Turn Complete to add spacing
                 if (msg.serverContent?.turnComplete) {
                      transcriptionRef.current += " ";
                      setPrompt(transcriptionRef.current);
                 }
            },
            onclose: () => {
                console.log("Gemini Live Session Closed");
                if (isRecording) {
                    setIsRecording(false);
                }
            },
            onerror: (err) => {
                console.error("Gemini Live API Error:", err);
                addNotification('error', 'Voice Error: ' + err.message);
                // Force cleanup
                setIsRecording(false);
            }
        },
        config: {
            responseModalities: [Modality.AUDIO], 
            inputAudioTranscription: {}, // Enable transcription for user input
        }
      });

      // Wait for session and store it for cleanup
      sessionPromise.then(session => {
          activeSessionRef.current = session;
      }).catch(e => {
          console.error("Connection Failed:", e);
          addNotification('error', 'Connection Failed');
          setIsRecording(false);
      });

    } catch (e: any) {
        console.error("Mic Access Error:", e);
        addNotification('error', 'Microphone Access Denied');
        setIsRecording(false);
    }
  };

  const handleTextTo3D = async (overridePrompt?: string) => {
    // Allows passing prompt directly from voice callback to avoid state delay
    const activePrompt = typeof overridePrompt === 'string' ? overridePrompt : prompt;
    
    if (!activePrompt.trim()) return;
    
    setIsGenerating(true);
    setProgress(0);
    setStatusText('Initializing...');

    const newId = uuidv4();
    
    addAsset({ id: newId, originalName: activePrompt, imageUrl: "https://placehold.co/100x100/18181b/666?text=Tripo+AI", status: AssetStatus.PENDING, modelUrl: null, createdAt: Date.now() });
    
    const originalPrompt = activePrompt;
    setPrompt(''); // Clear UI
    transcriptionRef.current = ''; // Clear Voice Buffer

    try {
        addNotification('info', 'Optimizing prompt with Gemini...');
        setStatusText('Optimizing Prompt (Gemini)...');
        
        const optimizedPrompt = await optimizePromptFor3D(originalPrompt);
        
        if (optimizedPrompt !== originalPrompt) {
            console.log("Optimized Prompt:", optimizedPrompt);
            addNotification('success', `Optimized: ${optimizedPrompt.slice(0, 30)}...`);
        }

        setStatusText('Submitting Task...');
        const taskId = await createTextTo3DTask(optimizedPrompt);
        
        updateAsset(newId, { status: AssetStatus.PROCESSING });
        setStatusText('Queued');
        
        pollTripoTask(taskId, (status, modelUrl, prog) => {
            // Update local progress UI
            setProgress(prog || 0);
            
            if (status === AssetStatus.PENDING) setStatusText('In Queue...');
            if (status === AssetStatus.PROCESSING) {
                if ((prog || 0) < 30) setStatusText('Generating Geometry...');
                else if ((prog || 0) < 70) setStatusText('Refining Mesh...');
                else setStatusText('Applying Texture...');
            }

            // Update Global Asset Store
            updateAsset(newId, { status, modelUrl });

            if (status === AssetStatus.COMPLETED && modelUrl) {
                addNotification('success', 'Model Generated');
                addModelToScene(modelUrl, originalPrompt);
                setIsGenerating(false);
                setProgress(100);
            } else if (status === AssetStatus.ERROR) {
                addNotification('error', 'Generation Failed');
                setIsGenerating(false);
                setStatusText('Failed');
            }
        });
    } catch (e) {
        updateAsset(newId, { status: AssetStatus.ERROR });
        addNotification('error', 'Request Failed');
        setIsGenerating(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-google-surface">
      {/* PROMPT GENERATOR SECTION */}
      <div className="p-3 border-b border-google-border bg-[#2c2d31] flex flex-col gap-2">
         {isGenerating && (
             <div className="flex items-center gap-2 text-[10px] mb-1 px-1 bg-google-blue/10 p-1 rounded border border-google-blue/20">
                 <Loader2 size={10} className="animate-spin text-google-blue" />
                 <span className="font-mono text-google-blue">{statusText}</span>
                 <span className="font-bold text-google-text ml-auto">{progress}%</span>
             </div>
         )}
         <div className="flex items-center gap-2 bg-[#1b1b1b] p-2 rounded-lg border border-google-border focus-within:ring-1 focus-within:ring-google-blue transition-all shadow-inner">
            <Sparkles size={14} className="text-indigo-400 shrink-0" />
            <input 
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleTextTo3D()}
                placeholder="Generate 3D model..."
                disabled={isGenerating || isRecording}
                className="flex-1 bg-transparent border-none text-xs text-google-text focus:outline-none placeholder:text-zinc-600"
            />
            <button 
                onClick={handleMicToggle} 
                disabled={isGenerating} 
                className={`p-1.5 rounded-full transition-colors ${
                    isRecording 
                        ? 'bg-red-500/20 text-red-500 animate-pulse' 
                        : 'text-zinc-500 hover:bg-white/10 hover:text-white'
                }`}
                title="Voice Input"
            >
                {isRecording ? <MicOff size={14} /> : <Mic size={14} />}
            </button>
            <button 
                onClick={() => handleTextTo3D()} 
                disabled={isGenerating || (!prompt.trim() && !isRecording)} 
                className="text-google-blue hover:text-white disabled:opacity-30 transition-colors"
            >
                <Send size={14} />
            </button>
         </div>
      </div>

      {/* Action Bar (Upload) */}
      <div className="p-3 border-b border-google-border flex gap-2 bg-[#292a2d]">
         <label className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-[#3c4043] hover:bg-[#47494d] text-google-text font-bold text-xs rounded-lg cursor-pointer transition-colors shadow-sm active:scale-95">
            <Upload size={14} />
            <span>Upload Image</span>
            <input type="file" className="hidden" multiple onChange={handleFileUpload} accept="image/*" />
         </label>
         
         <label className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-transparent border border-google-border hover:bg-white/5 text-google-text text-xs rounded-lg cursor-pointer transition-colors font-medium active:scale-95">
             <Box size={14} />
             <span>Import GLB</span>
             <input type="file" className="hidden" multiple onChange={handleModelUpload} accept=".glb,.gltf" />
         </label>
      </div>

      {/* Asset List (Table-like look) */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        <div className="min-h-full">
            <div className="flex items-center px-4 py-2 border-b border-google-border text-[10px] font-bold text-google-textSec uppercase tracking-wider bg-[#292a2d]">
                <div className="flex-1">Asset Name</div>
                <div className="w-20">Status</div>
                <div className="w-6"></div>
            </div>

            {assets.length === 0 && (
                <div className="flex flex-col items-center justify-center py-12 text-google-textSec opacity-60">
                    <FileBox size={32} className="mb-3 opacity-40" />
                    <span className="text-xs">No assets in library</span>
                    <span className="text-[10px] opacity-60">Generate or upload to start</span>
                </div>
            )}

            {assets.map((item) => {
                const isCompleted = item.status === AssetStatus.COMPLETED;
                const canAdd = isCompleted && !!item.modelUrl;

                return (
                    <div 
                        key={item.id}
                        className="group flex items-center px-4 py-3 border-b border-google-border hover:bg-white/5 transition-colors cursor-default text-sm"
                        draggable={canAdd}
                        onDragStart={(e) => {
                            if (canAdd && item.modelUrl) {
                                e.dataTransfer.setData('application/json', JSON.stringify({ url: item.modelUrl, name: item.originalName }));
                            }
                        }}
                        onMouseEnter={(e) => {
                            if (canAdd && item.modelUrl) {
                                const rect = e.currentTarget.getBoundingClientRect();
                                setHoveredAsset({ 
                                    id: item.id, 
                                    url: item.modelUrl, 
                                    name: item.originalName, 
                                    top: rect.top 
                                });
                            }
                        }}
                        onMouseLeave={() => setHoveredAsset(null)}
                    >
                        {/* Icon + Name */}
                        <div className="flex-1 flex items-center gap-3 min-w-0">
                             <div className="w-8 h-8 rounded bg-[#202124] border border-white/5 flex items-center justify-center shrink-0 overflow-hidden relative">
                                 {item.imageUrl ? (
                                    <img src={item.imageUrl} className="w-full h-full object-cover opacity-80" alt="" />
                                 ) : (
                                    <Box size={14} className="text-zinc-600"/>
                                 )}
                             </div>
                             <div className="truncate text-google-text font-medium text-xs" title={item.originalName}>{item.originalName}</div>
                        </div>

                        {/* Status */}
                        <div className="w-24 flex items-center">
                            {item.status === AssetStatus.COMPLETED && <span className="flex items-center gap-1 text-green-400 text-[10px] font-bold uppercase tracking-wide"><Check size={10} /> Ready</span>}
                            {item.status === AssetStatus.PROCESSING && <span className="flex items-center gap-1 text-google-blue text-[10px] font-bold uppercase tracking-wide"><Loader2 size={10} className="animate-spin"/> Working</span>}
                            {item.status === AssetStatus.PENDING && (
                                <button 
                                    onClick={(e) => handleGenerate(e, item.id, item.imageUrl, item.originalName)}
                                    className="text-[10px] px-2 py-1 bg-google-blue/10 hover:bg-google-blue/20 text-google-blue border border-google-blue/30 rounded transition-colors"
                                >
                                    Generate
                                </button>
                            )}
                            {item.status === AssetStatus.ERROR && <span className="flex items-center gap-1 text-red-400 text-[10px] font-bold uppercase tracking-wide"><AlertCircle size={10} /> Failed</span>}
                        </div>

                        {/* Actions Menu */}
                        <div className="w-6 flex justify-end">
                            <div className="relative group/menu">
                                <button className="p-1 text-google-icon hover:text-white rounded hover:bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <MoreVertical size={14} />
                                </button>
                                {/* Dropdown Menu */}
                                <div className="absolute right-0 top-6 w-32 bg-[#2d2e31] border border-google-border rounded shadow-xl hidden group-hover/menu:block z-50 py-1">
                                    <button onClick={() => removeAsset(item.id)} className="w-full text-left px-4 py-2 text-xs hover:bg-white/10 text-red-400">Delete</button>
                                    {canAdd && <button onClick={() => addModelToScene(item.modelUrl!, item.originalName)} className="w-full text-left px-4 py-2 text-xs hover:bg-white/10 text-google-text">Add to Scene</button>}
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
      </div>

       {/* Hover Preview */}
       {hoveredAsset && (
          <div 
             className="fixed z-[100] w-56 h-56 bg-[#2d2e31] rounded-lg shadow-2xl border border-google-border flex flex-col overflow-hidden pointer-events-none"
             style={{ 
                 left: '300px', 
                 top: Math.min(window.innerHeight - 250, Math.max(60, hoveredAsset.top))
             }}
          >
             <div className="px-3 py-2 border-b border-google-border bg-[#35363a] text-xs font-bold text-google-text truncate">
                {hoveredAsset.name}
             </div>
             <div className="flex-1 bg-gradient-to-b from-[#202124] to-[#000]">
                <Canvas shadows camera={{ fov: 50 }}>
                   <Suspense fallback={null}>
                      <Stage intensity={0.5} environment="city" adjustCamera={1.2}>
                         <AssetPreview3D url={hoveredAsset.url} />
                      </Stage>
                   </Suspense>
                </Canvas>
             </div>
          </div>
      )}
    </div>
  );
}