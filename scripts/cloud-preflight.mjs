const mandatory=['HUB_GATE_USERNAME','HUB_GATE_PASSWORD','SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY'];
const missing=mandatory.filter(x=>!process.env[x]);
if(missing.length){console.error(`DEPLOY BLOCKED: missing Netlify settings: ${missing.join(', ')}`);process.exit(1);}
if(process.env.HUB_GATE_PASSWORD.length<16){console.error('DEPLOY BLOCKED: staging access password must be at least 16 characters.');process.exit(1);}
if(process.env.HUB_STAGING_CONTENT_APPROVED!=='confirmed'){console.error('DEPLOY BLOCKED: owner must approve the restricted staging content.');process.exit(1);}
if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(process.env.SUPABASE_URL)){console.error('DEPLOY BLOCKED: Supabase URL should use https://PROJECT.supabase.co');process.exit(1);}
console.log('Preflight passed for access-restricted staging. Repository may be public; do not include confidential files.');
