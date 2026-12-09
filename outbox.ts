import type { Db, Document } from 'mongodb';
export function completionJobs(id:string){return ['Parent','Admin'].flatMap(recipient=>['email','text'].map(channel=>({id:`${id}:registered:${recipient}:${channel}`,recipient,channel,state:'pending',queuedAt:new Date()})));}
async function publishMockSNS(db:Db,eventId:string,input:{TopicArn:string;Message:string}){
 const receipts=db.collection<Document & {_id:string}>('mock_deliveries');
 const receipt=await receipts.findOneAndUpdate({_id:eventId},{$setOnInsert:{...input,MessageId:crypto.randomUUID(),receivedAt:new Date()}},{upsert:true,returnDocument:'after'});
 return {MessageId:receipt!.MessageId};
}
export async function dispatch(db:Db,scope:Document){
 const rows=db.collection<Document & {_id:string}>('registrations');
 const pending=await rows.find({...scope,'outbox.state':'pending'},{projection:{outbox:1}}).limit(20).toArray();
 let delivered=0;
 for(const row of pending)for(const job of row.outbox.filter(job=>job.state==='pending')){
  const ack=await publishMockSNS(db,job.id,{TopicArn:'arn:aws:sns:us-east-1:000000000000:registration-demo',Message:JSON.stringify({registrationId:row._id,recipient:job.recipient,channel:job.channel})});
  const saved=await rows.updateOne({_id:row._id,...scope,outbox:{$elemMatch:{id:job.id,state:'pending'}}},{$set:{'outbox.$.state':'delivered','outbox.$.messageId':ack.MessageId,'outbox.$.sentAt':new Date()},$addToSet:{notices:`${job.channel==='email'?'Email sent':'Text message sent'} to ${job.recipient.toLowerCase()} (simulated)`}});delivered+=saved.modifiedCount;
 }
 return {delivered};
}
