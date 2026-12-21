const mandatory=['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY'];
const missing=mandatory.filter(x=>!process.env[x]);
if(missing.length){console.error(`DEPLOY BLOCKED: missing Netlify settings: ${missing.join(', ')}`);process.exit(1);}
if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(process.env.SUPABASE_URL)){console.error('DEPLOY BLOCKED: Supabase URL should use https://PROJECT.supabase.co');process.exit(1);}
console.log('Preflight: Supabase configuration present. Session-protected Edge access.');
