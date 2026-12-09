import {z} from 'zod';
import type {Db,Document} from 'mongodb';
export type StaffSettings={MOCK_LOGIN_BYPASS?:string;STAFF_EMAIL?:string;STAFF_PASSWORD_HASH?:string;STAFF_SCHOOL_ID?:string};
export const sessionKey=()=>crypto.randomUUID()+crypto.randomUUID();
export const hashToken=async(value:string)=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))).toString('hex');
export async function passwordHash(password:string,salt:string){const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);return Buffer.from(await crypto.subtle.deriveBits({name:'PBKDF2',salt:Buffer.from(salt,'hex'),iterations:100000,hash:'SHA-256'},material,256)).toString('hex')}
async function session(db:Db,school:string){const token=sessionKey();await db.collection('staff_sessions').insertOne({digest:await hashToken(token),school,expires:new Date(Date.now()+8*3600000)});return token}
export async function staffLogin(db:Db,req:Request,env:StaffSettings){
 const input=z.object({email:z.string().email().max(254),password:z.string().min(1).max(256)}).strict().parse(await req.json());const config=/^([a-f0-9]{32}):([a-f0-9]{64})$/.exec(env.STAFF_PASSWORD_HASH||'');
 if(!config||!env.STAFF_EMAIL||!env.STAFF_SCHOOL_ID)throw Object.assign(Error('Staff login is not configured'),{status:503});
 const result=await passwordHash(input.password,config[1]);let diff=0;for(let index=0;index<64;index++)diff|=result.charCodeAt(index)^config[2].charCodeAt(index);
 if(diff||input.email.toLowerCase()!==env.STAFF_EMAIL.toLowerCase())throw Object.assign(Error('Invalid staff credentials'),{status:401});
 await db.collection<Document & {_id:string}>('schools').updateOne({_id:env.STAFF_SCHOOL_ID},{$setOnInsert:{name:'School athletics',createdAt:new Date()}},{upsert:true});return {token:await session(db,env.STAFF_SCHOOL_ID),school:env.STAFF_SCHOOL_ID};
}
export async function demoSchools(db:Db){const choices=[];const teams=['Soccer','Basketball','Volleyball','Track & field'];const families=['Brooks','Rivera','Patel','Park','Reed','Wells','Bell','Quinn'];
 for(const name of ['Summit High','Lakeview High','Cedar High']){const school=crypto.randomUUID();await db.collection<Document & {_id:string}>('schools').insertOne({_id:school,name,demo:true,createdAt:new Date()});choices.push({school,name,token:await session(db,school)});
 await db.collection<Document & {_id:string}>('registrations').insertMany(families.map((family,index)=>{const payment=['unpaid','processing','paid','settled'][index%4];const id=crypto.randomUUID();return {_id:id,school,athlete:`${['Avery','Riley','Jordan','Casey'][index%4]} ${family}`,parentName:`${['Morgan','Taylor','Sam','Alex'][index%4]} ${family}`,team:teams[index%4],grade:String(9+index%4),signed:payment!=='unpaid',payment,stage:payment==='settled'?'Registered':'In progress',amount:7500,currency:'usd',notices:[],version:0,createdAt:new Date(),...(payment!=='unpaid'?{intent:'pi_demo_'+id}:{})}}));}
 return {...choices[0],choices};}
