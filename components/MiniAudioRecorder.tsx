import React, { useState, useRef, useEffect } from 'react';
import { Mic, Square, Loader2, Check } from 'lucide-react';
import { RecorderState, WebhookResponse } from '../types';
import { getAudioConstraints, getSupportedMimeType } from '../utils/helpers';
import toast from 'react-hot-toast';

interface MiniAudioRecorderProps {
  onRecordingComplete: (text: string) => void;
  processAudio: (blob: Blob) => Promise<WebhookResponse>;
  label?: string;
}

export const MiniAudioRecorder: React.FC<MiniAudioRecorderProps> = ({ onRecordingComplete, processAudio, label }) => {
  const [recorderState, setRecorderState] = useState<RecorderState>(RecorderState.IDLE);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const startRecording = async () => {
    try {
      // 1. Get High Quality Audio Stream
      const stream = await navigator.mediaDevices.getUserMedia(getAudioConstraints());

      // 2. Best MIME type for device
      const mimeType = getSupportedMimeType();
      const options = mimeType ? { mimeType } : undefined;

      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const finalType = mediaRecorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalType });

        // Stop all tracks (Crucial for mobile battery/privacy light)
        stream.getTracks().forEach(track => track.stop());

        // Validate blob size to prevent instantaneous empty submissions
        if (blob.size < 1000) {
          console.warn('Recording size too small:', blob.size);
          toast.error('Recording is too short or empty. Please try speaking longer.');
          setRecorderState(RecorderState.IDLE);
          return;
        }

        // Process
        handleProcess(blob);
      };

      mediaRecorder.start(100);
      setRecorderState(RecorderState.RECORDING);
    } catch (err: any) {
      console.error('Error accessing microphone:', err);
      toast.error(`Could not access microphone: ${err.message || 'Please check permissions.'}`);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && recorderState === RecorderState.RECORDING) {
      // Ensure any pending data is flushed before stopping
      try { mediaRecorderRef.current.requestData(); } catch (e) { }
      mediaRecorderRef.current.stop();
      // State changes to processing in onstop -> handleProcess
    }
  };

  const handleProcess = async (blob: Blob) => {
    setRecorderState(RecorderState.PROCESSING);
    try {
      const data = await processAudio(blob);

      // Combine all returned fields into one string since the user selected a specific field
      const combinedText = [data.history, data.medications, data.instructions]
        .filter(t => t && t.trim().length > 0)
        .join(' ');

      if (combinedText) {
        onRecordingComplete(combinedText);
        setRecorderState(RecorderState.COMPLETED);
      } else {
        setRecorderState(RecorderState.IDLE);
      }

      // Reset after success
      setTimeout(() => {
        setRecorderState(RecorderState.IDLE);
      }, 1500);

    } catch (e: any) {
      console.error('Transcription error:', e);
      toast.error(`Failed to transcribe: ${e.message || String(e)}`);
      setRecorderState(RecorderState.IDLE);
    }
  };

  return (
    <div className="absolute top-2 right-2 z-10">
      {recorderState === RecorderState.IDLE && (
        <button
          onClick={startRecording}
          className="p-2 bg-slate-100 text-slate-500 hover:bg-red-50 hover:text-red-600 rounded-full transition-all shadow-sm border border-slate-200"
          title={`Record ${label || ''}`}
        >
          <Mic size={16} />
        </button>
      )}

      {recorderState === RecorderState.RECORDING && (
        <button
          onClick={stopRecording}
          className="p-2 bg-red-600 text-white rounded-full animate-pulse shadow-md hover:bg-red-700 transition-colors"
          title="Stop Recording"
        >
          <Square size={16} fill="currentColor" />
        </button>
      )}

      {recorderState === RecorderState.PROCESSING && (
        <div className="p-2 bg-slate-100 text-medical-600 rounded-full cursor-wait">
          <Loader2 size={16} className="animate-spin" />
        </div>
      )}

      {recorderState === RecorderState.COMPLETED && (
        <div className="p-2 bg-green-100 text-green-600 rounded-full">
          <Check size={16} />
        </div>
      )}
    </div>
  );
};
