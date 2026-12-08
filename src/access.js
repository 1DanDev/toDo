import {createRemoteJWKSet,jwtVerify} from 'jose';
const keysets=new Map();
export async function verifyAccessToken(token,issuer,audience,keys){
 if(!token||!issuer||!audience)return false;
 try{
  const {payload}=await jwtVerify(token,keys,{issuer,audience,algorithms:['RS256'],requiredClaims:['iss','aud','exp','sub','iat'],clockTolerance:5});
  return payload.type==='app'&&typeof payload.email==='string'&&payload.email.length>0;
 }catch{return false;}
}
export async function authorized(req,env){
 const issuer=env.ACCESS_ISSUER,audience=env.ACCESS_AUD,token=req.headers.get('Cf-Access-Jwt-Assertion');
 if(!token||!issuer||!audience)return false;
 try{
  if(!keysets.has(issuer))keysets.set(issuer,createRemoteJWKSet(new URL('/cdn-cgi/access/certs',issuer)));
  return await verifyAccessToken(token,issuer,audience,keysets.get(issuer));
 }catch{return false;}
}
