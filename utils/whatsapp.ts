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
        clinicPhone?: string;
        clinicAddress?: string;
        nextVisit?: string;
    }
): string => {
    let message = template;

    // Helper to safely format dates, preventing "Invalid Date"
    let safeDate = new Date().toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' });
    if (data.date) {
        const parsed = new Date(data.date);
        // Check if the parsed date is valid
        if (!isNaN(parsed.getTime())) {
            safeDate = parsed.toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' });
        } else {
            // It might be just a time string like "10:30 AM" or already formatted
            safeDate = data.date;
        }
    }

    message = message.replace(/{DoctorName}/gi, data.doctorName || 'Doctor');
    message = message.replace(/{Doctor}/gi, data.doctorName || 'Doctor');

    message = message.replace(/{ClinicName}/gi, data.clinicName || 'Clinic');
    message = message.replace(/{Clinic}/gi, data.clinicName || 'Clinic');

    message = message.replace(/{Date}/gi, safeDate);

    message = message.replace(/{PatientName}/gi, data.patientName || 'Patient');
    message = message.replace(/{Patient}/gi, data.patientName || 'Patient');

    message = message.replace(/{ClinicPhone}/gi, data.clinicPhone || '');
    message = message.replace(/{ClinicAddress}/gi, data.clinicAddress || '');
    message = message.replace(/{NextVisit}/gi, data.nextVisit || '');

    // Replace specific variables, ensuring case-insensitivity just in case
    // Also strip out corresponding headers from the default template if the data is empty
    if (!data.medications) {
        message = message.replace(/\*الأدوية الموصوفة:\*[\r\n]*{Medications}/gi, '');
        message = message.replace(/\*Medications:\*[\r\n]*{Medications}/gi, '');
        message = message.replace(/{Medications?}/gi, '');
    } else {
        if (message.includes('الأدوية الموصوفة') || message.includes('*Medications:*')) {
            message = message.replace(/{Medications?}/gi, data.medications);
        } else {
            message = message.replace(/{Medications?}/gi, `*Medications:*\n${data.medications}`);
        }
    }

    if (!data.instructions) {
        message = message.replace(/\*التعليمات الطبية:\*[\r\n]*{Instructions}/gi, '');
        message = message.replace(/\*Instructions:\*[\r\n]*{Instructions}/gi, '');
        message = message.replace(/{Instructions?}/gi, '');
    } else {
        if (message.includes('التعليمات الطبية') || message.includes('*Instructions:*')) {
            message = message.replace(/{Instructions?}/gi, data.instructions);
        } else {
            message = message.replace(/{Instructions?}/gi, `*Instructions:*\n${data.instructions}`);
        }
    }

    if (!data.diagnosis) {
        message = message.replace(/\*التشخيص:\* {Diagnosis}/gi, '');
        message = message.replace(/\*Diagnosis:\* {Diagnosis}/gi, '');
        message = message.replace(/{Diagnosis}/gi, '');
    } else {
        if (message.includes('التشخيص') || message.includes('*Diagnosis:*')) {
            message = message.replace(/{Diagnosis}/gi, data.diagnosis);
        } else {
            message = message.replace(/{Diagnosis}/gi, `*Diagnosis:* ${data.diagnosis}`);
        }
    }

    // Clean up any stray double line breaks caused by removing blocks
    message = message.replace(/\n{3,}/g, '\n\n');

    // Remove ALL remaining unreplaced `{Variable}` blocks so they don't show up as literally "{Something}" in the text
    message = message.replace(/\{[a-zA-Z0-9_]+\}/g, '');

    // Aggressively remove emojis and replacement characters (like the  / %EF%BF%BD corruption)
    // The 'u' flag (unicode) ensures emojis are matched correctly.
    message = message.replace(/[\u{1F300}-\u{1F9FF}\u{1F600}-\u{1F64F}\u{2700}-\u{27BF}\u{1F680}-\u{1F6FF}\u{24C2}\u{1F1E6}-\u{1F1FF}\u{2300}-\u{23FF}\u{2B50}\u{2B06}\u{2934}\u{2935}]/gu, '');

    // Explicitly remove replacement characters via split/join to be absolutely safe
    message = message.split('\uFFFD').join('');
    message = message.replace(/[\u200B\u200C\u200D\uFEFF]/g, '');

    return message.trim();
};

/**
 * The system default template used if a clinic hasn't set their own.
 */
export const DEFAULT_WHATSAPP_TEMPLATE = `*{ClinicName}*
د. {DoctorName}
{Date}

أهلاً بك يا *{PatientName}*، نتمنى لك دوام الصحة والعافية!
نسعد دائماً بخدمتك والاطمئنان على صحتك.

إليك ملخص الوصفة الطبية الخاصة بك:

*الأدوية الموصوفة:*
{Medications}

*التعليمات الطبية:*
{Instructions}

*التشخيص:* {Diagnosis}

نرجو لك الشفاء العاجل! تذكر أن صحتك هي أولوية بالنسبة لنا، ولا تتردد في التواصل معنا لأي استفسار.

*عنوان العيادة:* {ClinicAddress}
*للتواصل:* {ClinicPhone}

مع تحيات فريق العيادة، ونتمنى لك يوماً سعيداً ومليئاً بالصحة.`;
