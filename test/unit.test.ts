import {describe,it,after,before} from 'mocha';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer,type ViteDevServer} from 'vite';
import {advance,registered,type FeeStatus} from '../server/domain/finance.ts';
import {requireMock} from '../server/config/mock-config.ts';
import {completionJobs} from '../server/services/outbox.ts';

describe('Finance, provider configuration and delivery identity',()=>{
 const states:FeeStatus[]=['unpaid','processing','failed','paid','settled'];
 for(const state of states)it(`registration gate and replay protection: ${state}`,()=>{
  assert.equal(registered(false,state),false);assert.equal(registered(true,state),state==='settled');
  assert.equal(advance('settled',state),'settled');assert.equal(advance('paid',state),state==='settled'?'settled':'paid');
  if(!['paid','settled'].includes(state))assert.equal(advance(state,'settled'),state);
 });
 for(const flag of ['MOCK_STRIPE','MOCK_DOCUSIGN','MOCK_NOTIFICATIONS'] as const)it(`${flag} requires explicit enablement`,()=>{
  for(const value of [undefined,'false','1','TRUE'])assert.throws(()=>requireMock({[flag]:value},flag),{status:503});
  assert.doesNotThrow(()=>requireMock({[flag]:'true'},flag));
 });
 it('creates distinct, repeatable IDs for both recipient/channel pairs',()=>{
  const ids=(id:string)=>completionJobs(id).map(job=>job.id);assert.deepEqual(ids('one'),ids('one'));assert.equal(new Set([...ids('one'),...ids('two')]).size,8);
 });
});

describe('React rendering: untrusted registration labels',()=>{
 let vite:ViteDevServer;
 before(async()=>{vite=await createServer({root:'client',server:{middlewareMode:true},appType:'custom',logLevel:'error',optimizeDeps:{noDiscovery:true,include:[]}})});
 after(async()=>{await vite?.close()});
 const marker='<mark>Demo & Sample</mark>';
 for(const component of ['SigningRoom','Checkout'])it(`${component} escapes markup as text`,async()=>{
  const module=await vite.ssrLoadModule(`/src/components/${component}.tsx`);const row={_id:'one',athlete:marker,parentName:marker,team:'Soccer',grade:'10',currency:'usd',amount:7500};
  const html=renderToStaticMarkup(createElement(module[component],component==='Checkout'?{row,token:'test',close(){},refresh:async()=>{}}:{...row,close(){},finish:async()=>{}}));
  assert.ok(html.includes('&lt;mark&gt;Demo &amp; Sample&lt;/mark&gt;'));assert.ok(!html.includes('<mark>'));
 });
});
