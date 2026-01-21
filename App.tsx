
import React, { useState, useEffect, useRef } from 'react';
import { AlarmState, LightReading } from './types';
import { getMotivationalMessage } from './services/gemini';

const BRIGHTNESS_THRESHOLD = 180; // Out of 255

const App: React.FC = () => {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [alarm, setAlarm] = useState<AlarmState>({
    time: "07:00",
    isActive: false,
    isRinging: false,
    lastDismissedAt: null,
  });
  const [brightness, setBrightness] = useState(0);
  const [aiMessage, setAiMessage] = useState("");
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);

  // Handle PWA installation prompt
  useEffect(() => {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    });
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    }
  };

  // Update clock
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setCurrentTime(now);

      const timeString = now.toLocaleTimeString('pt-BR', { hour12: false, hour: '2-digit', minute: '2-digit' });
      if (alarm.isActive && !alarm.isRinging && timeString === alarm.time) {
        startAlarm();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [alarm]);

  const startAlarm = () => {
    setAlarm(prev => ({ ...prev, isRinging: true }));
    setAiMessage("");
    startBeeping();
  };

  const stopAlarm = async () => {
    setAlarm(prev => ({ ...prev, isRinging: false, isActive: false, lastDismissedAt: new Date() }));
    stopBeeping();
    const msg = await getMotivationalMessage();
    setAiMessage(msg);
  };

  const startBeeping = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = audioContextRef.current;
    
    // Unlock audio context for mobile browsers
    if (ctx.state === 'suspended') {
      ctx.resume();
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    
    gain.gain.setValueAtTime(0, ctx.currentTime);
    for (let i = 0; i < 2000; i++) {
        gain.gain.exponentialRampToValueAtTime(0.7, ctx.currentTime + i * 0.4);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + i * 0.4 + 0.2);
    }

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    oscillatorRef.current = osc;
  };

  const stopBeeping = () => {
    if (oscillatorRef.current) {
      try { oscillatorRef.current.stop(); } catch(e) {}
      oscillatorRef.current = null;
    }
  };

  useEffect(() => {
    if (alarm.isRinging) {
      initCamera();
    } else {
      stopCamera();
    }
  }, [alarm.isRinging]);

  const initCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'user' } 
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error("Camera access denied", err);
      alert("Acesso à câmera é obrigatório para desligar o alarme!");
    }
  };

  const stopCamera = () => {
    const stream = videoRef.current?.srcObject as MediaStream;
    stream?.getTracks().forEach(track => track.stop());
    setBrightness(0);
  };

  useEffect(() => {
    let animationFrame: number;
    const processFrame = () => {
      if (videoRef.current && canvasRef.current && alarm.isRinging) {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        
        if (ctx && video.readyState === video.HAVE_ENOUGH_DATA) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const data = imageData.data;
          
          let totalLuminance = 0;
          for (let i = 0; i < data.length; i += 4) {
            const luminance = 0.2126 * data[i] + 0.7152 * data[i+1] + 0.0722 * data[i+2];
            totalLuminance += luminance;
          }
          
          const avgBrightness = totalLuminance / (data.length / 4);
          setBrightness(avgBrightness);
          
          if (avgBrightness > BRIGHTNESS_THRESHOLD) {
            stopAlarm();
          }
        }
      }
      animationFrame = requestAnimationFrame(processFrame);
    };

    if (alarm.isRinging) {
      animationFrame = requestAnimationFrame(processFrame);
    }
    return () => cancelAnimationFrame(animationFrame);
  }, [alarm.isRinging]);

  return (
    <div className={`min-h-screen flex flex-col items-center justify-center p-8 transition-colors duration-700 ${alarm.isRinging ? 'bg-red-950 animate-pulse' : 'bg-black'}`}>
      
      {alarm.isRinging && (
        <div className="fixed top-0 left-0 w-full h-3 bg-gray-800 z-50">
          <div 
            className="h-full bg-yellow-400 transition-all duration-100 shadow-[0_0_20px_rgba(250,204,21,0.8)]"
            style={{ width: `${Math.min((brightness / BRIGHTNESS_THRESHOLD) * 100, 100)}%` }}
          />
        </div>
      )}

      <div className="z-10 text-center space-y-8 w-full max-w-md">
        <header className="space-y-2">
          <h1 className="text-5xl font-extrabold tracking-tighter text-yellow-500 uppercase italic">LuxAlarm</h1>
          <p className="text-gray-400 text-sm uppercase tracking-[0.2em]">Desperte pela luz</p>
        </header>

        <div className="mono text-7xl font-bold text-white drop-shadow-2xl">
          {currentTime.toLocaleTimeString('pt-BR', { hour12: false, hour: '2-digit', minute: '2-digit' })}
          <span className="text-2xl ml-1 text-gray-500">{currentTime.toLocaleTimeString('pt-BR', { second: '2-digit' })}</span>
        </div>

        {aiMessage && (
          <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-xl text-yellow-200 animate-in fade-in slide-in-from-bottom-4 duration-500">
             "{aiMessage}"
          </div>
        )}

        {!alarm.isRinging ? (
          <div className="bg-white/5 p-6 rounded-3xl border border-white/10 backdrop-blur-md space-y-6">
            <div className="flex flex-col items-center gap-2">
              <label className="text-xs uppercase text-gray-500 font-semibold">Horário do Alarme</label>
              <input 
                type="time" 
                value={alarm.time}
                onChange={(e) => setAlarm(prev => ({ ...prev, time: e.target.value }))}
                className="bg-transparent text-5xl mono border-none focus:ring-0 text-center text-white cursor-pointer"
              />
            </div>
            
            <button 
              onClick={() => setAlarm(prev => ({ ...prev, isActive: !prev.isActive }))}
              className={`w-full py-5 rounded-2xl font-bold text-xl transition-all duration-300 transform active:scale-95 ${
                alarm.isActive 
                ? 'bg-yellow-500 text-black shadow-[0_0_30px_rgba(234,179,8,0.4)]' 
                : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {alarm.isActive ? 'ALARME ATIVADO' : 'ATIVAR ALARME'}
            </button>
            
            {deferredPrompt && (
              <button 
                onClick={handleInstallClick}
                className="w-full py-2 text-xs text-yellow-500 border border-yellow-500/30 rounded-lg hover:bg-yellow-500/10 transition-colors"
              >
                + INSTALAR NO ANDROID
              </button>
            )}

            <p className="text-xs text-gray-500 italic">
              * Aponte a câmera para o sol ou uma luz forte para desligar.
            </p>
          </div>
        ) : (
          <div className="space-y-6 animate-in zoom-in duration-300">
            <div className="relative w-40 h-40 mx-auto">
                <div className="absolute inset-0 rounded-full border-4 border-yellow-500 animate-pulse-ring"></div>
                <div className="absolute inset-2 rounded-full bg-yellow-500/20 flex items-center justify-center">
                    <span className="text-6xl">☀️</span>
                </div>
            </div>
            <div className="space-y-1">
              <h2 className="text-4xl font-black text-white animate-bounce">ACORDA!</h2>
              <p className="text-red-400 font-bold uppercase tracking-wider">A luz é sua única saída</p>
            </div>
            
            <div className="relative overflow-hidden rounded-3xl border-2 border-yellow-500/50 w-full aspect-square bg-black shadow-2xl">
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover grayscale opacity-60" />
                <canvas ref={canvasRef} className="hidden" width="100" height="100" />
                <div className="absolute inset-0 flex flex-col items-center justify-end p-6 bg-gradient-to-t from-black/80 to-transparent">
                    <span className="text-xs mono uppercase text-yellow-500 mb-1">Captura de Intensidade</span>
                    <div className="w-full h-1 bg-white/20 rounded-full overflow-hidden">
                      <div className="h-full bg-yellow-500" style={{width: `${Math.min((brightness / BRIGHTNESS_THRESHOLD) * 100, 100)}%`}}></div>
                    </div>
                </div>
            </div>
          </div>
        )}
      </div>

      <footer className="fixed bottom-8 text-gray-700 text-[10px] tracking-widest uppercase font-bold">
        LuxAlarm v1.0 Mobile Ready
      </footer>
    </div>
  );
};

export default App;
