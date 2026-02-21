/**
 * Replaces placeholders in a WhatsApp template string with actual data.
 */
export const generateWhatsAppMessage = (
    template: string,
    data: {
        doctorName?: string;
        clinicName?: string;
        date?: string;
        patientName?: string;
        medications?: string;
        instructions?: string;
        diagnosis?: string;
    }
): string => {
    let message = template;

    message = message.replace(/{DoctorName}/g, data.doctorName || 'Doctor');
    message = message.replace(/{ClinicName}/g, data.clinicName || 'Clinic');
    message = message.replace(/{Date}/g, data.date || new Date().toLocaleDateString());
    message = message.replace(/{PatientName}/g, data.patientName || 'Patient');
    message = message.replace(/{Medications}/g, data.medications || '');
    message = message.replace(/{Instructions}/g, data.instructions || '');
    message = message.replace(/{Diagnosis}/g, data.diagnosis || '');

    return message;
};

/**
 * The system default template used if a clinic hasn't set their own.
 */
export const DEFAULT_WHATSAPP_TEMPLATE = `🏥 *Prescription from {DoctorName}*
📍 {ClinicName}
📅 {Date}

👤 Patient: *{PatientName}*

💊 *Medications:*
{Medications}

📋 *Instructions:*
{Instructions}

🔍 *Diagnosis:* {Diagnosis}`;
