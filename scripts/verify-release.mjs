import fs from 'node:fs';import path from 'node:path';
const root=process.cwd(),staticRoot=path.join(root,'static');
const checks=[['index',fs.existsSync('index.html')],['functions',fs.existsSync('netlify/functions/users.mjs')],['source-center',fs.existsSync('netlify/functions/source-center.mjs')],['process-docs',fs.existsSync('netlify/functions/process-docs.mjs')],['staging gate',fs.existsSync('netlify/edge-functions/staging-gate.js')],['PROFAT data',fs.existsSync('static/honorarios-data.js')],['Nomenclador SEGUS data',fs.existsSync('static/honorarios-comparador-data.js')],['Capacitaciones',fs.existsSync('static/capacitaciones-maestro.js')]];
for(const [name,ok] of checks)console.log(`${ok?'OK':'FAIL'} ${name}`);
if(checks.some(x=>!x[1]))process.exit(1);
const ban=['local-only-users.js','.hub_alertas.sqlite3','hub_local_server.py'];
for(const b of ban)if(fs.existsSync(path.join(root,b))||fs.existsSync(path.join(staticRoot,b)))throw Error('Local-only file in GitHub package: '+b);
console.log('Repository preparation checks passed. Remote Netlify and Supabase testing still required.');
