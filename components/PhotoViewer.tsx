
import React, { useState, useEffect } from 'react';
import { Camera, RefreshCw, X, Image as ImageIcon, Loader2, ZoomIn } from 'lucide-react';
import { photoService } from '../services/api';

interface PhotoViewerProps {
  patientId: string;
}

export const PhotoViewer: React.FC<PhotoViewerProps> = ({ patientId }) => {
  const [photos, setPhotos] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  // Reset state when patientId changes
  useEffect(() => {
    // Cleanup old object URLs to avoid memory leaks
    photos.forEach(url => URL.revokeObjectURL(url));
    
    setPhotos([]);
    setHasLoaded(false);
    setSelectedImage(null);

    // Cleanup on unmount/re-render
    return () => {
        photos.forEach(url => URL.revokeObjectURL(url));
    };
  }, [patientId]);

  const handleFetchPhotos = async () => {
    if (!patientId || patientId === '0') {
        alert("Please select a patient first.");
        return;
    }

    setLoading(true);
    try {
      const urls = await photoService.getPatientPhotos(patientId);
      setPhotos(urls);
      setHasLoaded(true);
    } catch (e) {
      alert("Failed to load photos.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 h-full flex flex-col">
      <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
        <div className="p-1.5 bg-blue-100 text-blue-600 rounded-lg">
           <Camera size={18} />
        </div>
        Patient Photos
      </h3>

      <div className="flex-1 min-h-[160px] bg-slate-50 rounded-lg border border-slate-100 p-4 relative overflow-y-auto">
        {!hasLoaded && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 gap-3">
                <ImageIcon size={48} className="opacity-20" />
                <p className="text-sm">No photos loaded for ID: <span className="font-mono text-slate-600">{patientId}</span></p>
                <button 
                    onClick={handleFetchPhotos}
                    disabled={loading}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
                >
                    {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
                    Load Photos on Demand
                </button>
            </div>
        )}

        {hasLoaded && photos.length === 0 && (
             <div className="flex flex-col items-center justify-center h-full text-slate-400">
                <p>No photos found for this patient.</p>
                <button onClick={handleFetchPhotos} className="mt-2 text-xs text-blue-600 hover:underline">Try Again</button>
             </div>
        )}

        {hasLoaded && photos.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {photos.map((url, idx) => (
                    <div key={idx} className="relative aspect-square group cursor-pointer border border-slate-200 rounded-lg overflow-hidden bg-white shadow-sm" onClick={() => setSelectedImage(url)}>
                        <img src={url} alt={`Patient photo ${idx + 1}`} className="w-full h-full object-cover transition-transform group-hover:scale-105" />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                            <ZoomIn className="text-white drop-shadow-md" size={24} />
                        </div>
                    </div>
                ))}
                
                {/* Re-fetch button at bottom */}
                <button 
                    onClick={handleFetchPhotos}
                    disabled={loading}
                    className="aspect-square flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-lg text-slate-400 hover:text-blue-600 hover:border-blue-300 hover:bg-blue-50 transition-all gap-1"
                >
                    <RefreshCw size={20} className={loading ? "animate-spin" : ""} />
                    <span className="text-xs font-medium">Reload</span>
                </button>
            </div>
        )}
      </div>

      {/* Lightbox Modal */}
      {selectedImage && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setSelectedImage(null)}>
            <button className="absolute top-4 right-4 text-white/70 hover:text-white p-2">
                <X size={32} />
            </button>
            <img 
                src={selectedImage} 
                alt="Full size" 
                className="max-w-full max-h-[90vh] rounded-lg shadow-2xl border border-white/10"
                onClick={(e) => e.stopPropagation()} 
            />
        </div>
      )}
    </div>
  );
};
