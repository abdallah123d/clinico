
# MediScribe AI - Configuration Instructions

## 🛑 TROUBLESHOOTING "Failed to fetch" or CORS Errors

If you see errors like `Access to fetch has been blocked by CORS policy`, you **MUST** change a setting in your Supabase Dashboard.

### 1. Disable JWT Enforcement (REQUIRED)
The browser's Preflight check (OPTIONS request) will fail if this is enabled, because it doesn't send credentials.

1.  Go to **Supabase Dashboard** > **Edge Functions**.
2.  Click on `smart-api`.
3.  Click the **"Enforce JWT Verification"** toggle to turn it **OFF**.
4.  Wait 10 seconds and try your app again.

---

## 2. System Architecture: Secure Proxy
This application uses a **Supabase Edge Function** (`smart-api`) as a secure gateway.
*   **Frontend:** React App sends requests to Supabase Edge Function.
*   **Middleman:** Edge Function validates Auth Token, finds the hidden N8N URL, and forwards the data.
*   **Backend:** N8N processes the logic and returns the result.

---

## 3. Configuring the Edge Function
The code for the proxy is located in `supabase/functions/smart-api/index.ts`.

### A. Deploying
```bash
supabase functions deploy smart-api
```

### B. Setting Secrets
You must set the following **Secrets** in your Supabase Dashboard (Edge Functions -> Secrets):

| Secret Name | Value (Your N8N Webhook URL) |
| :--- | :--- |
| `N8N_URL_APPOINTMENTS` | URL for fetching daily appointments |
| `N8N_URL_TRANSCRIPTION` | URL for processing audio files |
| `N8N_URL_HISTORY` | URL for retrieving patient history |
| `N8N_URL_SAVE` | URL for saving confirmed records |
| `N8N_URL_RECEPTION` | URL for Receptionist actions (Edit/Delete) |
| `N8N_URL_PHOTOS` | URL for Uploading and Retrieving photos |

---

## 4. Frontend Configuration
1.  Go to **Settings** in the Web App.
2.  Enter your **Supabase Project URL** and **Anon Key**.
3.  Click "Test Connection" to ensure the app can reach your Edge Function.
