import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/server.mjs';
delete process.env.APP_API_KEY;
test('domain workflow',async()=>{const app=createApp(':memory:');const call=(path,body={},method='POST')=>app.dispatch(method,'/api/'+path,body);try{
const r=await call('resources',{name:'Court A'});const b={resourceId:r.id,customer:'Alex',requestKey:'key',start:'2027-01-01T09:00:00Z',end:'2027-01-01T10:00:00Z'};const x=await call('book',b);assert.equal((await call('book',b)).id,x.id);await assert.rejects(call('book',{...b,requestKey:'another'}),{status:409});assert.equal((await call('cancel',{id:x.id})).cancelled,true);assert.equal((await call('availability',b)).available,true);
}finally{app.close();}});
test('health, operation catalogue and HTTP validation',async()=>{const a=createApp(':memory:');await new Promise(r=>a.server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+a.server.address().port;try{assert.equal((await fetch(base+'/health').then(r=>r.json())).ok,true);assert.ok(Array.isArray(await fetch(base+'/api/operations').then(r=>r.json())));assert.equal((await fetch(base+'/api/missing')).status,404);assert.equal((await fetch(base+'/')).status,200);}finally{a.close();}});
