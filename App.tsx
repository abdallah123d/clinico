import React, { useState, useEffect, useCallback } from 'react';
import { User, WebhookResponse, Appointment } from './types';
import { dbService } from './services/api';
import { getSupabaseClient } from './services/supabaseAuth';
import { tierService, TierData, FeatureFlags } from './services/tierService';
import { doctorService, DoctorInitData } from './services/doctorService';
import { cacheService } from './services/cacheService';
import { syncService } from './services/syncService';
import { AppointmentSidebar } from './components/AppointmentSidebar';
import { SettingsModal } from './components/SettingsModal';
import { StatsDashboard } from './components/StatsDashboard';
import { Header } from './components/Header';
import { PatientSearch } from './components/PatientSearch';
import { ConsultationForm } from './components/ConsultationForm';
import { ReceptionistDashboard } from './components/ReceptionistDashboard';
import { HeadDashboard } from './components/HeadDashboard';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { LoginScreen } from './components/LoginScreen';
import { DoctorClinicPanel } from './components/DoctorClinicPanel';
import { PatientProfilePanel } from './components/PatientProfilePanel';
import { SystemBanner } from './components/SystemBanner';
import { DoctorAppointmentManager } from './components/shared/DoctorAppointmentManager';
import { Toaster } from 'react-hot-toast';

