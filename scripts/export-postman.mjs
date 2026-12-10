import {mkdirSync,writeFileSync} from 'node:fs';
import {collection} from '../shared/contract.ts';
import {envelopeInput} from '../server/providers/mock-providers.ts';
const prefix='{{baseUrl}}/api/mock/';
const token={key:'Authorization',value:'Bearer {{token}}'};
const stripe='stripe/v1/payment_intents';
function example(name,method,path,params,key,json=false){
 const header=[token];let body;
 if(params){header.push({key:'Content-Type',value:json?'application/json':'application/x-www-form-urlencoded'});body=json?{mode:'raw',raw:JSON.stringify(params,null,2)}:{mode:'urlencoded',urlencoded:Object.entries(params).map(([key,value])=>({key,value}))};}
 if(key)header.push({key:'Idempotency-Key',value:key});
 return {name,request:{method,url:prefix+path,header,body}};
}
collection.item.push({name:'Mock provider contracts (parent session)',item:[
 example('Create or replay envelope','POST','docusign/restapi/v2.1/accounts/sandbox/envelopes',envelopeInput('{{id}}'),null,true),
 example('Read envelope status','GET','docusign/restapi/v2.1/accounts/sandbox/envelopes/{{id}}'),
 example('Create or replay intent','POST',stripe,{amount:'7500',currency:'usd','metadata[registration_id]':'{{id}}'},'{{id}}:intent'),
 example('Confirm test Visa','POST',stripe+'/pi_demo_{{id}}/confirm',{payment_method:'pm_card_visa'},'{{id}}:confirm'),
 example('Read current intent','GET',stripe+'/pi_demo_{{id}}'),
 example('Read charge','GET','stripe/v1/charges/ch_demo_{{id}}'),
 example('Read balance availability','GET','stripe/v1/balance_transactions/txn_demo_{{id}}')
]});
collection.item.push({name:'Retry pending mock SNS deliveries (staff)',request:{method:'POST',url:'{{baseUrl}}/api/outbox/dispatch',header:[{key:'Authorization',value:'Bearer {{staffToken}}'}]}});
collection.item.push({name:'Configured staff login (private variables)',request:{method:'POST',url:'{{baseUrl}}/api/auth/login',header:[{key:'Content-Type',value:'application/json'}],body:{mode:'raw',raw:JSON.stringify({email:'{{staffEmail}}',password:'{{staffPassword}}'})}},event:[{listen:'test',script:{exec:["if(pm.response.code===200){const data=pm.response.json();pm.collectionVariables.set('staffToken',data.token);pm.collectionVariables.set('token',data.token)}"]}}]});
mkdirSync('client/public',{recursive:true});writeFileSync('client/public/athletics.postman_collection.json',JSON.stringify(collection,null,2)+'\n');
