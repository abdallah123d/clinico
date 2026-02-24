// load-test-rpc.js
import http from 'k6/http';
import { check, sleep } from 'k6';

// Test Configuration: 50 concurrent virtual users for 30 seconds
export const options = {
    stages: [
        { duration: '5s', target: 50 },  // Ramp up
        { duration: '20s', target: 50 }, // Sustained load
        { duration: '5s', target: 0 },   // Ramp down
    ],
};

const SUPABASE_URL = 'https://pjniksxdemjbvqhjqvrr.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBqbmlrc3hkZW1qYnZxaGpxdnJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjgzMTQ2MjksImV4cCI6MjA4Mzg5MDYyOX0.RVrdVCanabkFvPiD5AapPvDtg-U_VJOWDo2fmjdYgvA';

export default function () {
    // We chose get_clinic_analytics because it performs heavy aggregations (SUM, COUNT, GROUP BY).
    // Simple SELECT queries are too easy for Postgres; we want to test its analytical computation capability.
    const url = `${SUPABASE_URL}/rest/v1/rpc/get_clinic_analytics`;

    const payload = JSON.stringify({
        p_clinic_id: '118f4600-4353-4d97-9935-b3d4deaf35b8',
        p_start_date: '2026-01-01',
        p_end_date: '2026-12-31'
    });

    const params = {
        headers: {
            'Content-Type': 'application/json',
            'apikey': SUPABASE_KEY,
            'Authorization': `Bearer ${SUPABASE_KEY}`
        },
    };

    const res = http.post(url, payload, params);

    // Verify the RPC succeeded without crashing
    check(res, {
        'is status 200': (r) => r.status === 200,
        'transaction time OK': (r) => r.timings.duration < 1000, // Should be faster than 1 second even under load
    });

    // Brief pause between requests to simulate human pacing, 
    // though 50 users doing this 10 times a second is still massive load.
    sleep(0.1);
}
