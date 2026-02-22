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
                ({ data: result, error } = await supabaseAdmin.from('subscription_tiers').select('*').order('max_clinics', { ascending: true }))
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
            case 'list_audit_logs':
                ({ data: result, error } = await supabaseAdmin.rpc('list_audit_logs'))
                break
            case 'get_dashboard_stats':
            case 'dashboard_stats':
                ({ data: result, error } = await supabaseAdmin.rpc('get_dashboard_stats'))
                break

            // --- User Management ---
            case 'list_users':
                // FIXED: Use RPC to get users + correct roles from user_roles table
                ({ data: result, error } = await supabaseAdmin.rpc('admin_list_users'))
                break
            case 'delete_user':
                const { error: delError } = await supabaseAdmin.auth.admin.deleteUser(params.userId)
                if (delError) throw delError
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
                ({ data: result, error } = await supabaseAdmin.from('clinics').delete().eq('id', params.id))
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
