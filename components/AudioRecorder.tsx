import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Mic, Square, Play, RotateCcw, Send, Loader2, CheckCircle } from 'lucide-react';
import { RecorderState } from '../types';
import { getAudioConstraints, getSupportedMimeType } from '../utils/helpers';

interface AudioRecorderProps {
  onTranscriptionComplete: (data: { history: string; medications: string; instructions: string }) => void;
  processAudio: (blob: Blob) => Promise<any>;
}

export const AudioRecorder: React.FC<AudioRecorderProps> = ({ onTranscriptionComplete, processAudio }) => {
  const [recorderState, setRecorderState] = useState<RecorderState>(RecorderState.IDLE);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [recordingDuration, setRecordingDuration] = useState(0);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      
      // Proper AudioContext cleanup
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close();
      }
      
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startVisualizer = (stream: MediaStream) => {
    // Cleanup previous context to avoid running out of hardware contexts on mobile
    if (audioContextRef.current) {
        audioContextRef.current.close().catch(e => console.warn("Error closing audio context", e));
    }

    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const analyser = audioContext.createAnalyser();
    const source = audioContext.createMediaStreamSource(stream);
    
    source.connect(analyser);
    analyser.fftSize = 256;
    
    audioContextRef.current = audioContext;
    analyserRef.current = analyser;
    sourceRef.current = source;
    
    drawVisualizer();
  };

  const drawVisualizer = () => {
    if (!canvasRef.current || !analyserRef.current) return;
    
    const canvas = canvasRef.current;
    const canvasCtx = canvas.getContext('2d');
    if (!canvasCtx) return;

    const bufferLength = analyserRef.current.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    
    const draw = () => {
      if (recorderState !== RecorderState.RECORDING && recorderState !== RecorderState.IDLE) return;
      
      animationFrameRef.current = requestAnimationFrame(draw);
      analyserRef.current!.getByteFrequencyData(dataArray);

      canvasCtx.clearRect(0, 0, canvas.width, canvas.height);

      const barWidth = (canvas.width / bufferLength) * 2.5;
      let barHeight;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        barHeight = dataArray[i] / 2;
        
        // Gradient color based on height
        canvasCtx.fillStyle = `rgb(${barHeight + 100}, 165, 233)`; // Medical blueish
        canvasCtx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);

        x += barWidth + 1;
      }
    };

    draw();
  };

  const startRecording = async () => {
    try {
      // 1. Get High Quality Audio Stream
      const stream = await navigator.mediaDevices.getUserMedia(getAudioConstraints());
      
      startVisualizer(stream);
      
      // 2. Determine Best Supported MIME Type (Crucial for iOS/Mobile)
      const mimeType = getSupportedMimeType();
      const options = mimeType ? { mimeType } : undefined;
      console.log(`Starting recording with MIME type: ${mimeType || 'default'}`);

      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = () => {
        // Use the actual MIME type reported by the recorder if available, fallback to our selection
        const finalType = mediaRecorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalType });
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
        
        // Stop all tracks to release microphone hardware on mobile
        stream.getTracks().forEach(track => track.stop());
        
        if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      };

      mediaRecorder.start(100); // Slice chunks every 100ms for smoother data handling
      setRecorderState(RecorderState.RECORDING);
      
      timerRef.current = window.setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);

    } catch (err) {
      console.error('Error accessing microphone:', err);
      alert('Could not access microphone. Please ensure you have granted permission and are using a supported browser (Chrome, Safari, Firefox).');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && recorderState === RecorderState.RECORDING) {
      mediaRecorderRef.current.stop();
      setRecorderState(RecorderState.REVIEW);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const resetRecording = () => {
    setAudioBlob(null);
    setAudioUrl(null);
    setRecordingDuration(0);
    setRecorderState(RecorderState.IDLE);
    chunksRef.current = [];
  };

  const handleSendToWebhook = async () => {
    if (!audioBlob) return;
    
    setRecorderState(RecorderState.PROCESSING);
    
    try {
      const data = await processAudio(audioBlob);
      
      // Mark as completed to show success message
      setRecorderState(RecorderState.COMPLETED);
      
      // Update parent component with data
      onTranscriptionComplete(data);
      
      // Wait 2 seconds before resetting to allow user to see the success state
      setTimeout(() => {
        resetRecording();
      }, 2000);
    } catch (e) {
      console.error(e);
      alert("Failed to process audio.");
      setRecorderState(RecorderState.REVIEW);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
      <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
        <div className={`w-3 h-3 rounded-full ${recorderState === RecorderState.RECORDING ? 'bg-red-500 animate-pulse' : 'bg-slate-300'}`}></div>
        Audio Notes Recorder
      </h3>

      {/* Visualizer Canvas */}
      <div className="bg-slate-50 rounded-lg h-32 mb-6 flex items-center justify-center border border-slate-100 overflow-hidden relative">
        {recorderState === RecorderState.IDLE && !audioUrl && (
          <span className="text-slate-400 text-sm">Ready to record...</span>
        )}
        <canvas ref={canvasRef} width={600} height={128} className="w-full h-full absolute top-0 left-0" />
      </div>

      <div className="flex items-center justify-between">
        <div className="text-2xl font-mono text-slate-700 font-medium">
          {formatTime(recordingDuration)}
        </div>

        <div className="flex gap-3">
          {recorderState === RecorderState.IDLE && (
            <button
              onClick={startRecording}
              className="flex items-center gap-2 px-6 py-3 bg-red-600 text-white rounded-full hover:bg-red-700 transition-colors shadow-md"
            >
              <Mic size={20} />
              Record
            </button>
          )}

          {recorderState === RecorderState.RECORDING && (
            <button
              onClick={stopRecording}
              className="flex items-center gap-2 px-6 py-3 bg-slate-800 text-white rounded-full hover:bg-slate-900 transition-colors shadow-md"
            >
              <Square size={20} />
              Stop
            </button>
          )}

          {recorderState === RecorderState.REVIEW && (
            <>
               <button
                onClick={resetRecording}
                className="p-3 text-slate-500 hover:bg-slate-100 rounded-full transition-colors"
                title="Discard & Restart"
              >
                <RotateCcw size={20} />
              </button>

              {audioUrl && (
                <audio src={audioUrl} controls className="h-10 w-48 hidden sm:block" />
              )}

              <button
                onClick={handleSendToWebhook}
                className="flex items-center gap-2 px-6 py-3 bg-medical-600 text-white rounded-full hover:bg-medical-700 transition-colors shadow-md"
              >
                <Send size={18} />
                Transcribe & Fill
              </button>
            </>
          )}

          {recorderState === RecorderState.PROCESSING && (
            <button disabled className="flex items-center gap-2 px-6 py-3 bg-medical-500/50 text-white rounded-full cursor-wait">
              <Loader2 size={20} className="animate-spin" />
              Processing...
            </button>
          )}

          {recorderState === RecorderState.COMPLETED && (
             <button disabled className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-full shadow-md animate-pulse">
              <CheckCircle size={20} />
              Sent & Transcribed!
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
