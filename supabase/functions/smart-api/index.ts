
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

// Declare Deno for TypeScript environments that don't have Deno types configured
declare const Deno: {
  env: {
    get(key: string): string | undefined;
  };
  serve(handler: (req: Request) => Promise<Response> | Response): void;
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-user-role, accept, x-operation',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS, PUT, DELETE',
}

Deno.serve(async (req: Request) => {
  // 1. Handle CORS Preflight (Browser Security)
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders })
  }

  try {
    // 2. Validate Environment
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseKey = Deno.env.get('SUPABASE_ANON_KEY')

    if (!supabaseUrl || !supabaseKey) {
       console.error("Missing SUPABASE_URL or SUPABASE_ANON_KEY")
       return new Response(JSON.stringify({ error: 'Server Configuration Error: Missing Environment Variables' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // 3. Get Auth Header securely
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
        return new Response(JSON.stringify({ error: 'Missing Authorization Header' }), {
            status: 401,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
    }

    // 4. Authenticate User
    const supabaseClient = createClient(
      supabaseUrl,
      supabaseKey,
      { global: { headers: { Authorization: authHeader } } }
    )

    const { data: { user }, error: authError } = await supabaseClient.auth.getUser()
    
    if (authError || !user) {
      console.error("Auth Error:", authError)
      return new Response(JSON.stringify({ error: 'Unauthorized: Invalid Token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // 5. Determine Target Webhook
    const url = new URL(req.url)
    const target = url.searchParams.get('target')
    let n8nUrl = ''

    switch (target) {
      case 'transcription': n8nUrl = Deno.env.get('N8N_URL_TRANSCRIPTION')!; break;
      case 'save':          n8nUrl = Deno.env.get('N8N_URL_SAVE')!; break;
      case 'history':       n8nUrl = Deno.env.get('N8N_URL_HISTORY')!; break;
      case 'appointments':  n8nUrl = Deno.env.get('N8N_URL_APPOINTMENTS')!; break;
      case 'reception':     n8nUrl = Deno.env.get('N8N_URL_RECEPTION')!; break;
      case 'photos':        n8nUrl = Deno.env.get('N8N_URL_PHOTOS')!; break;
      default: 
        return new Response(JSON.stringify({ error: 'Invalid or missing target parameter' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
    }

    if (!n8nUrl) {
      console.error(`Missing Secret for target: ${target}`)
      return new Response(JSON.stringify({ error: `Server configuration error: URL for ${target} not set in Secrets.` }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // 6. Forward Request to N8N (Pass-through)
    const forwardHeaders = new Headers(req.headers)
    forwardHeaders.delete('host')
    forwardHeaders.delete('content-length')
    
    // Inject trusted user headers
    forwardHeaders.set('X-Authenticated-User-Id', user.id)
    forwardHeaders.set('X-Authenticated-User-Email', user.email || '')

    const n8nResponse = await fetch(n8nUrl, {
      method: req.method,
      headers: forwardHeaders,
      body: req.body // Stream request body
    })

    // 7. Forward Response (Streaming + Headers)
    const responseHeaders = new Headers(corsHeaders);
    const upstreamContentType = n8nResponse.headers.get('Content-Type');
    
    // Only set Content-Type if upstream provided it. 
    // Do NOT default to application/json as it breaks binary image streams.
    if (upstreamContentType) {
      responseHeaders.set('Content-Type', upstreamContentType);
    }

    return new Response(n8nResponse.body, {
      status: n8nResponse.status,
      headers: responseHeaders,
    })

  } catch (error: any) {
    console.error("Proxy Error:", error)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
