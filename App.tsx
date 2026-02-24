import React, { useState, useEffect } from 'react';
import { User, PatientRecord, WebhookResponse, Appointment, Clinic } from './types';
import { dbService, transcriptionService } from './services/api';
import { syncService } from './services/syncService';
import { getSupabaseClient } from './services/supabaseAuth';
import { tierService, TierData, FeatureFlags } from './services/tierService';
import { AppointmentSidebar } from './components/AppointmentSidebar';
import { SettingsModal } from './components/SettingsModal';
import { StatsDashboard } from './components/StatsDashboard';
import { Header } from './components/Header';
import { PatientSearch } from './components/PatientSearch';
import { ConsultationForm } from './components/ConsultationForm';
import { ReceptionistDashboard } from './components/ReceptionistDashboard';
import { HeadDashboard } from './components/HeadDashboard';
import { generateTempId, formatPhoneForDisplay, formatPhoneForDB, isValidPhone, formatEgyptDate, getEgyptDateStr, getEgyptISOString, EGYPT_TIMEZONE } from './utils/helpers';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { LoginScreen } from './components/LoginScreen';
import { DoctorClinicPanel } from './components/DoctorClinicPanel';
import { PatientProfilePanel } from './components/PatientProfilePanel';
import { SystemBanner } from './components/SystemBanner';
import toast, { Toaster } from 'react-hot-toast';

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);

  // Settings State
  const [showSettings, setShowSettings] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [activeClinicId, setActiveClinicId] = useState<string | undefined>(undefined);

  // Tier & Feature Flags
  const [tierData, setTierData] = useState<TierData | null>(null);
  const enabledFeatures: FeatureFlags = tierData?.features ?? {
    patient_profile: false, prescription_invoice: false, stats_dashboard: false,
    head_role: false, custom_drugs: true, whatsapp_notifications: false, audio_transcription: true
  };

  // Dashboard State
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());

  // Appointments State
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loadingAppointments, setLoadingAppointments] = useState(false);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string | undefined>(undefined);

  // New Record State
  const [patientIdInput, setPatientIdInput] = useState(generateTempId());
  const [patientName, setPatientName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [history, setHistory] = useState('');
  const [medications, setMedications] = useState('');
  const [instructions, setInstructions] = useState('');
  const [isDraftFilled, setIsDraftFilled] = useState(false);

  // Vitals state for per-encounter tracking
  const [vitals, setVitals] = useState({
    bp_systolic: '', bp_diastolic: '', heart_rate: '',
    temperature: '', rbs: '', respiratory_rate: '', body_weight: '', hba1c: ''
  });
  const emptyVitals = { bp_systolic: '', bp_diastolic: '', heart_rate: '', temperature: '', rbs: '', respiratory_rate: '', body_weight: '', hba1c: '' };
  const [vitalsLoading, setVitalsLoading] = useState(false);

  useEffect(() => {
    // Clock
    const timer = setInterval(() => setCurrentDate(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  // Restore session on page load / refresh
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      if (!data?.session?.user) return;

      const sessionUser = data.session.user;

      // OFFLINE RESTORE BYPASS
      if (!navigator.onLine) {
        try {
          const cachedRaw = localStorage.getItem('mediscribe_cached_role');
          if (cachedRaw) {
            const cached = JSON.parse(cachedRaw);
            setUser({
              id: sessionUser.id,
              email: sessionUser.email || '',
              name: sessionUser.user_metadata?.name || sessionUser.email?.split('@')[0] || '',
              role: cached.role,
              clinics: cached.clinics || [],
              activeClinicId: cached.clinics?.[0]?.id || undefined
            });
            return;
          }
        } catch (e) {
          console.warn("Failed to load offline cached role", e);
        }
      }

      // ONLINE FETCH
      supabase.rpc('get_user_role').then(({ data: roleData, error: roleError }) => {
        if (roleError || !roleData?.found) return;

        // Cache for offline
        localStorage.setItem('mediscribe_cached_role', JSON.stringify({
          role: roleData.role,
          clinics: roleData.clinics
        }));

        setUser({
          id: sessionUser.id,
          email: sessionUser.email || '',
          name: sessionUser.user_metadata?.name || sessionUser.email?.split('@')[0] || '',
          role: roleData.role,
          clinics: roleData.clinics || [],
          activeClinicId: roleData.clinics?.[0]?.id || undefined
        });
      });
    });
  }, []);

  const [doctorDisplayName, setDoctorDisplayName] = useState('');

  // Fetch Appointments on Login & Doctor Name
  useEffect(() => {
    if (user) {
      // Set initial active clinic from user profile or localStorage
      const savedClinicId = localStorage.getItem('mediScribe_activeClinicId');
      if (savedClinicId && user.clinics?.find(c => c.id === savedClinicId)) {
        setActiveClinicId(savedClinicId);
      } else if (user.activeClinicId) {
        setActiveClinicId(user.activeClinicId);
      } else if (user.clinics && user.clinics.length > 0) {
        setActiveClinicId(user.clinics[0].id);
      }
      fetchDailyAppointments();
      if (user.role === 'doctor') {
        dbService.getDoctorDisplayName().then(res => {
          if (res.found && res.name) setDoctorDisplayName(res.name);
        });
        // Fetch tier data
        tierService.getDoctorTier().then(td => setTierData(td));
      }
    }
  }, [user]);

  // Offline Sync Management
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [offlinePendingCount, setOfflinePendingCount] = useState(0);

  useEffect(() => {
    // Initial count
    setOfflinePendingCount(syncService.getQueueCount());

    const handleOnline = () => {
      setIsOnline(true);
      // Auto-sync when back online
      syncOfflineData();
    };

    const handleOffline = () => setIsOnline(false);

    // Custom event to update count from other components
    const handleQueueUpdate = () => setOfflinePendingCount(syncService.getQueueCount());

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('offline-queue-updated', handleQueueUpdate);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('offline-queue-updated', handleQueueUpdate);
    };
  }, []);

  const syncOfflineData = async () => {
    if (syncService.getQueueCount() === 0) return;

    const result = await syncService.processSyncQueue();

    // Update count immediately
    setOfflinePendingCount(syncService.getQueueCount());

    if (result.success > 0) {
      toast.success(`Synced ${result.success} offline records successfully!`);
    }
    if (result.failed > 0 && navigator.onLine) {
      console.warn(`[Sync] ${result.failed} records failed to sync. Will retry later.`);
    }
  };

  const fetchDailyAppointments = React.useCallback(async (silent = false) => {
    if (!user) return;
    if (!silent) setLoadingAppointments(true);
    try {
      const dateStr = selectedDate.toLocaleDateString('en-CA', { timeZone: EGYPT_TIMEZONE });
      const data = await dbService.getDailyAppointments(user.id, user.email, user.role, activeClinicId, dateStr);
      setAppointments(data);
    } catch (e) {
      console.error("Failed to fetch appointments", e);
    } finally {
      if (!silent) setLoadingAppointments(false);
    }
  }, [user, activeClinicId, selectedDate]);

  // Re-fetch when clinic changes
  // Re-fetch when clinic or selectedDate changes
  useEffect(() => {
    if (user) {
      fetchDailyAppointments();
    }
  }, [activeClinicId, selectedDate]);

  const handleClinicChange = React.useCallback((clinicId: string | undefined) => {
    setActiveClinicId(clinicId);
    if (clinicId) localStorage.setItem('mediScribe_activeClinicId', clinicId);
    resetForm();
  }, []);

  const resetForm = React.useCallback(() => {
    setHistory('');
    setMedications('');
    setInstructions('');
    setPhoneNumber('');
    setPatientName('');
    setPatientIdInput(generateTempId());
    setIsDraftFilled(false);
    setSelectedAppointmentId(undefined);
    setVitals(emptyVitals);
  }, []);

  const handleLogout = React.useCallback(() => {
    setUser(null);
    setAppointments([]);
    resetForm();
  }, [resetForm]);

  const loadRecordIntoForm = React.useCallback((record: PatientRecord) => {
    setPatientIdInput(record.patientId);
    setHistory(record.history || '');
    setMedications(record.medications || '');
    setInstructions(record.instructions || '');
    setPhoneNumber(formatPhoneForDisplay(record.phoneNumber || ''));
    if (record.patientName) {
      setPatientName(record.patientName);
    } else {
      // Keep existing name if not present in record, or clear if strict
      // For now, let's clear only if we really want to, but better to keep empty if undefined
      // setPatientName(''); 
    }
    // Actually, if we are loading a record, we should probably set the name if we have it from the join
    setPatientName(record.patientName || '');
    setIsDraftFilled(true);

    // Scroll to profile if exists, else form
    setTimeout(() => {
      const targetElement = document.getElementById('patient-profile-panel') || document.getElementById('notes-form');
      if (targetElement) targetElement.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  }, []);

  const handleAppointmentSelect = React.useCallback(async (apt: Appointment) => {
    setSelectedAppointmentId(apt.id);

    // 1. Auto-fill form with Basic Info
    setPatientIdInput(apt.patientId.toString());
    setPatientName(apt.name);
    setPhoneNumber(apt.phoneNumber);

    // 2. Clear current form fields temporarily
    setHistory('');
    setMedications('');
    setInstructions('');

    setIsDraftFilled(true);

    // Scroll to profile if exists, else form immediately
    setTimeout(() => {
      const targetElement = document.getElementById('patient-profile-panel') || document.getElementById('notes-form');
      if (targetElement) targetElement.scrollIntoView({ behavior: 'smooth' });
    }, 50);

    // 3. Fetch Previous History (Automated Retrieval)
    try {
      const records = await dbService.getRecordsByPatientId(apt.patientId, user?.id);

      if (records.length > 0) {
        // Use the first returned record (assuming latest/most relevant)
        const latestRecord = records[0];
        setHistory(latestRecord.history || '');
        setMedications(latestRecord.medications || '');
        setInstructions(latestRecord.instructions || '');

        // Use record phone if appointment didn't have one
        if (!apt.phoneNumber && latestRecord.phoneNumber) {
          setPhoneNumber(formatPhoneForDisplay(latestRecord.phoneNumber));
        }
      }
    } catch (e) {
      console.error("Background fetch for patient history failed", e);
    }
  }, [user]);

  // Navigation Logic
  const handleNextPatient = () => {
    if (appointments.length === 0) return;

    const currentIndex = appointments.findIndex(a => a.id === selectedAppointmentId);
    if (currentIndex === -1) {
      // If none selected, select the first one
      handleAppointmentSelect(appointments[0]);
    } else if (currentIndex < appointments.length - 1) {
      // Select next
      handleAppointmentSelect(appointments[currentIndex + 1]);
    }
  };

  const handlePreviousPatient = () => {
    if (appointments.length === 0) return;

    const currentIndex = appointments.findIndex(a => a.id === selectedAppointmentId);
    if (currentIndex > 0) {
      // Select previous
      handleAppointmentSelect(appointments[currentIndex - 1]);
    }
  };

  // Kept in case we want to re-add main recorder, but unused for now
  const onTranscriptionComplete = (data: WebhookResponse) => {
    setHistory(data.history);
    setMedications(data.medications);
    setInstructions(data.instructions);
    setIsDraftFilled(true);
    const formElement = document.getElementById('notes-form');
    if (formElement) formElement.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSaveVitals = async () => {
    if (!patientIdInput) {
      toast.error('Please enter a Patient ID first.');
      return;
    }
    setVitalsLoading(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error('Not connected');
      const currentClinic = user!.clinics?.find(c => c.id === activeClinicId);
      const doctorId = currentClinic?.doctorId || user!.id;
      const isUUID = (v: any) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
      const { data, error } = await supabase.rpc('save_vitals_only', {
        p_patient_id: Number(patientIdInput),
        p_doctor_id: isUUID(doctorId) ? doctorId : null,
        p_clinic_id: isUUID(activeClinicId) ? activeClinicId : null,
        p_bp_systolic: vitals.bp_systolic ? parseInt(vitals.bp_systolic) : null,
        p_bp_diastolic: vitals.bp_diastolic ? parseInt(vitals.bp_diastolic) : null,
        p_heart_rate: vitals.heart_rate ? parseInt(vitals.heart_rate) : null,
        p_temperature: vitals.temperature ? parseFloat(vitals.temperature) : null,
        p_rbs: vitals.rbs ? parseInt(vitals.rbs) : null,
        p_respiratory_rate: vitals.respiratory_rate ? parseInt(vitals.respiratory_rate) : null,
        p_body_weight: vitals.body_weight ? parseFloat(vitals.body_weight) : null,
        p_hba1c: vitals.hba1c ? parseFloat(vitals.hba1c) : null
      });
      if (error) throw error;
      toast.success('✅ Vitals saved successfully!');
    } catch (err: any) {
      toast.error(`Error saving vitals: ${err.message}`);
    } finally {
      setVitalsLoading(false);
    }
  };

  const handleConfirmAndSave = async () => {
    if (!patientIdInput) {
      toast.error("Please enter a Patient ID for this record.");
      return;
    }

    const patientIdInt = parseInt(patientIdInput, 10);
    if (isNaN(patientIdInt)) {
      toast.error("Patient ID must be an integer.");
      return;
    }

    // Phone Validation
    if (phoneNumber && !isValidPhone(phoneNumber)) {
      toast.error("Invalid Phone Number Format. Expected 7 to 15 digits (e.g. +1234567890 or 01xxxxxxxxx).");
      return;
    }

    setLoading(true);
    const recordData: PatientRecord & Record<string, any> = {
      id: generateTempId(),
      patientId: patientIdInput,
      patientName,
      doctorId: user!.id,
      doctorEmail: user!.email,
      date: getEgyptISOString(),
      phoneNumber: formatPhoneForDB(phoneNumber),
      history,
      medications,
      instructions,
      appointmentId: selectedAppointmentId || undefined,
      clinicId: activeClinicId,
      status: 'confirmed' as const,
      bp_systolic: vitals.bp_systolic ? parseInt(vitals.bp_systolic) : null,
      bp_diastolic: vitals.bp_diastolic ? parseInt(vitals.bp_diastolic) : null,
      heart_rate: vitals.heart_rate ? parseInt(vitals.heart_rate) : null,
      temperature: vitals.temperature ? parseFloat(vitals.temperature) : null,
      rbs: vitals.rbs ? parseInt(vitals.rbs) : null,
      respiratory_rate: vitals.respiratory_rate ? parseInt(vitals.respiratory_rate) : null,
      body_weight: vitals.body_weight ? parseFloat(vitals.body_weight) : null,
      hba1c: vitals.hba1c ? parseFloat(vitals.hba1c) : null
    };

    try {
      // 1. Save to Supabase Table (Critical)
      const dbResult = await dbService.savePatientEncounter(recordData);

      if (!dbResult.success) {
        throw new Error(dbResult.message);
      }

      // Notify user of DB success
      // alert(`✅ ${dbResult.message}\nNow sending to Webhook...`); 

      // 2. Send JSON data to Save Webhook (Secondary)
      let webhookSuccess = false;
      if (isOnline) {
        try {
          await transcriptionService.sendConfirmedData(recordData);
          webhookSuccess = true;
        } catch (webhookErr) {
          console.error("Webhook Failed:", webhookErr);
          // We continue because DB save was successful
        }
      }

      // 3. Update Local Appointment Status if one was selected
      if (selectedAppointmentId) {
        setAppointments(prev => prev.map(apt =>
          apt.id === selectedAppointmentId
            ? { ...apt, status: 'completed' }
            : apt
        ));
      }

      // Final Status Report
      const statusMsg = `
      ✅ Database: Saved Successfully
      ${webhookSuccess ? '✅ Webhook: Sent Successfully' : (isOnline ? '⚠️ Webhook: Failed (Data is safe in DB)' : '⚠️ Webhook: Skipped (Offline)')}
      `;

      toast.success(statusMsg, { duration: 4000 });
      resetForm();

    } catch (error: any) {
      console.error("Save Error:", error);

      // Offline / Network Error Handling
      // Check navigator.onLine or error message implies network failure
      if (!navigator.onLine || error.message?.toLowerCase().includes('fetch') || error.message?.toLowerCase().includes('network') || error.message?.toLowerCase().includes('failed to fetch')) {
        syncService.addToQueue(recordData);

        toast.error("⚠️ You are OFFLINE. Record saved to local queue. It will sync automatically when connection is restored.", { duration: 6000 });
        resetForm();

        // If appointment selected, mark as completed locally too?
        if (selectedAppointmentId) {
          setAppointments(prev => prev.map(apt => apt.id === selectedAppointmentId ? { ...apt, status: 'completed' } : apt));
        }
        return;
      }

      toast.error(`Error processing record: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };



  // Determine Navigation State for Floating Buttons
  const currentIndex = appointments.findIndex(a => a.id === selectedAppointmentId);
  const canGoPrev = currentIndex > 0;
  // Can go next if list has items AND (none selected OR not last item)
  const canGoNext = appointments.length > 0 && (selectedAppointmentId === undefined || currentIndex < appointments.length - 1);

  if (!user) {
    return (
      <>
        <Toaster position="bottom-right" reverseOrder={false} />
        <LoginScreen onLoginSuccess={setUser} />
      </>
    );
  }

  // --- RECEPTIONIST VIEW ---
  if (user.role === 'receptionist') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col relative">
        <Toaster position="bottom-right" reverseOrder={false} />
        <SystemBanner />
        <Header
          user={user}
          currentDate={currentDate}
          onLogout={handleLogout}
          onOpenSettings={() => setShowSettings(true)}
          clinics={user.clinics}
          activeClinicId={activeClinicId}
          onClinicChange={handleClinicChange}
          offlinePendingCount={offlinePendingCount}
          isOnline={isOnline}
          onManualSync={syncOfflineData}
        />
        <DoctorClinicPanel user={user} activeClinicId={activeClinicId} onClinicChange={handleClinicChange} />
        <ReceptionistDashboard
          user={user}
          appointments={appointments}
          isLoading={loadingAppointments}
          onRefreshAppointments={() => fetchDailyAppointments(true)}
          clinicId={activeClinicId}
          selectedDate={selectedDate}
          onDateChange={setSelectedDate}
        />
      </div>
    );
  }

  // --- HEAD VIEW ---
  if (user.role === 'head') {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col relative">
        <Toaster position="bottom-right" reverseOrder={false} />
        <SystemBanner />
        <Header
          user={user}
          currentDate={currentDate}
          onLogout={handleLogout}
          onOpenSettings={() => setShowSettings(false)}
          clinics={user.clinics}
          activeClinicId={activeClinicId}
          onClinicChange={handleClinicChange}
          offlinePendingCount={offlinePendingCount}
          isOnline={isOnline}
          onManualSync={syncOfflineData}
        />
        <HeadDashboard
          user={user}
          clinics={user.clinics}
          activeClinicId={activeClinicId}
        />
      </div>
    );
  }

  // --- DOCTOR VIEW ---
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col relative">
      <Toaster position="bottom-right" reverseOrder={false} />
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} tierData={tierData} onTierRefresh={() => tierService.getDoctorTier(true).then(td => setTierData(td))} />}
      {enabledFeatures.stats_dashboard && showStats && <StatsDashboard onClose={() => setShowStats(false)} clinicId={activeClinicId} />}

      {/* Floating Navigation Buttons (Doctor Only) */}
      {appointments.length > 0 && (
        <>
          <button
            onClick={handlePreviousPatient}
            disabled={!canGoPrev}
            className={`fixed left-4 top-1/2 -translate-y-1/2 z-40 p-3 rounded-full shadow-xl transition-all border border-slate-200 ${canGoPrev ? 'bg-white text-slate-700 hover:bg-slate-50 hover:text-medical-600 hover:scale-110' : 'bg-slate-100 text-slate-300 cursor-not-allowed opacity-50'}`}
            title="Previous Patient"
          >
            <ChevronLeft size={24} />
          </button>

          <button
            onClick={handleNextPatient}
            disabled={!canGoNext}
            className={`fixed right-4 top-1/2 -translate-y-1/2 z-40 p-3 rounded-full shadow-xl transition-all border border-slate-200 ${canGoNext ? 'bg-white text-slate-700 hover:bg-slate-50 hover:text-medical-600 hover:scale-110' : 'bg-slate-100 text-slate-300 cursor-not-allowed opacity-50'}`}
            title="Next Patient"
          >
            <ChevronRight size={24} />
          </button>
        </>
      )}

      <SystemBanner />

      <Header
        user={user}
        doctorName={doctorDisplayName}
        currentDate={currentDate}
        onLogout={handleLogout}
        onOpenSettings={() => setShowSettings(true)}
        onOpenStats={() => setShowStats(true)}
        clinics={user.clinics}
        activeClinicId={activeClinicId}
        onClinicChange={handleClinicChange}
        offlinePendingCount={offlinePendingCount}
        isOnline={isOnline}
        onManualSync={syncOfflineData}
      />

      <DoctorClinicPanel user={user} activeClinicId={activeClinicId} onClinicChange={handleClinicChange} />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full grid grid-cols-1 lg:grid-cols-3 gap-8">

        {/* Left Column: Appointments & Patient Lookup */}
        <div className="space-y-6">
          <AppointmentSidebar
            appointments={appointments}
            isLoading={loadingAppointments}
            onSelectAppointment={handleAppointmentSelect}
            selectedAppointmentId={selectedAppointmentId}
            onRefresh={fetchDailyAppointments}
            user={user}
            clinicId={activeClinicId}
            selectedDate={selectedDate}
          />

          <PatientSearch
            user={user}
            onSelectRecord={loadRecordIntoForm}
            clinicId={activeClinicId}
          />
        </div>

        {/* Center & Right: Template (Spans 2 columns) */}
        <div className="lg:col-span-2 space-y-6">

          {/* Patient Medical Profile (shows when a patient is selected) */}
          {enabledFeatures.patient_profile && isDraftFilled && patientIdInput && (
            <PatientProfilePanel
              patientId={patientIdInput}
              patientName={patientName}
              phoneNumber={phoneNumber}
              clinicId={activeClinicId}
              onLoadVisit={(data) => {
                setHistory(data.history);
                setMedications(data.medications);
                setInstructions(data.instructions);
                setIsDraftFilled(true);
                const formEl = document.getElementById('notes-form');
                if (formEl) formEl.scrollIntoView({ behavior: 'smooth' });
              }}
            />
          )}

          <ConsultationForm
            patientId={patientIdInput}
            setPatientId={setPatientIdInput}
            patientName={patientName}
            setPatientName={setPatientName}
            phoneNumber={phoneNumber}
            setPhoneNumber={setPhoneNumber}
            history={history}
            setHistory={setHistory}
            medications={medications}
            setMedications={setMedications}
            instructions={instructions}
            setInstructions={setInstructions}
            isDraftFilled={isDraftFilled}
            setIsDraftFilled={setIsDraftFilled}
            loading={loading}
            onSave={handleConfirmAndSave}
            onReset={resetForm}
            vitals={vitals}
            setVitals={setVitals}
            vitalsLoading={vitalsLoading}
            onSaveVitals={handleSaveVitals}
          />

        </div>
      </main>
    </div>
  );
};

export default App;
