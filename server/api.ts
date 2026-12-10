import {z} from 'zod';
import {demoSchools,staffLogin,type StaffSettings} from './auth/staff.ts';
import {provider,envelopes,intents,stripeInput,envelopeInput} from './providers/mock-providers.ts';
import {completionJobs,dispatch} from './services/outbox.ts';
import {requireMock,type MockEnvironment} from './config/mock-config.ts';
import {withMongo} from './db/store.ts';
import {advance,registered} from './domain/finance.ts';
const teams=['Track & field','Basketball','Soccer','Volleyball'] as const;
const athlete=z.object({athlete:z.string().trim().min(1).max(60),parentName:z.string().trim().min(1).max(80),team:z.enum(teams)}).strict();
const draft=z.object({grade:z.enum(['9','10','11','12'])}).strict();
const key=()=>crypto.randomUUID()+crypto.randomUUID();
const digest=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),byte=>byte.toString(16).padStart(2,'0')).join('');
function fail(status:number,message:string):never{throw Object.assign(new Error(message),{status})}
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});
const fields={school:0,parentHash:0,inviteHash:0,providerReceipts:0};
export async function api(req:Request,uri?:string,env:MockEnvironment & StaffSettings={}):Promise<Response>{
 const url=new URL(req.url);const path=url.pathname.replace(/^\/api\//,'');const method=req.method;
 const origin=req.headers.get('origin');
 if(!['GET','HEAD','OPTIONS'].includes(method)&&(req.headers.get('sec-fetch-site')==='cross-site'||(origin!==null&&origin!==url.origin)))return json({error:'Cross-origin mutation not permitted'},403);
 if(path==='auth/config' && method==='GET')return json({demo:env.MOCK_LOGIN_BYPASS==='true',mockMode:[env.MOCK_STRIPE,env.MOCK_DOCUSIGN,env.MOCK_NOTIFICATIONS].every(value=>value==='true')});
 try{return await withMongo(uri,async db=>{
 const schools=db.collection('schools'), students=db.collection('registrations');
 if(path==='health' && method==='GET'){await db.command({ping:1});return json({status:'ready',database:'MongoDB',providers:'simulated'})}
 if(path==='auth/login' && method==='POST')return json(await staffLogin(db,req,env));
 if(path==='workspace' && method==='POST'){if(env.MOCK_LOGIN_BYPASS!=='true')fail(403,'Demo access disabled');return json(await demoSchools(db),201)}
 const token=req.headers.get('authorization')?.match(/^Bearer ([\w-]{72})$/)?.[1];
 if(path==='accept' && method==='POST') {const body=z.object({invite:z.string().length(72)}).strict().parse(await req.json());const parent=key(); const row=await students.findOneAndUpdate({inviteHash:await digest(body.invite),stage:'Invited',inviteExpires:{$gt:new Date()}},{$set:{parentHash:await digest(parent),stage:'In progress'},$unset:{inviteHash:''},$push:{notices:'Staff: registration started'}},{returnDocument:'after',projection:fields});if(!row)fail(409,'Invite expired, used or revoked');return json({token:parent,registration:row})}
 if(!token)fail(401,'A sandbox access token is required');const hash=await digest(token);const sessions=db.collection('staff_sessions');const session=await sessions.findOne({digest:hash,expires:{$gt:new Date()}});if(path==='auth/logout'&&method==='POST'){await sessions.deleteOne({digest:hash});return json({signedOut:true})}const school=session?await schools.findOne({_id:session.school}):null;const scope=school?{school:school._id}:{parentHash:hash};
 if(!school && !await students.findOne(scope,{projection:{_id:1}}))fail(401,'Invalid access token');
 if(path==='outbox/dispatch' && method==='POST'){if(!school)fail(403,'Staff only');requireMock(env,'MOCK_NOTIFICATIONS');return json(await dispatch(db,scope));}
 if(path.startsWith('mock/')){if(school)fail(403,'Parent session required');const route=path.slice(5);requireMock(env,route.startsWith('stripe/')?'MOCK_STRIPE':'MOCK_DOCUSIGN');const result=await provider(db,scope,route,method,await req.text(),req.headers.get('Idempotency-Key'));return json(result,method==='POST'&&route===envelopes?201:200);}
 if(path==='students' && method==='GET')return json(await students.find(scope,{projection:fields}).sort({createdAt:-1}).limit(100).toArray());
 if(path==='invites' && method==='POST'){if(!school)fail(403,'Staff only');const body=athlete.parse(await req.json());const invite=key();const id=crypto.randomUUID();await students.insertOne({_id:id,...body,school:school._id,inviteHash:await digest(invite),inviteExpires:new Date(Date.now()+86400000),stage:'Invited',signed:false,payment:'unpaid',amount:7500,currency:'usd',notices:[],createdAt:new Date(),version:0});return json({id,invite},201)}
 const match=/^students\/([\w-]+)(?:\/(revoke|form|sign|intent|confirm|settle|complete))?$/.exec(path);if(!match)fail(404,'Unknown endpoint');const [,id,action]=match;
 const query={_id:id,...scope};const row=await students.findOne(query);if(!row)fail(404,'Registration not found');
 if(!action && method==='GET')return json(await students.findOne(query,{projection:fields}));
 if(action==='revoke' && method==='PATCH'){if(!school)fail(403,'Staff only');const result=await students.updateOne({...query,stage:'Invited'},{$set:{stage:'Revoked'},$unset:{inviteHash:''}});if(!result.matchedCount)fail(409,'Only outstanding invites can be revoked');return json({stage:'Revoked'})}
 if(school)fail(403,'Parent session required');if(method!=='POST')fail(405,'Method not supported');let update:Record<string,unknown>={};
 if(action==='form'){if(row.signed)fail(409,'Form already signed');update=draft.parse(await req.json())}
 else if(action==='sign'){requireMock(env,'MOCK_DOCUSIGN');if(!row.grade)fail(409,'Submit the form first');const {signer}=z.object({signer:z.string().trim().min(1).max(80)}).strict().parse(await req.json());if(!row.envelope)await provider(db,query,envelopes,'POST',JSON.stringify(envelopeInput(id)),null);await students.updateOne({...query,signed:false},{$set:{signed:true,signer,signedAt:new Date()},$inc:{version:1}});}
 else if(action==='intent'||action==='confirm'){requireMock(env,'MOCK_STRIPE');if(action==='confirm'&&!row.intent)fail(409,'Create an intent first');const creating=action==='intent';await provider(db,query,creating?intents:`${intents}/${row.intent}/confirm`,'POST',creating?stripeInput(row).toString():'payment_method=pm_card_visa',req.headers.get('Idempotency-Key')||row.providerReceipts?.[action]?.key||`${id}:${action}`);}
 else if(action==='settle'||action==='complete'){if(action==='settle')requireMock(env,'MOCK_STRIPE');if(!row.signed||!['paid','settled'].includes(row.payment))fail(409,'Signed document and confirmed payment required');const payment=action==='settle'?advance(row.payment,'settled'):row.payment;if(!registered(row.signed,payment))fail(409,'Funds not settled');if(row.stage!=='Registered')update={payment,stage:'Registered',outbox:completionJobs(id)}}
 else fail(404,'Unknown operation');
 if(Object.keys(update).length){const changed=await students.updateOne({...query,version:row.version},{$set:update,$inc:{version:1}});if(!changed.matchedCount)fail(409,'Registration changed; refresh and retry')}
 if((action==='settle'||action==='complete')&&env.MOCK_NOTIFICATIONS==='true')await dispatch(db,query);
 return json(await students.findOne(query,{projection:fields}));
 })}catch(error){if(error instanceof z.ZodError||error instanceof SyntaxError)return json({error:'Invalid request fields or JSON'},400);return json({error:error.status?error.message:'Database unavailable; retry shortly'},error.status||503)}
}
