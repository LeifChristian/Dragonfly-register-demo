import {z} from 'zod';
import type {Db,Document} from 'mongodb';
const envelopeSchema=z.object({status:z.literal('sent'),transactionId:z.string().min(1).max(100),templateId:z.string().uuid(),templateRoles:z.array(z.object({name:z.string().min(1).max(100),email:z.string().email(),roleName:z.literal('Parent')}).strict()).length(1)}).strict();
export const envelopeInput=(id:string)=>({status:'sent',transactionId:id,templateId:'27ba5aac-371b-44f4-9d37-2a105d2f5933',templateRoles:[{name:'Demo Parent',email:'parent@example.invalid',roleName:'Parent'}]});
export const stripeInput=(row:Document)=>new URLSearchParams({amount:String(row.amount),currency:row.currency,'metadata[registration_id]':row._id});
export const envelopes='docusign/restapi/v2.1/accounts/sandbox/envelopes';
export const intents='stripe/v1/payment_intents';
export function reject(status:number,message:string):never{throw Object.assign(new Error(message),{status})}
export async function provider(db:Db,query:Document,path:string,method:string,body:string,key:string|null){
 const rows=db.collection<Document & {_id:string}>('registrations');
 for(let attempt=0;attempt<5;attempt++){
  const row=await rows.findOne(query);if(!row)reject(404,'Registration not found');
  const id=row._id, intentId=row.intent||'pi_demo_'+id,envelopeId=row.envelope||id;
  const paid=['paid','settled'].includes(row.payment);
  const intent=(success:boolean)=>({id:intentId,object:'payment_intent',amount:row.amount,currency:row.currency,amount_received:success?row.amount:0,status:success?'succeeded':'requires_payment_method',livemode:false,metadata:{registration_id:id},latest_charge:success?'ch_demo_'+id:null});
  if(method==='GET'){
   if(row.intent && path===`${intents}/${intentId}`)return intent(paid);
   if(row.envelope && path===`${envelopes}/${envelopeId}`)return {envelopeId,status:row.signed?'completed':'sent',uri:'/envelopes/'+envelopeId};
   if(paid && path==='stripe/v1/charges/ch_demo_'+id)return {id:'ch_demo_'+id,object:'charge',payment_intent:intentId,balance_transaction:'txn_demo_'+id};
   if(paid && path==='stripe/v1/balance_transactions/txn_demo_'+id)return {id:'txn_demo_'+id,object:'balance_transaction',source:'ch_demo_'+id,amount:row.amount,currency:row.currency,status:row.payment==='settled'?'available':'pending'};
   reject(404,'Mock resource not found');
  }
  if(method!=='POST')reject(405,'Unsupported method');
  let operation:string, fingerprint:string, response:Document, update:Document;
  if(path===envelopes){const data=envelopeSchema.parse(JSON.parse(body));key=data.transactionId;fingerprint=JSON.stringify(data);operation='envelope';if(!row.grade)reject(409,'Submit the form first');response={envelopeId,status:'sent',statusDateTime:new Date().toISOString(),uri:'/envelopes/'+envelopeId};update={envelope:envelopeId};}
  else if(path===intents || path===`${intents}/${intentId}/confirm`){
   if(!key||key.length>255)reject(400,'Idempotency-Key required (max 255 characters)');const params=new URLSearchParams(body);params.sort();fingerprint=params.toString();operation=path===intents?'intent':'confirm';
   const previous=row.providerReceipts?.[operation];if(previous?.key===key && previous.fingerprint!==fingerprint)reject(409,'Key already used with different parameters');
   if(operation==='intent'){if(!row.signed)reject(409,'Signature required');if(fingerprint!==new URLSearchParams([...stripeInput(row)].sort(([left],[right])=>left.localeCompare(right))).toString())reject(400,'Expected assigned amount, currency and registration metadata');response=intent(false);update={intent:intentId,payment:row.payment==='unpaid'?'processing':row.payment};}
   else{if(!row.intent)reject(409,'Create an intent first');if(fingerprint!=='payment_method=pm_card_visa')reject(400,'Only pm_card_visa is supported');response=intent(true);update={payment:paid?row.payment:'paid'};}
  }else reject(404,'Unknown mock endpoint');
  const receipts=Object.values(row.providerReceipts||{}) as Document[];
  const replay=receipts.find(entry=>entry.key===key);if(replay){if(replay.operation!==operation||replay.fingerprint!==fingerprint)reject(409,'Key already used for a different request');return replay.response;}
  if(row.providerReceipts?.[operation])reject(409,'This operation already has a key; reuse it');
  const receipt={operation,key,fingerprint,response};
  const changed=await rows.updateOne({...query,version:row.version},{$set:{...update,[`providerReceipts.${operation}`]:receipt},$inc:{version:1}});if(changed.modifiedCount)return response;
 }
 reject(409,'Concurrent change; retry the same key');
}
