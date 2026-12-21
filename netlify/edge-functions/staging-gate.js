import {readSession} from '../_session.mjs';
// Public URL; protected application assets, sources and functions.
// Guests can access only the stand-alone login page and login endpoint.
export default async function hubSessionGate(request,context){
 const url=new URL(request.url);
 if(url.pathname==='/access.html')return context.next();
 if(url.pathname==='/.netlify/functions/users' && url.searchParams.get('route')==='login' && request.method==='POST')return context.next();
 const session=await readSession(request);
 if(session)return context.next();
 if(url.pathname==='/'||url.pathname==='/index.html'||request.headers.get('accept')?.includes('text/html')){
   return Response.redirect(new URL('/access.html',url),302);
 }
 return new Response('Inicia sesion en el IAFAS Intelligence Hub.',{status:401,headers:{'Cache-Control':'no-store'}});
}
export const config={path:'/*'};
