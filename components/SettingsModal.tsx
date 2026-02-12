
import React, { useState, useEffect } from 'react';
import { Settings, X, Shield, Link as LinkIcon, Loader2, Cloud, AlertTriangle } from 'lucide-react';
import { 
  getSupabaseConfig, updateSupabaseConfig,
  transcriptionService
} from '../services/api';

interface SettingsModalProps {
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
  const [testingConnection, setTestingConnection] = useState(false);
  const [supabaseUrl, setSupabaseUrl] = useState('');
  const [supabaseKey, setSupabaseKey] = useState('');
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // Initialize settings on mount
  useEffect(() => {
    const sbConfig = getSupabaseConfig();
    setSupabaseUrl(sbConfig.url);
    setSupabaseKey(sbConfig.key);
  }, []);

  const handleSaveSettings = () => {
    // Save Supabase Config
    updateSupabaseConfig(supabaseUrl, supabaseKey);

    alert("Configuration updated successfully.");
    onClose();
  };

  const handleTestEdgeFunction = async () => {
    setTestingConnection(true);
    setTestResult(null);
    try {
      const result = await transcriptionService.testConnection();
      setTestResult(result);
    } catch (e) {
      setTestResult({ success: false, message: "Unexpected error during test" });
    } finally {
      setTestingConnection(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[95vh]">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <Settings className="text-slate-500" />
            System Configuration
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
            <X size={24} />
          </button>
        </div>
        
        <div className="p-6 space-y-6 overflow-y-auto">

          {/* Supabase Authentication Config */}
          <div className="bg-blue-50 p-4 rounded-lg border border-blue-100 mb-6">
            <h4 className="text-sm font-bold text-blue-800 mb-3 flex items-center gap-2">
               <Shield size={16} /> Authentication & Gateway (Supabase)
            </h4>
            <div className="space-y-4">
                <div>
                    <label className="block text-xs font-semibold text-blue-700 mb-1">Project URL</label>
                    <input
                        className="w-full p-2 border border-blue-200 rounded text-sm bg-white"
                        placeholder="https://your-project.supabase.co"
                        value={supabaseUrl}
                        onChange={(e) => setSupabaseUrl(e.target.value)}
                    />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-blue-700 mb-1">Anon Key</label>
                    <input
                        type="password"
                        className="w-full p-2 border border-blue-200 rounded text-sm bg-white"
                        placeholder="eyJh..."
                        value={supabaseKey}
                        onChange={(e) => setSupabaseKey(e.target.value)}
                    />
                </div>
                
                <div className="bg-blue-100/50 p-3 rounded border border-blue-100 text-xs text-blue-800 leading-relaxed">
                    <strong>Note:</strong> All Webhook Integrations (N8N/Make) are now routed securely through your Supabase Edge Function (<code>smart-api</code>). 
                    <br/><br/>
                    Please ensure you have deployed the Edge Function and set the appropriate secrets (<code>N8N_URL_TRANSCRIPTION</code>, etc.) in your Supabase Dashboard.
                </div>
            </div>
          </div>
          
          <div className="border-t border-slate-100 pt-6">
            <h4 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
                <Cloud size={16} /> Connection Status
            </h4>
            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                <div className="flex items-center justify-between mb-2">
                    <div>
                        <p className="text-sm font-medium text-slate-700">Test Edge Function Proxy</p>
                        <p className="text-xs text-slate-500">Verifies your app can reach the secure proxy.</p>
                    </div>
                    <button 
                        onClick={handleTestEdgeFunction} 
                        disabled={testingConnection} 
                        className="px-4 py-2 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 shadow-sm flex items-center gap-2 text-sm font-medium"
                    >
                        {testingConnection ? <Loader2 size={16} className="animate-spin" /> : <LinkIcon size={16} />}
                        Test Connection
                    </button>
                </div>
                
                {testResult && (
                    <div className={`mt-3 p-3 rounded text-sm flex items-start gap-2 ${testResult.success ? 'bg-green-50 text-green-700 border border-green-100' : 'bg-red-50 text-red-700 border border-red-100'}`}>
                        {testResult.success ? (
                             <span>{testResult.message}</span>
                        ) : (
                            <div>
                                <div className="font-bold flex items-center gap-1"><AlertTriangle size={14}/> Connection Failed</div>
                                <p>{testResult.message}</p>
                                {testResult.message.includes("401") && (
                                    <div className="mt-2 text-xs bg-white p-2 rounded border border-red-200">
                                        <strong>Fix:</strong> Go to Supabase Dashboard &rarr; Edge Functions &rarr; smart-api &rarr; Settings &rarr; <strong>Disable "Enforce JWT Verification"</strong>.
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
          </div>

        </div>

        <div className="p-6 border-t border-slate-100 bg-slate-50 flex justify-end items-center gap-3">
            <button 
              onClick={onClose}
              className="px-4 py-2 text-slate-600 hover:bg-slate-200 rounded-lg transition-colors font-medium text-sm"
            >
              Cancel
            </button>
            <button 
              onClick={handleSaveSettings}
              className="px-6 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors font-medium text-sm"
            >
              Save Configuration
            </button>
        </div>
      </div>
    </div>
  );
};
