#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port=9333+Math.floor(Math.random()*500);
const url=process.argv[2]||'http://127.0.0.1:4173/';
const userDir=`/tmp/bvr-chrome-${Date.now()}`;
const child=spawn(chrome,['--headless','--disable-gpu',`--remote-debugging-port=${port}`,`--user-data-dir=${userDir}`,'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function target(){
 for(let i=0;i<50;i++){
  try{const list=await fetch(`http://127.0.0.1:${port}/json/list`).then(r=>r.json());const page=list.find(x=>x.type==='page');if(page)return page}catch{}
  await sleep(150);
 }
 throw new Error('chrome cdp not ready');
}
const page=await target();
const ws=new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej});
let seq=0;const pending=new Map();const events=[];
ws.onmessage=ev=>{const msg=JSON.parse(ev.data);if(msg.id&&pending.has(msg.id)){const {res,rej}=pending.get(msg.id);pending.delete(msg.id);msg.error?rej(new Error(msg.error.message)):res(msg.result)}else if(msg.method)events.push(msg)};
function send(method,params={}){return new Promise((res,rej)=>{const id=++seq;pending.set(id,{res,rej});ws.send(JSON.stringify({id,method,params}))})}
async function evaljs(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text+' '+(r.exceptionDetails.exception?.description||''));return r.result.value}
await send('Page.enable');await send('Runtime.enable');await send('Log.enable');await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url});
await sleep(2200);
await evaljs(`document.querySelector('.results-shell')?.scrollIntoView();window.scrollBy(0,100);true`);
await sleep(3200);
const result={errors:[],warnings:[]};
const metrics=await evaljs(`({
 cards:document.querySelectorAll('.villa-card').length,
 chips:document.querySelectorAll('[data-area]').length,
 total:document.querySelector('#resultCount')?.textContent,
 loadMore:!document.querySelector('#loadMore')?.classList.contains('hidden'),
 hero:document.querySelector('#mTotal')?.textContent,
 sources:document.querySelectorAll('.source-card').length,
 imgs:document.querySelectorAll('.villa-card img').length,
 placeholders:[...document.querySelectorAll('.villa-card img')].filter(x=>x.src.startsWith('data:image')).length,
 loadedImgs:[...document.querySelectorAll('.villa-card img')].slice(0,12).filter(x=>x.complete&&x.naturalWidth>0).length,
 proxiedImgs:[...document.querySelectorAll('.villa-card img')].slice(0,12).filter(x=>x.src.includes('/img?u=')).length
})`);
Object.assign(result,{initial:metrics});
await evaljs(`document.querySelector('#loadMore')?.click();true`);await sleep(250);
result.afterMore=await evaljs(`document.querySelectorAll('.villa-card').length`);
await evaljs(`localStorage.removeItem('bvr:compare');localStorage.removeItem('bvr:favorites');document.querySelector('.villa-card [data-compare]')?.click();true`);await sleep(450);
if(!Number((await evaljs(`document.querySelector('#compareCount')?.textContent`)||'0').slice(0,1))){await evaljs(`document.querySelector('.villa-card [data-compare]')?.click();true`);await sleep(450)}
await evaljs(`document.querySelector('.villa-card [data-fav]')?.click();true`);await sleep(450);
if(!(Number(await evaljs(`document.querySelector('#favCount')?.textContent`))>0)){await evaljs(`document.querySelector('.villa-card [data-fav]')?.click();true`);await sleep(450)}
result.compare=await evaljs(`document.querySelector('#compareCount')?.textContent`);
result.fav=await evaljs(`document.querySelector('#favCount')?.textContent`);
result.shareFavorites=await evaljs(`typeof favoritesShareText==='function'&&favoritesShareText().includes('Шортлист')`);
await evaljs(`document.querySelector('.villa-card [data-open]')?.click();true`);await sleep(350);
result.drawer=await evaljs(`({open:document.querySelector('#detailDrawer')?.classList.contains('open'),title:document.querySelector('.drawer-title')?.textContent||'',actions:document.querySelectorAll('.drawer-actions a,.drawer-actions button').length})`);
await evaljs(`document.querySelector('[data-close-drawer]')?.click();true`);await sleep(200);
await evaljs(`const i=document.querySelector('#searchInput');i.value='bingin';i.dispatchEvent(new Event('input',{bubbles:true}));true`);await sleep(250);
result.search=await evaljs(`document.querySelector('#resultCount')?.textContent`);
await evaljs(`document.querySelector('#resetFilters')?.click();true`);await sleep(250);
result.afterReset=await evaljs(`document.querySelector('#resultCount')?.textContent`);
await evaljs(`document.querySelector('[data-kind=guesthouse]')?.click();true`);await sleep(300);
result.guesthouseCount=await evaljs(`document.querySelector('#resultCount')?.textContent`);
result.guesthouseKinds=await evaljs(`[...document.querySelectorAll('.villa-card')].slice(0,8).map(card=>card.dataset.id).filter(id=>id.startsWith('booking-guesthouses')).length`);
await evaljs(`document.querySelector('#resetFilters')?.click();true`);await sleep(200);
for(const ev of events){
 if(ev.method==='Runtime.exceptionThrown')result.errors.push(ev.params.exceptionDetails?.exception?.description||ev.params.exceptionDetails?.text||'exception');
 if(ev.method==='Log.entryAdded'&&ev.params.entry.level==='error'&&!/net::|ERR_|Failed to load resource/i.test(ev.params.entry.text))result.errors.push(ev.params.entry.text);
}
ws.close();child.kill();await sleep(300);try{fs.rmSync(userDir,{recursive:true,force:true,maxRetries:3,retryDelay:150})}catch{}
const num=x=>Number(String(x||'').replace(/[^0-9]/g,''));
result.pass=result.initial.cards>=30&&result.initial.chips>=8&&result.initial.loadedImgs>=4&&result.initial.placeholders===0&&result.afterMore>result.initial.cards&&result.drawer.open&&result.shareFavorites===true&&num(result.afterReset)>=num(result.search)&&num(result.guesthouseCount)>100&&result.guesthouseKinds>=8&&result.errors.length===0;
console.log(JSON.stringify(result,null,2));
process.exit(result.pass?0:1);