import { useAppSync } from './hooks/useAppSync';
import { useAppointments } from './hooks/useAppointments';
import { useEncounterForm } from './hooks/useEncounterForm';

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);

  // Settings State
  const [showSettings, setShowSettings] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showAppointmentManager, setShowAppointmentManager] = useState(false);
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

  const [doctorDisplayName, setDoctorDisplayName] = useState('');
  const [doctorInitData, setDoctorInitData] = useState<DoctorInitData | null>(null);

  // Custom Hooks Extraction!
  const { isOnline, offlinePendingCount, syncOfflineData } = useAppSync();

  // We need to pass handleAppointmentSelect down to useAppointments, but handleAppointmentSelect
  // comes from useEncounterForm, which needs setAppointments from useAppointments. 
  // We resolve the loop via refs or late-binding callbacks:
  const handleSelectWrapper = useCallback((apt: Appointment) => {
    encounterForm.handleAppointmentSelect(apt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Bound later

  const {
    appointments, setAppointments, loadingAppointments, selectedAppointmentId, setSelectedAppointmentId,
    fetchDailyAppointments, handleNextPatient, handlePreviousPatient
  } = useAppointments(user, activeClinicId, selectedDate, handleSelectWrapper);

  const encounterForm = useEncounterForm(user, activeClinicId, isOnline, setAppointments, selectedAppointmentId, setSelectedAppointmentId);

  // Bind wrapper
  useEffect(() => {
    handleSelectWrapper.bind(null);
  }, [encounterForm]);

  useEffect(() => {
    // Clock
    const timer = setInterval(() => setCurrentDate(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  // Restore session
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      if (!data?.session?.user) return;

      const sessionUser = data.session.user;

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

      supabase.rpc('get_user_role').then(({ data: roleData, error: roleError }) => {
        if (roleError || !roleData?.found) return;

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

  // Fetch Appointments on Login & Doctor Name
  useEffect(() => {
    if (user) {
      const savedClinicId = localStorage.getItem('mediScribe_activeClinicId');
      if (savedClinicId && user.clinics?.find(c => c.id === savedClinicId)) {
        setActiveClinicId(savedClinicId);
      } else if (user.activeClinicId) {
        setActiveClinicId(user.activeClinicId);
      } else if (user.clinics && user.clinics.length > 0) {
        setActiveClinicId(user.clinics[0].id);
      }

      if (user.role === 'doctor') {
        doctorService.getDoctorInitData().then(initData => {
          if (!initData) return;
          setDoctorInitData(initData);
          if (initData.display_name?.found && initData.display_name?.name) {
            setDoctorDisplayName(initData.display_name.name);
          }
          // Map tier data to TierData format
          setTierData(initData.tier as TierData);
        });
      }
    }
  }, [user]);

  const handleClinicChange = useCallback((clinicId: string | undefined) => {
    setActiveClinicId(clinicId);
    if (clinicId) localStorage.setItem('mediScribe_activeClinicId', clinicId);
    encounterForm.resetForm();
  }, [encounterForm]);

  const handleLogout = useCallback(() => {
    setUser(null);
    setAppointments([]);
    encounterForm.resetForm();
    cacheService.clear();
  }, [encounterForm, setAppointments]);

  // Manual offline download — downloads patient profiles & records for today's appointments
  const handleDownloadOffline = useCallback(async () => {
    const toast = (await import('react-hot-toast')).default;
    try {
      const patientCount = new Set(appointments.map(a => a.patientId).filter(Boolean)).size;
      await syncService.prefetchPatientData(appointments, user?.id);
      toast.success(`Downloaded ${patientCount} patient profiles for offline use`, { duration: 3000 });
    } catch (e) {
      toast.error('Failed to download patient data for offline use', { duration: 4000 });
      throw e; // Re-throw so Header button shows error state
    }
  }, [appointments, user?.id]);

  // Determine Navigation State for Floating Buttons
  const currentIndex = appointments.findIndex(a => a.id === selectedAppointmentId);
  const canGoPrev = currentIndex > 0;
  const canGoNext = appointments.length > 0 && (selectedAppointmentId === undefined || currentIndex < appointments.length - 1);

  if (!user) {
    return (
      <>
        <Toaster position="bottom-right" reverseOrder={false} />
        <LoginScreen onLoginSuccess={setUser} />
      </>
    );
  }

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

  // DOCTOR VIEW
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col relative">
      <Toaster position="bottom-right" reverseOrder={false} />
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} tierData={tierData} onTierRefresh={() => tierService.getDoctorTier(true).then(td => setTierData(td))} />}
      {enabledFeatures.stats_dashboard && showStats && <StatsDashboard onClose={() => setShowStats(false)} clinicId={activeClinicId} />}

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

      <SystemBanner initialAnnouncements={doctorInitData?.announcements} />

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
        onDownloadOffline={handleDownloadOffline}
      />

      <DoctorClinicPanel user={user} activeClinicId={activeClinicId} onClinicChange={handleClinicChange} />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="space-y-6">
          <AppointmentSidebar
            appointments={appointments}
            isLoading={loadingAppointments}
            onSelectAppointment={encounterForm.handleAppointmentSelect}
            selectedAppointmentId={selectedAppointmentId}
            onRefresh={fetchDailyAppointments}
            user={user}
            clinicId={activeClinicId}
            selectedDate={selectedDate}
            onOpenManager={() => setShowAppointmentManager(true)}
          />

          <PatientSearch
            user={user}
            onSelectRecord={encounterForm.loadRecordIntoForm}
            clinicId={activeClinicId}
          />
        </div>

        <div className="lg:col-span-2 space-y-6">
          {enabledFeatures.patient_profile && encounterForm.isDraftFilled && encounterForm.patientIdInput && (
            <PatientProfilePanel
              patientId={encounterForm.patientIdInput}
              patientName={encounterForm.patientName}
              phoneNumber={encounterForm.phoneNumber}
              clinicId={activeClinicId}
              doctorId={user?.id}
              onLoadVisit={(data) => {
                encounterForm.setHistory(data.history);
                encounterForm.setMedications(data.medications);
                encounterForm.setInstructions(data.instructions);
                encounterForm.setIsDraftFilled(true);
                const formEl = document.getElementById('notes-form');
                if (formEl) formEl.scrollIntoView({ behavior: 'smooth' });
              }}
            />
          )}

          <ConsultationForm
            patientId={encounterForm.patientIdInput}
            setPatientId={encounterForm.setPatientIdInput}
            patientName={encounterForm.patientName}
            setPatientName={encounterForm.setPatientName}
            phoneNumber={encounterForm.phoneNumber}
            setPhoneNumber={encounterForm.setPhoneNumber}
            history={encounterForm.history}
            setHistory={encounterForm.setHistory}
            medications={encounterForm.medications}
            setMedications={encounterForm.setMedications}
            instructions={encounterForm.instructions}
            setInstructions={encounterForm.setInstructions}
            isDraftFilled={encounterForm.isDraftFilled}
            setIsDraftFilled={encounterForm.setIsDraftFilled}
            loading={encounterForm.loading}
            onSave={encounterForm.handleConfirmAndSave}
            onReset={encounterForm.resetForm}
            vitals={encounterForm.vitals}
            setVitals={encounterForm.setVitals}
            vitalsLoading={encounterForm.vitalsLoading}
            onSaveVitals={encounterForm.handleSaveVitals}
            initData={doctorInitData}
          />
        </div>
      </main>

      {/* Doctor Appointment Manager (Micro Receptionist Panel) */}
      <DoctorAppointmentManager
        isOpen={showAppointmentManager}
        onClose={() => setShowAppointmentManager(false)}
        user={user}
        clinicId={activeClinicId}
        onAppointmentsChanged={() => fetchDailyAppointments(true)}
      />
    </div>
  );
};

export default App;
