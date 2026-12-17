const $=id=>document.getElementById(id);
let operations=[],active;
const headers=()=>({'Content-Type':'application/json',...($('key').value?{Authorization:'Bearer '+$('key').value}:{})});
async function connect(){
 try{const h=await fetch('/health').then(r=>r.json());$('health').textContent=h.ok?'Service online':'Unavailable';let r=await fetch('/api/operations',{headers:headers()});if(!r.ok)throw Error('Check access token');operations=await r.json();$('nav').replaceChildren();for(const op of operations){let b=document.createElement('button');b.textContent=op.title;b.onclick=()=>choose(op,b);$('nav').append(b);}if(operations.length)$('nav').firstChild.click();}
 catch(e){$('status').textContent=e.message;}
}
function choose(op,b){active=op;for(const el of $('nav').children)el.classList.toggle('active',el===b);$('title').textContent=op.title;$('description').textContent=op.description;$('form').replaceChildren();for(const [key,value] of Object.entries(op.example||{})){
 const label=document.createElement('label');label.textContent=key.replace(/([A-Z])/g,' $1');const input=typeof value==='object'||String(value).length>80?document.createElement('textarea'):document.createElement('input');input.name=key;input.value=typeof value==='object'?JSON.stringify(value,null,2):String(value);label.htmlFor='field-'+key;input.id=label.htmlFor;$('form').append(label,input);
 }const run=document.createElement('button');run.textContent='Run workflow';run.type='submit';$('form').append(run);
}
$('form').onsubmit=async e=>{e.preventDefault();if(!active)return;const op=active;const body={};try{$('status').textContent='Running…';for(const [k,v] of Object.entries(op.example||{})){const raw=e.target.elements[k].value;body[k]=typeof v==='object'?JSON.parse(raw):typeof v==='number'?Number(raw):typeof v==='boolean'?raw==='true':raw;}const r=await fetch(op.path,{method:op.method,headers:headers(),...(op.method==='GET'?{}:{body:JSON.stringify(body)})});const data=await r.json();$('result').textContent=JSON.stringify(data,null,2);$('status').textContent=r.ok?'Completed':'Request failed ('+r.status+')';}catch(e){$('status').textContent=e.message;}};
$('connect').onclick=connect;connect();
