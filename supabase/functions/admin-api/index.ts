import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        const adminSecret = Deno.env.get('ADMIN_SECRET')
        const supabaseUrl = Deno.env.get('SUPABASE_URL')
        const serviceRoleKey = Deno.env.get('SERVICE_ROLE_KEY')

        if (!adminSecret || !supabaseUrl || !serviceRoleKey) {
            throw new Error('Server configuration error: Missing environment variables')
        }

        const authHeader = req.headers.get('Authorization')
        if (authHeader !== `Bearer ${adminSecret}`) {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), {
                status: 401,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        const { action, ...params } = await req.json()
        const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey)

        let result
        let error

        switch (action) {
            // --- Subscription & Stats ---
            case 'list_tiers':
                ({ data: result, error } = await supabaseAdmin.from('subscription_tiers').select('*'))
                break
            case 'list_subscriptions':
                ({ data: result, error } = await supabaseAdmin.rpc('list_subscriptions'))
                break
            case 'update_subscription':
                ({ data: result, error } = await supabaseAdmin.rpc('update_subscription', { p_doctor_id: params.doctorId, p_tier_id: params.tierId }))
                break
            case 'start_trial':
                ({ data: result, error } = await supabaseAdmin.rpc('start_trial', { p_doctor_id: params.doctorId, p_days: params.days }))
                break
            case 'toggle_feature':
                ({ data: result, error } = await supabaseAdmin.rpc('toggle_feature', { p_doctor_id: params.doctorId, p_feature_key: params.featureKey, p_enabled: params.enabled }))
                break
            case 'update_tier_features':
                ({ data: result, error } = await supabaseAdmin.from('subscription_tiers')
                    .update({ features: params.features })
                    .eq('id', params.tierId)
                    .select().single())
                break
            case 'set_user_limit_override':
                const { data: existingFlag } = await supabaseAdmin.from('feature_flags')
                    .select('id')
                    .eq('doctor_id', params.doctorId)
                    .eq('feature_key', params.featureKey)
                    .maybeSingle()

                if (existingFlag) {
                    ({ error } = await supabaseAdmin.from('feature_flags')
                        .update({ override_value: params.overrideValue })
                        .eq('id', existingFlag.id))
                } else {
                    ({ error } = await supabaseAdmin.from('feature_flags').insert({
                        doctor_id: params.doctorId,
                        feature_key: params.featureKey,
                        override_value: params.overrideValue,
                        is_enabled: true
                    }))
                }
                if (!error) result = { success: true }
                break
            case 'get_user_overrides':
                ({ data: result, error } = await supabaseAdmin.from('feature_flags')
                    .select('feature_key, is_enabled, override_value')
                    .eq('doctor_id', params.doctorId))
                break
            case 'list_audit_logs':
                ({ data: result, error } = await supabaseAdmin.rpc('list_audit_logs'))
                break
            case 'extend_trial':
                {
                    const { data: sub } = await supabaseAdmin.from('doctor_subscriptions').select('trial_ends_at').eq('doctor_id', params.doctorId).single()
                    if (sub) {
                        const currentDate = sub.trial_ends_at ? new Date(sub.trial_ends_at) : new Date();
                        const newDate = new Date(currentDate.getTime() + 7 * 24 * 60 * 60 * 1000);
                        ({ data: result, error } = await supabaseAdmin.from('doctor_subscriptions')
                            .update({ trial_ends_at: newDate.toISOString() })
                            .eq('doctor_id', params.doctorId).select());
                    } else {
                        throw new Error("Subscription not found for doctor");
                    }
                }
                break
            case 'generate_magic_link':
                {
                    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
                        type: 'magiclink',
                        email: params.email
                    })
                    if (linkError) throw linkError
                    result = { success: true, url: linkData.properties?.action_link }
                }
                break
            case 'send_mass_email':
                {
                    // To support mass emails from support@5xbox.com, we require standard SMTP details in Edge Function Env Variables.
                    // This is a placeholder logic. For real usage, users can employ a Deno SMTP library or Resend API here.
                    const SMTP_API_KEY = Deno.env.get('RESEND_API_KEY'); // Or custom mail API
                    // Simulating success but logging to the database:
                    const { error: logError } = await supabaseAdmin.from('email_logs').insert({
                        subject: params.subject,
                        body: params.body,
                        sender: 'support@5xbox.com',
                        recipient_count: params.emails?.length || 0
                    });
                    if (logError) throw logError;

                    if (SMTP_API_KEY) {
                        // Example Send using Resend API (standard in Supabase setups)
                        const res = await fetch('https://api.resend.com/emails', {
                            method: 'POST',
                            headers: {
                                'Authorization': `Bearer ${SMTP_API_KEY}`,
                                'Content-Type': 'application/json'
                            },
                            body: JSON.stringify({
                                from: 'MediScribe Support <support@5xbox.com>',
                                to: params.emails,
                                subject: params.subject,
                                html: params.body
                            })
                        });
                        if (!res.ok) throw new Error(await res.text());
                    } else {
                        console.log(`Log: No Email API Key. Emails dry-run logged to support ${params.emails?.length} users.`);
                    }
                    result = { success: true, count: params.emails?.length || 0 };
                }
                break
            case 'get_dashboard_stats':
            case 'dashboard_stats':
                ({ data: result, error } = await supabaseAdmin.rpc('get_dashboard_stats'))
                break

            // --- Announcements ---
            case 'list_announcements':
                ({ data: result, error } = await supabaseAdmin.from('system_announcements').select('*').order('created_at', { ascending: false }))
                break
            case 'create_announcement':
                ({ data: result, error } = await supabaseAdmin.from('system_announcements').insert({
                    message: params.message,
                    type: params.type || 'info',
                    is_active: params.is_active || false,
                    target_audience: params.target_audience || null
                }).select())
                break
            case 'update_announcement':
                ({ data: result, error } = await supabaseAdmin.from('system_announcements').update({
                    message: params.message,
                    type: params.type,
                    is_active: params.is_active,
                    target_audience: params.target_audience !== undefined ? params.target_audience : undefined,
                    updated_at: new Date().toISOString()
                }).eq('id', params.id).select().single())
                break
            case 'delete_announcement':
                ({ data: result, error } = await supabaseAdmin.from('system_announcements').delete().eq('id', params.id))
                break

            // --- User Management ---
            case 'list_users':
                // FIXED: Use RPC to get users + correct roles from user_roles table
                ({ data: result, error } = await supabaseAdmin.rpc('admin_list_users'))
                break
            case 'delete_user':
                const userReason = params.reason || 'Deactivated via Admin Panel'
                // Soft delete by deactivating in user_roles
                const { error: roleDelErr } = await supabaseAdmin.from('user_roles')
                    .update({ is_active: false, deleted_at: new Date().toISOString() })
                    .eq('user_id', params.userId)
                if (roleDelErr) throw roleDelErr

                // Also ban the user so they can no longer generate auth tokens
                await supabaseAdmin.auth.admin.updateUserById(params.userId, { ban_duration: '876000h' })

                // Attempt to log if actorId is provided
                if (params.actorId) {
                    await supabaseAdmin.from('audit_log').insert({
                        actor_id: params.actorId,
                        action: 'deactivate_user',
                        entity_type: 'user',
                        entity_id: params.userId,
                        details: { reason: userReason }
                    })
                }
                result = { success: true }
                break
            case 'assign_role':
                // 1. Update DB Role via RPC
                const { error: rpcError } = await supabaseAdmin.rpc('admin_assign_role', { p_user_id: params.userId, p_role: params.role })
                if (rpcError) throw rpcError

                // 2. Update Auth Metadata (to keep in sync for frontend)
                const { error: metaError } = await supabaseAdmin.auth.admin.updateUserById(params.userId, { user_metadata: { role: params.role } })
                if (metaError) throw metaError

                result = { success: true }
                break
            case 'ban_user':
                const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(params.userId, { ban_duration: '876000h' })
                if (banError) throw banError
                result = { success: true }
                break
            case 'unban_user':
                const { error: unbanError } = await supabaseAdmin.auth.admin.updateUserById(params.userId, { ban_duration: '0s' })
                if (unbanError) throw unbanError
                result = { success: true }
                break
            case 'reset_password':
                const { error: pwdError } = await supabaseAdmin.auth.admin.updateUserById(params.userId, { password: params.password })
                if (pwdError) throw pwdError
                result = { success: true }
                break
            case 'update_user_name':
                const { data: userData, error: userError } = await supabaseAdmin.auth.admin.getUserById(params.userId)
                if (userError) throw userError

                const currentMeta = userData.user.user_metadata || {}
                const { error: nameError } = await supabaseAdmin.auth.admin.updateUserById(params.userId, {
                    user_metadata: { ...currentMeta, name: params.name }
                })
                if (nameError) throw nameError
                result = { success: true }
                break
            case 'confirm_user':
                const { error: confirmError } = await supabaseAdmin.auth.admin.updateUserById(params.userId, { email_confirm: true })
                if (confirmError) throw confirmError
                result = { success: true }
                break

            // --- Clinics ---
            case 'list_clinics':
                ({ data: result, error } = await supabaseAdmin.rpc('admin_list_clinics'))
                break
            case 'update_clinic_name':
                ({ data: result, error } = await supabaseAdmin.from('clinics').update({ name: params.name }).eq('id', params.id).select())
                break
            case 'delete_clinic':
                const clinicReason = params.reason || 'Deactivated via Admin Panel'
                const { data: clinicData, error: cDelErr } = await supabaseAdmin.from('clinics')
                    .update({ is_active: false, deleted_at: new Date().toISOString() })
                    .eq('id', params.id)
                    .select()
                if (cDelErr) throw cDelErr

                if (params.actorId) {
                    await supabaseAdmin.from('audit_log').insert({
                        actor_id: params.actorId,
                        action: 'deactivate_clinic',
                        entity_type: 'clinic',
                        entity_id: params.id,
                        details: { reason: clinicReason }
                    })
                }

                result = clinicData
                break
            case 'deactivate_all_doctor_clinics':
                const deactivateReason = params.reason || 'Deactivated all clinics via Admin Panel'
                const { error: deactivateErr } = await supabaseAdmin.from('clinics')
                    .update({ is_active: false, deleted_at: new Date().toISOString() })
                    .eq('doctor_email', params.doctorEmail)

                if (deactivateErr) throw deactivateErr

                if (params.actorId) {
                    await supabaseAdmin.from('audit_log').insert({
                        actor_id: params.actorId,
                        action: 'deactivate_all_clinics',
                        entity_type: 'doctor_clinics',
                        entity_id: params.doctorEmail,
                        details: { reason: deactivateReason }
                    })
                }

                result = { success: true }
                break

            // --- Appointments ---
            case 'list_appointments':
                ({ data: result, error } = await supabaseAdmin.rpc('admin_list_appointments', { p_date: params.date || null }))
                break
            case 'delete_appointment':
                ({ data: result, error } = await supabaseAdmin.from('appointments').delete().eq('id', params.id))
                break

            // --- Encounters ---
            case 'list_encounters':
                ({ data: result, error } = await supabaseAdmin.rpc('admin_list_encounters'))
                break

            // --- Trial Management ---
            case 'list_trial_users':
                {
                    const { data: trialData, error: trialErr } = await supabaseAdmin
                        .from('doctor_subscriptions')
                        .select('doctor_id, tier_id, is_trial_user, trial_created_at, is_active, started_at')
                        .eq('is_trial_user', true)
                        .order('trial_created_at', { ascending: false })

                    if (trialErr) throw trialErr

                    // Enrich with user info
                    const enriched = []
                    for (const sub of (trialData || [])) {
                        const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(sub.doctor_id)
                        const trialCreated = new Date(sub.trial_created_at)
                        const expiryDate = new Date(trialCreated.getTime() + 30 * 24 * 60 * 60 * 1000)
                        const daysLeft = Math.max(0, Math.ceil((expiryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
                        enriched.push({
                            doctor_id: sub.doctor_id,
                            email: authUser?.user?.email || 'unknown',
                            name: authUser?.user?.user_metadata?.name || authUser?.user?.email?.split('@')[0] || 'Unknown',
                            tier_id: sub.tier_id,
                            trial_created_at: sub.trial_created_at,
                            expiry_date: expiryDate.toISOString(),
                            days_left: daysLeft,
                            is_active: sub.is_active,
                            is_expired: daysLeft === 0
                        })
                    }
                    result = enriched
                }
                break
            case 'toggle_trial_status':
                {
                    const isPermanent = params.isPermanent === true
                    const { error: toggleErr } = await supabaseAdmin.from('doctor_subscriptions')
                        .update({
                            is_trial_user: !isPermanent,
                            updated_at: new Date().toISOString()
                        })
                        .eq('doctor_id', params.doctorId)
                    if (toggleErr) throw toggleErr

                    // Audit log
                    await supabaseAdmin.from('audit_log').insert({
                        actor_id: params.doctorId,
                        action: isPermanent ? 'trial_to_permanent' : 'permanent_to_trial',
                        entity_type: 'subscription',
                        entity_id: params.doctorId,
                        details: { changed_by: 'admin_panel' }
                    })

                    result = { success: true }
                }
                break
            case 'bulk_toggle_trial_status':
                {
                    const bulkPermanent = params.isPermanent === true
                    for (const dId of (params.doctorIds || [])) {
                        await supabaseAdmin.from('doctor_subscriptions')
                            .update({
                                is_trial_user: !bulkPermanent,
                                updated_at: new Date().toISOString()
                            })
                            .eq('doctor_id', dId)
                    }
                    result = { success: true, count: params.doctorIds?.length || 0 }
                }
                break

            // --- Permanent Data Deletion ---
            case 'preview_user_data':
                {
                    const uid = params.userId
                    const counts: Record<string, number> = {}

                    // Get user's clinic IDs first
                    const { data: userClinics } = await supabaseAdmin.from('clinics').select('id').eq('doctor_id', uid)
                    const clinicIds = (userClinics || []).map((c: any) => c.id)

                    const tables = [
                        { name: 'clinics', col: 'doctor_id' },
                        { name: 'appointments', col: 'doctor_id' },
                        { name: 'patient_encounters', col: 'doctor_id' },
                        { name: 'patient_profiles', col: 'doctor_id' },
                        { name: 'prescription_invoices', col: 'doctor_id' },
                        { name: 'doctor_custom_items', col: 'doctor_id' },
                        { name: 'doctor_display_names', col: 'doctor_id' },
                        { name: 'doctor_subscriptions', col: 'doctor_id' },
                        { name: 'feature_flags', col: 'doctor_id' },
                        { name: 'user_roles', col: 'user_id' },
                    ]
                    for (const t of tables) {
                        const { count } = await supabaseAdmin.from(t.name).select('*', { count: 'exact', head: true }).eq(t.col, uid)
                        counts[t.name] = count || 0
                    }
                    // clinic_members and clinic_expenses via clinic IDs
                    if (clinicIds.length > 0) {
                        const { count: memCount } = await supabaseAdmin.from('clinic_members').select('*', { count: 'exact', head: true }).in('clinic_id', clinicIds)
                        counts['clinic_members'] = memCount || 0
                        const { count: expCount } = await supabaseAdmin.from('clinic_expenses').select('*', { count: 'exact', head: true }).in('clinic_id', clinicIds)
                        counts['clinic_expenses'] = expCount || 0
                    } else {
                        counts['clinic_members'] = 0
                        counts['clinic_expenses'] = 0
                    }
                    result = counts
                }
                break

            case 'hard_delete_user_data':
                {
                    const uid = params.userId
                    const reason = params.reason || 'Permanent deletion via Admin Panel'

                    // Get user's clinic IDs
                    const { data: dClinics } = await supabaseAdmin.from('clinics').select('id').eq('doctor_id', uid)
                    const dClinicIds = (dClinics || []).map((c: any) => c.id)

                    // Delete in FK-safe order
                    if (dClinicIds.length > 0) {
                        await supabaseAdmin.from('clinic_expenses').delete().in('clinic_id', dClinicIds)
                        await supabaseAdmin.from('clinic_members').delete().in('clinic_id', dClinicIds)
                    }
                    // prescription_invoices references encounters, so delete first
                    await supabaseAdmin.from('prescription_invoices').delete().eq('doctor_id', uid)
                    await supabaseAdmin.from('patient_encounters').delete().eq('doctor_id', uid)
                    await supabaseAdmin.from('appointments').delete().eq('doctor_id', uid)
                    await supabaseAdmin.from('patient_profiles').delete().eq('doctor_id', uid)
                    await supabaseAdmin.from('doctor_custom_items').delete().eq('doctor_id', uid)
                    await supabaseAdmin.from('feature_flags').delete().eq('doctor_id', uid)
                    await supabaseAdmin.from('doctor_display_names').delete().eq('doctor_id', uid)
                    await supabaseAdmin.from('doctor_subscriptions').delete().eq('doctor_id', uid)
                    if (dClinicIds.length > 0) {
                        await supabaseAdmin.from('clinics').delete().eq('doctor_id', uid)
                    }
                    await supabaseAdmin.from('user_roles').delete().eq('user_id', uid)

                    // Delete auth user
                    const { error: authDelErr } = await supabaseAdmin.auth.admin.deleteUser(uid)
                    if (authDelErr) throw authDelErr

                    // Audit log
                    await supabaseAdmin.from('audit_log').insert({
                        actor_id: uid,
                        action: 'hard_delete_user',
                        entity_type: 'user',
                        entity_id: uid,
                        details: { reason }
                    })

                    result = { success: true }
                }
                break

            // --- Patient Record Transfer ---
            case 'list_patient_records_for_transfer':
                {
                    const doctorId = params.doctorId
                    // Get all unique patients for this doctor from patient_encounters
                    const { data: encounters } = await supabaseAdmin
                        .from('patient_encounters')
                        .select('patient_id, patient_name, phone_number')
                        .eq('doctor_id', doctorId)

                    // Deduplicate by patient_id
                    const patientMap = new Map()
                    for (const enc of (encounters || [])) {
                        if (!patientMap.has(enc.patient_id)) {
                            patientMap.set(enc.patient_id, {
                                patient_id: enc.patient_id,
                                patient_name: enc.patient_name || `Patient #${enc.patient_id}`,
                                phone_number: enc.phone_number || ''
                            })
                        }
                    }
                    result = Array.from(patientMap.values())
                }
                break

            case 'transfer_patient_records':
                {
                    const sourceDoctorId = params.sourceDoctorId
                    const targetDoctorId = params.targetDoctorId
                    const patientIds: number[] = params.patientIds || []

                    // Get target doctor's first active clinic
                    const { data: targetClinics } = await supabaseAdmin
                        .from('clinics')
                        .select('id')
                        .eq('doctor_id', targetDoctorId)
                        .eq('is_active', true)
                        .limit(1)
                    const targetClinicId = targetClinics?.[0]?.id || null

                    let copiedCount = 0

                    for (const pid of patientIds) {
                        // Copy patient_encounters
                        const { data: srcEncounters } = await supabaseAdmin
                            .from('patient_encounters')
                            .select('*')
                            .eq('doctor_id', sourceDoctorId)
                            .eq('patient_id', pid)

                        for (const enc of (srcEncounters || [])) {
                            const { id, created_at, updated_at, ...rest } = enc
                            await supabaseAdmin.from('patient_encounters').insert({
                                ...rest,
                                doctor_id: targetDoctorId,
                                clinic_id: targetClinicId || rest.clinic_id
                            })
                        }

                        // Copy patient_profiles
                        const { data: srcProfiles } = await supabaseAdmin
                            .from('patient_profiles')
                            .select('*')
                            .eq('doctor_id', sourceDoctorId)
                            .eq('patient_id', pid)

                        for (const prof of (srcProfiles || [])) {
                            const { created_at, updated_at, ...rest } = prof
                            // Use upsert to avoid conflict on patient_id PK
                            // Actually patient_id is the PK, so we need a new patient_id for the copy
                            // Get max patient_id and increment
                            const { data: maxIdData } = await supabaseAdmin
                                .from('patient_profiles')
                                .select('patient_id')
                                .order('patient_id', { ascending: false })
                                .limit(1)
                            const newPatientId = (maxIdData?.[0]?.patient_id || 0) + 1
                            await supabaseAdmin.from('patient_profiles').insert({
                                ...rest,
                                patient_id: newPatientId,
                                doctor_id: targetDoctorId,
                                clinic_id: targetClinicId || rest.clinic_id
                            })
                        }

                        // Copy appointments
                        const { data: srcAppts } = await supabaseAdmin
                            .from('appointments')
                            .select('*')
                            .eq('doctor_id', sourceDoctorId)
                            .eq('patient_id', pid)

                        for (const appt of (srcAppts || [])) {
                            const { id, created_at, ...rest } = appt
                            await supabaseAdmin.from('appointments').insert({
                                ...rest,
                                doctor_id: targetDoctorId,
                                clinic_id: targetClinicId || rest.clinic_id
                            })
                        }

                        // Copy prescription_invoices
                        const { data: srcInvoices } = await supabaseAdmin
                            .from('prescription_invoices')
                            .select('*')
                            .eq('doctor_id', sourceDoctorId)
                            .eq('patient_id', pid)

                        for (const inv of (srcInvoices || [])) {
                            const { id, created_at, encounter_id, ...rest } = inv
                            await supabaseAdmin.from('prescription_invoices').insert({
                                ...rest,
                                doctor_id: targetDoctorId,
                                clinic_id: targetClinicId || rest.clinic_id,
                                encounter_id: null // can't map old encounter to new
                            })
                        }

                        copiedCount++
                    }

                    // Audit log
                    await supabaseAdmin.from('audit_log').insert({
                        actor_id: sourceDoctorId,
                        action: 'transfer_patient_records',
                        entity_type: 'patient_records',
                        entity_id: targetDoctorId,
                        details: {
                            source_doctor: sourceDoctorId,
                            target_doctor: targetDoctorId,
                            patient_ids: patientIds,
                            patients_transferred: copiedCount
                        }
                    })

                    result = { success: true, count: copiedCount }
                }
                break

            default:
                throw new Error(`Unknown action: ${action}`)
        }

        if (error) {
            throw error
        }

        return new Response(JSON.stringify(result), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })

    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
    }
})
