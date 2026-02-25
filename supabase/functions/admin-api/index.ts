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
                    is_active: params.is_active || false
                }).select())
                break
            case 'update_announcement':
                ({ data: result, error } = await supabaseAdmin.from('system_announcements').update({
                    message: params.message,
                    type: params.type,
                    is_active: params.is_active,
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
