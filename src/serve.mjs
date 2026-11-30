#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const port = Number(process.env.PORT || 4173);
const types = new Map(Object.entries({
  '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml',
  '.ttf':'font/ttf','.woff2':'font/woff2','.ico':'image/x-icon'
}));

const imageHosts = new Set([
  'd2m45uogmhoov.cloudfront.net',
  'bali-home-immo.com',
  'balicoconutliving.com',
  'a0.muscache.com',
  'www.balihotelsassociation.com',
  'www.balifamilyvillas.com',
  'cf-img.villa-finder.com',
  'www.baliluxuryvillas.com',
  'cf.bstatic.com'
]);
async function proxyImage(req,res,url){
 const raw=url.searchParams.get('u');
 let target=null;
 try{target=new URL(raw||'')}catch{}
 if(!target||target.protocol!=='https:'||!imageHosts.has(target.hostname)){res.writeHead(403,{'content-type':'text/plain; charset=utf-8'});res.end('image host not allowed');return}
 try{
  const upstream=await fetch(target,{
   signal:AbortSignal.timeout(15000),
   headers:{'user-agent':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/158.0.0.0 Safari/537.36','accept':'image/avif,image/webp,image/apng,image/*,*/*;q=0.8'}
  });
  if(!upstream.ok||!upstream.body){res.writeHead(502,{'content-type':'text/plain; charset=utf-8','x-upstream-status':String(upstream.status||0)});res.end('image upstream failed');return}
  const headers={
   'content-type':upstream.headers.get('content-type')||'image/jpeg',
   'cache-control':'public, max-age=86400, immutable',
   'x-image-proxy':'bvr'
  };
  const contentLength=upstream.headers.get('content-length');
  if(contentLength)headers['content-length']=contentLength;
  res.writeHead(200,headers);
  if(req.method==='HEAD'){res.end();return}
  await pipeline(Readable.fromWeb(upstream.body),res);
 }catch(error){
  if(!res.headersSent){
   res.writeHead(504,{'content-type':'text/plain; charset=utf-8'});
   res.end('image proxy timeout');
  }else{
   res.destroy();
  }
 }
}

const server=http.createServer(async (req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/img'){await proxyImage(req,res,url);return}
  let file=path.normalize(decodeURIComponent(url.pathname)).replace(/^([.][.][/\\])+/,'');
  if(file==='/'||file==='\\')file='/index.html';
  const full=path.join(root,file);
  if(!full.startsWith(root))throw new Error('bad path');
  let target=full;
  if(!fs.existsSync(target)&&!path.extname(target))target=path.join(root,'index.html');
  if(!fs.existsSync(target)){res.writeHead(404);res.end('not found');return}
  const ext=path.extname(target).toLowerCase();
  const cacheControl=url.pathname.startsWith('/data/')||ext==='.html'?'no-store':['.js','.css'].includes(ext)?'no-cache':'public, max-age=3600';
  res.writeHead(200,{'content-type':types.get(ext)||'application/octet-stream','cache-control':cacheControl});
  fs.createReadStream(target).pipe(res);
 }catch(error){res.writeHead(500);res.end(error.message)}
});
server.listen(port,'127.0.0.1',()=>console.log(`Bali Villa Radar: http://127.0.0.1:${port}`));
