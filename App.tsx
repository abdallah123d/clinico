
import React, { useState, useEffect } from 'react';
import { User, PatientRecord, WebhookResponse, Appointment } from './types';
import { dbService, transcriptionService } from './services/api';
import { AudioRecorder } from './components/AudioRecorder'; // Kept for reference but unused in this view
import { AppointmentSidebar } from './components/AppointmentSidebar';
import { SettingsModal } from './components/SettingsModal';
import { LoginScreen } from './components/LoginScreen';
import { Header } from './components/Header';
import { PatientSearch } from './components/PatientSearch';
import { ConsultationForm } from './components/ConsultationForm';
import { ReceptionistDashboard } from './components/ReceptionistDashboard';
import { generateTempId, formatPhoneForDisplay, formatPhoneForDB, isValidEgyptPhone } from './utils/helpers';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);
  
  // Settings State
  const [showSettings, setShowSettings] = useState(false);

  // Dashboard State
  const [currentDate, setCurrentDate] = useState(new Date());
  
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

  useEffect(() => {
    // Clock
    const timer = setInterval(() => setCurrentDate(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  // Fetch Appointments on Login
  useEffect(() => {
    if (user) {
      fetchDailyAppointments();
    }
  }, [user]);

  const fetchDailyAppointments = async (silent = false) => {
    if (!user) return;
    if (!silent) setLoadingAppointments(true);
    try {
      const data = await dbService.getDailyAppointments(user.id, user.email, user.role);
      setAppointments(data);
    } catch (e) {
      console.error("Failed to fetch appointments", e);
    } finally {
      if (!silent) setLoadingAppointments(false);
    }
  };

  const handleLogout = () => {
    setUser(null);
    setAppointments([]);
    resetForm();
  };

  const loadRecordIntoForm = (record: PatientRecord) => {
    setPatientIdInput(record.patientId);
    setHistory(record.history || '');
    setMedications(record.medications || '');
    setInstructions(record.instructions || '');
    setPhoneNumber(formatPhoneForDisplay(record.phoneNumber || ''));
    setPatientName(''); // Clear name as records don't strictly contain it yet
    setIsDraftFilled(true);
    
    // Scroll to form
    const formElement = document.getElementById('notes-form');
    if (formElement) formElement.scrollIntoView({ behavior: 'smooth' });
  };

  const handleAppointmentSelect = async (apt: Appointment) => {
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

    // Scroll to form immediately
    const formElement = document.getElementById('notes-form');
    if (formElement) formElement.scrollIntoView({ behavior: 'smooth' });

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
  };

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

  const handleConfirmAndSave = async () => {
    if (!patientIdInput) {
      alert("Please enter a Patient ID for this record.");
      return;
    }

    const patientIdInt = parseInt(patientIdInput, 10);
    if (isNaN(patientIdInt)) {
        alert("Patient ID must be an integer.");
        return;
    }

    // Phone Validation
    if (phoneNumber && !isValidEgyptPhone(phoneNumber)) {
      alert("Invalid Phone Number Format. expected: 01xxxxxxxxx (11 digits starting with 01)");
      return;
    }

    setLoading(true);
    const recordData = {
      patientId: patientIdInt, // Sending as Number (Int)
      patientName, // Included in payload
      doctorId: user!.id,
      doctorEmail: user!.email,
      date: new Date().toISOString(),
      phoneNumber: formatPhoneForDB(phoneNumber), // Format before sending
      history,
      medications,
      instructions,
      status: 'confirmed' as const
    };

    try {
      // 1. Save to internal DB (Mock/Log)
      await dbService.saveRecord(recordData);
      
      // 2. Send JSON data to Save Webhook
      await transcriptionService.sendConfirmedData(recordData);

      // 3. Update Local Appointment Status if one was selected
      if (selectedAppointmentId) {
        setAppointments(prev => prev.map(apt => 
          apt.id === selectedAppointmentId 
          ? { ...apt, status: 'completed' } 
          : apt
        ));
      }

      alert(`Record for Patient ${patientIdInt} confirmed and sent to storage.`);
      resetForm();
    } catch (error) {
      console.error(error);
      alert("Error processing record. Check console for details.");
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setHistory('');
    setMedications('');
    setInstructions('');
    setPhoneNumber('');
    setPatientName('');
    setPatientIdInput(generateTempId());
    setIsDraftFilled(false);
    setSelectedAppointmentId(undefined);
  };

  // Determine Navigation State for Floating Buttons
  const currentIndex = appointments.findIndex(a => a.id === selectedAppointmentId);
  const canGoPrev = currentIndex > 0;
  // Can go next if list has items AND (none selected OR not last item)
  const canGoNext = appointments.length > 0 && (selectedAppointmentId === undefined || currentIndex < appointments.length - 1);

  if (!user) {
    return <LoginScreen onLoginSuccess={setUser} />;
  }

  // --- RECEPTIONIST VIEW ---
  if (user.role === 'receptionist') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col relative">
        {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
        <Header 
            user={user} 
            currentDate={currentDate} 
            onLogout={handleLogout} 
            onOpenSettings={() => setShowSettings(true)} 
        />
        <ReceptionistDashboard 
            user={user}
            appointments={appointments}
            isLoading={loadingAppointments}
            onRefreshAppointments={() => fetchDailyAppointments(false)}
        />
      </div>
    );
  }

  // --- DOCTOR VIEW ---
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col relative">
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
      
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

      <Header 
        user={user} 
        currentDate={currentDate} 
        onLogout={handleLogout} 
        onOpenSettings={() => setShowSettings(true)} 
      />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left Column: Appointments & Patient Lookup */}
        <div className="space-y-6">
          <AppointmentSidebar 
            appointments={appointments} 
            isLoading={loadingAppointments}
            onSelectAppointment={handleAppointmentSelect}
            selectedAppointmentId={selectedAppointmentId}
            onRefresh={() => fetchDailyAppointments(false)}
          />

          <PatientSearch 
            user={user} 
            onSelectRecord={loadRecordIntoForm} 
          />
        </div>

        {/* Center & Right: Template (Spans 2 columns) */}
        <div className="lg:col-span-2 space-y-6">
          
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
          />

        </div>
      </main>
    </div>
  );
};

export default App;
