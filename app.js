const $=(s,r=document)=>r.querySelector(s);const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=(v='')=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtInt=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(Math.round(Number(n)||0));
const fmtMoney=(amount,currency)=>{
 if(!amount)return'—';const cur=currency||'IDR';
 if(cur==='IDR')return`${fmtInt(amount/1_000_000)} млн IDR`;
 if(cur==='USD')return`$${fmtInt(amount)}`;
 return`${fmtInt(amount)} ${cur}`;
};
const periodLabel={month:'/мес',night:'/ночь',year:'/год',unknown:''};
const priceLabel=item=>{
 const p=item.price||{};if(!p.amount)return item.kind==='guesthouse'?'по датам на Booking':'цена по запросу';
 return`${fmtMoney(p.amount,p.currency)}${periodLabel[p.period]||''}`;
};
const monthlyLabel=item=>item.monthlyIdr?`${fmtInt(item.monthlyIdr/1_000_000)} млн/мес экв.`:'—';
const kindLabel=item=>item.kind==='guesthouse'?'гестхаус':item.kind==='hotel'?'отель':item.stay==='monthly'?'долгий срок':'ночи';
const relTime=iso=>{
 if(!iso)return'—';const diff=Date.now()-Date.parse(iso);const mins=Math.max(0,Math.round(diff/60000));
 if(mins<1)return'только что';if(mins<60)return`${mins} мин назад`;return`${Math.round(mins/60)} ч назад`;
};
const placeholder=()=>`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="620"><defs><linearGradient id="g" x1="0" x2="1"><stop stop-color="#13213f"/><stop offset="1" stop-color="#07101f"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="710" cy="130" r="160" fill="#4cffd6" opacity=".08"/><text x="44" y="555" fill="#64748b" font-family="Arial" font-size="30">Bali Villa Radar</text></svg>`)}`
const imageProxyHosts=new Set(['d2m45uogmhoov.cloudfront.net','bali-home-immo.com','balicoconutliving.com','a0.muscache.com','www.balihotelsassociation.com','www.balifamilyvillas.com','cf-img.villa-finder.com','www.baliluxuryvillas.com','cf.bstatic.com','picture.rumah123.com','www.balilongtermrentals.com']);
const isLocalRadarHost=['127.0.0.1','localhost'].includes(location.hostname);
const imageSrc=(src)=>{
 if(!src)return placeholder();
 if(src.startsWith('data:')||src.startsWith('/'))return src;
 try{
  const u=new URL(src);
  if(!imageProxyHosts.has(u.hostname))return src;
  if(isLocalRadarHost)return`/img?u=${encodeURIComponent(u.href)}`;
  return location.protocol.startsWith('http')?`https://images.weserv.nl/?url=${encodeURIComponent(u.href)}`:src;
 }catch{return placeholder()}
};

const store={
 get(k,f){try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
};
function compactFavSnapshot(item){
 return{
  id:item.id,source:item.source,sourceName:item.sourceName||item.source,kind:item.kind||'villa',stay:item.stay||'monthly',
  title:item.title,area:item.area,subarea:item.subarea,lat:item.lat??null,lng:item.lng??null,
  bedrooms:item.bedrooms??null,bathrooms:item.bathrooms??null,price:item.price||{},monthlyIdr:item.monthlyIdr??null,
  priceNote:item.priceNote||null,minimumStay:item.minimumStay||null,availableFrom:item.availableFrom||null,
  images:(item.images||[]).slice(0,4),url:item.url,contact:item.contact||{},agency:item.agency||null,
  description:(item.description||'').slice(0,400),features:(item.features||[]).slice(0,8),
  badges:['сохранено в избранном'],radarScore:item.radarScore||50,collectedAt:item.collectedAt||null,stale:true
 };
}
function syncFavSnapshots(){
 const cache=store.get('bvr:favorites:cache',{});
 const byId=new Map(state.listings.map(x=>[x.id,x]));
 let changed=false;
 for(const id of state.favorites){
  const live=byId.get(id);
  if(live){cache[id]=compactFavSnapshot(live);changed=true}
 }
 if(changed)store.set('bvr:favorites:cache',cache);
 return cache;
}
function restoreMissingFavorites(){
 if(!state.favorites.size)return;
 const cache=syncFavSnapshots();
 const byId=new Set(state.listings.map(x=>x.id));
 for(const id of state.favorites){
  if(!byId.has(id)&&cache[id])state.listings.push({...cache[id],stale:true});
 }
}
const savedView=store.get('bvr:view','split');
const state={
 listings:[],status:null,filtered:[],stay:'all',kind:null,query:'',areas:new Set(),beds:new Set(),budget:500,sort:'radar',onlyPhotos:true,onlyContacts:false,onlyFavorites:false,hideDismissed:true,onlyAvailable:false,visibleCount:36,
 viewMode:['split','map','grid'].includes(savedView)?savedView:'split',selectedMapId:null,
 favorites:new Set(store.get('bvr:favorites',[])),compare:new Set(store.get('bvr:compare',[])),dismissed:new Set(store.get('bvr:dismissed',[])),imageIndex:new Map(),currentId:null
};
let mapCtrl=null;
function icon(n){return`<svg aria-hidden="true"><use href="#i-${n}"/></svg>`}
function normalizeArea(x){return(x?.subarea||x?.area||'Без района').replace(/\s+/g,' ').trim()}
function areaGroup(item){
 const raw=normalizeArea(item).toLowerCase();
 if(raw.includes('bingin'))return'Bingin';if(raw.includes('ungasan')||raw.includes('melasti')||raw.includes('pandawa')||raw.includes('kutuh'))return'Ungasan';if(raw.includes('jimbaran')||raw.includes('puri gading')||raw.includes('taman griya')||raw.includes('kedonganan'))return'Jimbaran';
 if(raw.includes('balangan'))return'Balangan';if(raw.includes('pecatu'))return'Pecatu';if(raw.includes('nusa dua')||raw.includes('kampial')||raw.includes('sawangan')||raw.includes('benoa'))return'Nusa Dua';
 if(raw.includes('sanur'))return'Sanur';if(raw.includes('nusa penida'))return'Nusa Penida';if(raw.includes('nusa lembongan'))return'Nusa Lembongan';
 if(raw.includes('ubud'))return'Ubud';if(raw.includes('canggu'))return'Canggu';if(raw.includes('seminyak'))return'Seminyak';if(raw.includes('legian'))return'Legian';
 if(raw.includes('amed'))return'Amed';if(raw.includes('lovina'))return'Lovina';if(raw.includes('sidemen'))return'Sidemen';if(raw.includes('munduk'))return'Munduk';if(raw.includes('kintamani'))return'Kintamani';
 if(raw.includes('kuta'))return'Kuta';if(raw.includes('denpasar'))return'Denpasar';
 if(raw.includes('padang')||raw.includes('nyang')||raw.includes('dreamland')||raw.includes('uluwatu'))return'Uluwatu';
 return normalizeArea(item);
}
function parseAvailTs(raw){
 const s=String(raw||'').trim();if(!s)return NaN;
 const dmy=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
 if(dmy)return Date.UTC(Number(dmy[3]),Number(dmy[2])-1,Number(dmy[1]));
 const cleaned=s.replace(/^(?:available\s+)?from\s+/i,'').trim();
 const ts=Date.parse(cleaned);
 return Number.isFinite(ts)?ts:NaN;
}
function availabilityInfo(item){
 const raw=String(item?.availableFrom||'').trim();
 if(!raw)return{now:false,future:false,label:''};
 const low=raw.toLowerCase();
 if(low.includes('now')||low.includes('сейчас')||low.includes('immediate')||low.includes('ready'))return{now:true,future:false,label:'Свободна сейчас'};
 const ts=parseAvailTs(raw);
 if(Number.isFinite(ts)){
  const nowTs=Date.now();
  if(ts<=nowTs+3*86_400_000){
   const futureDays=Math.ceil((ts-nowTs)/86_400_000);
   return{now:true,future:false,label:futureDays<=0?'Свободна сейчас':`Через ${futureDays} дн.`};
  }
  return{now:false,future:true,label:`С ${raw}`};
 }
 return{now:false,future:false,label:raw};
}
function displayArea(item){return[normalizeArea(item),item.area&&item.area!==normalizeArea(item)?item.area:null].filter(Boolean)[0]||'Bukit'}
function featureList(item){const rating=(item.badges||[]).filter(x=>String(x).startsWith('★'));const xs=(item.features||[]).filter(x=>!['pool','wifi'].includes(x)||true);const merged=[...rating,...xs];return merged.length?merged.slice(0,4):(item.badges||[]).slice(0,3)}
function contactLink(item){
 const phone=(item.contact?.whatsapp||item.contact?.phone||'').replace(/[^\d+]/g,'');if(!phone)return null;
 return`https://wa.me/${phone.replace(/^\+/,'')}?text=${encodeURIComponent(`Hello, I found ${item.title} on Bali Villa Radar. Is it available?`)}`;
}
function emailLink(item){
 const email=item.contact?.email;if(!email)return null;
 return`mailto:${email}?subject=${encodeURIComponent(`Availability request: ${item.title}`)}&body=${encodeURIComponent(`Hello, I found ${item.title} on Bali Villa Radar. Is it available?`)}`;
}
async function loadEmbeddedData(){
 if(window.BVR_DATA)return;
 await new Promise(resolve=>{const script=document.createElement('script');script.src='data/listings.js';script.onload=resolve;script.onerror=resolve;document.head.appendChild(script)});
}
async function loadData(manual=false){
 let payload=null,status=null;
 try{const stamp=Date.now();const [a,b]=await Promise.all([fetch(`data/listings.json?v=${stamp}`).then(r=>r.ok?r.json():null),fetch(`data/status.json?v=${stamp}`).then(r=>r.ok?r.json():null)]);payload=a;status=b}catch{}
 if(!payload)await loadEmbeddedData();
 if(!payload&&window.BVR_DATA)payload=window.BVR_DATA;if(!status&&window.BVR_STATUS)status=window.BVR_STATUS;
 state.listings=(payload?.listings||[]).filter(x=>x.status!=='inactive');state.status=status||payload?.status||null;
 restoreMissingFavorites();
 if(!state.listings.length&&manual)toast('Данных пока нет: первый обход ещё идёт');
 buildAreaChips();buildBedChips();apply();renderStatus();
}
function buildAreaChips(){
 const counts=new Map();state.listings.forEach(x=>counts.set(areaGroup(x),(counts.get(areaGroup(x))||0)+1));
 const order=['Uluwatu','Pecatu','Ungasan','Bingin','Balangan','Jimbaran','Nusa Dua','Sanur','Kuta','Denpasar','Ubud','Canggu','Seminyak','Legian','Nusa Penida','Nusa Lembongan','Amed','Lovina','Sidemen','Munduk','Kintamani'];
 const rank=n=>order.includes(n)?order.indexOf(n):999;const names=[...counts.keys()].sort((a,b)=>rank(a)-rank(b)||counts.get(b)-counts.get(a));
 $('#areaChips').innerHTML=names.map(n=>`<button class="chip ${state.areas.has(n)?'active':''}" data-area="${esc(n)}" type="button">${esc(n)} <small>${counts.get(n)}</small></button>`).join('');
 $$('#areaChips .chip').forEach(b=>b.onclick=()=>{const n=b.dataset.area;state.areas.has(n)?state.areas.delete(n):state.areas.add(n);b.classList.toggle('active');apply({fitMap:true})});
}
function buildBedChips(){
 const vals=['1','2','3','4','5+'];$('#bedChips').innerHTML=vals.map(v=>`<button class="chip ${state.beds.has(v)?'active':''}" data-bed="${v}" type="button">${v}</button>`).join('');
 $$('#bedChips .chip').forEach(b=>b.onclick=()=>{const v=b.dataset.bed;state.beds.has(v)?state.beds.delete(v):state.beds.add(v);b.classList.toggle('active');apply()});
}
function matchBed(item){if(!state.beds.size)return true;const n=Number(item.bedrooms)||0;return[...state.beds].some(v=>v==='5+'?n>=5:n===Number(v))}
function hasDirectContact(item){return!!(item.contact?.whatsapp||item.contact?.phone||item.contact?.email)}
function hasContact(item){return hasDirectContact(item)}
function setViewMode(mode,{scroll=false}={}){
 if(!['split','map','grid'].includes(mode))return;
 state.viewMode=mode;store.set('bvr:view',mode);
 const ws=$('#resultsWorkspace');if(ws)ws.dataset.view=mode;
 $$('.view-switcher [data-view-mode]').forEach(b=>b.classList.toggle('active',b.dataset.viewMode===mode));
 if(mode!=='grid'&&mapCtrl){mapCtrl.invalidate();mapCtrl.render()}
 if(scroll)$('#resultsSection')?.scrollIntoView({behavior:'smooth',block:'start'});
}
function renderActiveMapFilters(){
 const bar=$('#activeMapFilters');if(!bar||!mapCtrl)return;
 const pills=mapCtrl.getActiveFilterSummary();
 bar.classList.toggle('hidden',!pills.length);
 bar.innerHTML=pills.map(p=>`<span class="map-filter-tag"><span>${esc(p.label)}</span><button type="button" data-clear-map-filter="${esc(p.key)}" title="Убрать фильтр">&times;</button></span>`).join('');
}
function syncSelectedCardClass(scrollCard=false){
 $$('#cardsGrid .villa-card').forEach(c=>c.classList.toggle('map-selected',c.dataset.id===state.selectedMapId));
 if(!scrollCard||!state.selectedMapId||state.viewMode!=='split')return;
 let card=$(`#cardsGrid .villa-card[data-id="${CSS.escape(state.selectedMapId)}"]`);
 if(!card){
  const idx=state.filtered.findIndex(x=>x.id===state.selectedMapId);
  if(idx>=0&&idx<180){state.visibleCount=Math.max(state.visibleCount,idx+12);renderCards();card=$(`#cardsGrid .villa-card[data-id="${CSS.escape(state.selectedMapId)}"]`)}
 }
 if(card)card.scrollIntoView({behavior:'smooth',block:'nearest'});
}
function apply(opts={}){
 state.visibleCount=36;
 const q=state.query.toLowerCase().trim();
 let xs=state.listings.filter(item=>{
  if(state.kind&&item.kind!==state.kind)return false;
  if(!state.kind&&state.stay!=='all'&&item.stay!==state.stay)return false;
  if(state.areas.size&&![...state.areas].some(a=>areaGroup(item)===a))return false;
  if(!matchBed(item))return false;
  if(state.budget<500){if(!item.monthlyIdr){if(item.kind!=='guesthouse')return false}else if(item.monthlyIdr>state.budget*1_000_000)return false}
  if(state.onlyPhotos&&!(item.images||[]).length)return false;
  if(state.onlyContacts&&!hasContact(item))return false;
  if(state.onlyAvailable&&!availabilityInfo(item).now)return false;
  if(state.onlyFavorites&&!state.favorites.has(item.id))return false;
  if(state.hideDismissed&&state.dismissed.has(item.id))return false;
  if(mapCtrl&&!mapCtrl.matchesMapFilters(item))return false;
  if(q){const hay=[item.title,item.area,item.subarea,item.description,(item.features||[]).join(' '),(item.amenities||[]).join(' '),item.sourceName].join(' ').toLowerCase();if(!hay.includes(q))return false}
  return true;
 });
 const sorters={
  radar:(a,b)=>(b.radarScore||0)-(a.radarScore||0)||(b.images?.length||0)-(a.images?.length||0),
  priceAsc:(a,b)=>(a.monthlyIdr||9e12)-(b.monthlyIdr||9e12),
  photos:(a,b)=>(b.images?.length||0)-(a.images?.length||0),
  beds:(a,b)=>(b.bedrooms||0)-(a.bedrooms||0),
  newest:(a,b)=>String(b.collectedAt||'').localeCompare(String(a.collectedAt||'')),
  distance:(a,b)=>(mapCtrl?.getDistanceFromPin(a)??9e9)-(mapCtrl?.getDistanceFromPin(b)??9e9)||(b.radarScore||0)-(a.radarScore||0),
 };
 xs.sort(sorters[state.sort]||sorters.radar);state.filtered=xs;renderCards();renderCompare();renderActiveMapFilters();
 if(mapCtrl){mapCtrl.render();if(opts.fitMap)mapCtrl.fitFiltered(true)}
 $('#resultCount').textContent=fmtInt(xs.length);$('#emptyState').classList.toggle('hidden',!!xs.length);$('#cardsGrid').classList.toggle('hidden',!xs.length);
}
function imgFor(item){const idx=state.imageIndex.get(item.id)||0;return item.images?.[idx]||item.images?.[0]||placeholder()}
function cardHtml(item,cardIdx=0){
 const fav=state.favorites.has(item.id),cmp=state.compare.has(item.id);const wa=contactLink(item);const feats=featureList(item);
 const pos=window.BaliRadarMap?.resolveCoords(item);const dist=mapCtrl?.getDistanceFromPin(item);const sel=state.selectedMapId===item.id;
 return`<article class="villa-card ${sel?'map-selected':''}" data-id="${esc(item.id)}">
  <div class="card-media" data-open="${esc(item.id)}"><img src="${esc(imageSrc(imgFor(item)))}" alt="${esc(item.title)}" loading="${cardIdx<8?'eager':'lazy'}" decoding="async" referrerpolicy="no-referrer" data-lid="${esc(item.id)}" data-idx="${state.imageIndex.get(item.id)||0}"><div class="media-shade"></div>
   <span class="source-badge">${esc(item.sourceName||item.source)}${item.stale?' · cache':''}</span><span class="score-badge">${fmtInt(item.radarScore||0)}</span>
   ${dist!=null?`<span class="card-dist-badge">${dist<1?`${Math.round(dist*1000)} м`:`${dist.toFixed(1)} км`}</span>`:pos?.exact?`<span class="card-gps-chip">● GPS</span>`:''}
   <span class="photo-count">${icon('photo')} ${item.images?.length||0}</span>
   ${item.images?.length>1?`<div class="gallery-arrows"><button data-prev type="button">‹</button><button data-next type="button">›</button></div>`:''}
  </div>
  <div class="card-body"><div class="price-line"><div class="price-main">${esc(priceLabel(item))}<small>${esc(monthlyLabel(item))}</small></div><div class="price-alt">${item.priceVariants?.length?`${item.priceVariants.length} цены у источников`:item.minimumStay?esc(item.minimumStay):item.priceNote?esc(item.priceNote.split(',')[0]):''}</div></div>
   <h3 class="villa-title" data-open="${esc(item.id)}">${esc(item.title)}</h3>
   <div class="meta-line"><span>${icon('pin')}${esc(displayArea(item))}</span><span>${icon('bed')}${item.bedrooms?`${item.bedrooms} сп.`:'спальни —'}</span><span>${icon('bath')}${item.bathrooms?`${item.bathrooms} ванн.`:'ванны —'}</span>${availabilityInfo(item).now?`<span class="avail-now-tag">● ${esc(availabilityInfo(item).label)}</span>`:''}</div>
   <div class="feature-row">${feats.map(f=>`<span class="feature">${esc(String(f).replaceAll('-',' '))}</span>`).join('')}</div>
   <div class="card-actions"><a class="action-btn primary" href="${esc(item.url)}" target="_blank" rel="noopener">${icon('link')}Открыть</a>
    ${wa?`<a class="round-btn" href="${esc(wa)}" target="_blank" rel="noopener" title="WhatsApp">${icon('wa')}</a>`:item.contact?.email?`<a class="round-btn" href="${esc(emailLink(item))}" title="Написать email">@</a>`:`<button class="round-btn" data-copy="${esc(item.url)}" title="Скопировать ссылку">${icon('copy')}</button>`}
    <button class="round-btn pin-btn ${pos?.exact?'has-exact':''}" data-map-focus="${esc(item.id)}" type="button" title="${pos?.exact?'Показать точную точку на карте':'Показать район на карте'}">${icon('pin')}</button>
    <button class="round-btn compare ${cmp?'active':''}" data-compare="${esc(item.id)}" title="Сравнить">VS</button>
    <button class="round-btn fav ${fav?'active':''}" data-fav="${esc(item.id)}" title="В избранное">${icon('star')}</button>
   </div></div></article>`;
}
function renderCards(){
 const xs=state.filtered.slice(0,state.visibleCount);
 $('#cardsGrid').innerHTML=xs.map((item,i)=>cardHtml(item,i)).join('');
 const more=state.filtered.length-state.visibleCount;
 const btn=$('#loadMore');if(btn){btn.classList.toggle('hidden',more<=0);btn.textContent=more>0?`Показать ещё · осталось ${fmtInt(more)}`:'Показано всё';}
 $('#resultHint').textContent=`Показано ${fmtInt(Math.min(state.visibleCount,state.filtered.length))} из ${fmtInt(state.filtered.length)}. Сначала — самые сильные совпадения по цене, фото, контактам и локации.`;
}
function renderCompare(){
 const xs=[...state.compare].map(id=>state.listings.find(x=>x.id===id)).filter(Boolean).slice(0,3);$('#compareCount').textContent=`${xs.length}/3`;
 $('#compareGrid').innerHTML=xs.length?xs.map(x=>`<article class="compare-card"><h3>${esc(x.title)}</h3><div class="compare-stat"><span>Цена</span><b>${esc(priceLabel(x))}</b></div><div class="compare-stat"><span>Мес. экв.</span><b>${esc(monthlyLabel(x))}</b></div><div class="compare-stat"><span>Район</span><b>${esc(displayArea(x))}</b></div><div class="compare-stat"><span>Спальни</span><b>${x.bedrooms||'—'}</b></div><div class="compare-stat"><span>Фото</span><b>${x.images?.length||0}</b></div><div class="compare-stat"><span>Score</span><b>${fmtInt(x.radarScore||0)}</b></div><a class="action-btn primary" href="${esc(x.url)}" target="_blank" rel="noopener">Открыть источник</a></article>`).join(''):'<div class="compare-placeholder">Нажми «VS» на карточке — здесь появится боевая таблица до трёх вариантов.</div>';
}
function renderStatus(){
 const xs=state.listings;const monthly=xs.filter(x=>x.price?.period==='month').length;const nightly=xs.filter(x=>x.price?.period==='night'||x.kind==='hotel'||x.kind==='guesthouse').length;const photos=xs.reduce((s,x)=>s+(x.images?.length||0),0);const contacts=xs.filter(hasDirectContact).length;
 $('#mTotal').textContent=fmtInt(xs.length);$('#mMonthly').textContent=fmtInt(monthly);$('#mNightly').textContent=fmtInt(nightly);$('#mPhotos').textContent=fmtInt(photos);$('#contactCount').textContent=fmtInt(contacts);$('#lastUpdated').textContent=relTime(state.status?.generatedAt);$('#liveChip span:last-child').textContent=state.status?.generatedAt?`live · ${relTime(state.status.generatedAt)}`:'ожидание данных';
 $('#favCount').textContent=state.favorites.size;
 const src=state.status?.sources||[];$('#sourceGrid').innerHTML=src.length?src.map(s=>`<article class="source-card ${s.errors?.length?'bad':'ok'}"><strong>${esc(s.source)}</strong><b>${fmtInt(s.count)}</b><span>${s.errors?.length?esc(s.errors[0]?.message||'ошибка обхода'):'источник отвечает, карточки свежие'}</span></article>`).join(''):'<div class="compare-placeholder">Источники появятся после первого обхода.</div>';
}
const lightbox={open:false,id:null,index:0,zoomed:false};
function keepThumbVisible(strip,btn){
 if(!strip||!btn)return;
 const pad=18;
 const left=btn.offsetLeft;
 const right=left+btn.offsetWidth;
 const viewLeft=strip.scrollLeft;
 const viewRight=viewLeft+strip.clientWidth;
 if(left<viewLeft+pad){
  strip.scrollTo({left:Math.max(0,left-pad),behavior:'smooth'});
 }else if(right>viewRight-pad){
  strip.scrollTo({left:right-strip.clientWidth+pad,behavior:'smooth'});
 }
}
function bindHorizontalWheel(el){
 if(!el||el.dataset.wheelBound)return;
 el.dataset.wheelBound='1';
 el.addEventListener('wheel',e=>{
  if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&el.scrollWidth>el.clientWidth){
   e.preventDefault();
   el.scrollLeft+=e.deltaY;
  }
 },{passive:false});
}
function updateDrawerPhoto(id,idx,{fromThumbClick=false}={}){
 const item=state.listings.find(x=>x.id===id);if(!item)return;
 const images=item.images?.length?item.images:[placeholder()];
 const safe=((idx%images.length)+images.length)%images.length;
 state.imageIndex.set(id,safe);
 const mainImg=$('#drawerMainImg');
 if(mainImg){mainImg.src=imageSrc(images[safe]);mainImg.dataset.idx=String(safe);}
 const counter=$('#drawerPhotoCounter');
 if(counter)counter.textContent=`${safe+1} / ${images.length}`;
 const strip=$('#drawerThumbStrip');
 let activeBtn=null;
 $$('#drawerContent [data-thumb]').forEach((b,i)=>{
  const active=i===safe;
  b.classList.toggle('active',active);
  if(active)activeBtn=b;
 });
 if(activeBtn&&strip)keepThumbVisible(strip,activeBtn);
 if(images.length>1){
  const n1=new Image();n1.src=imageSrc(images[(safe+1)%images.length]);
  const n2=new Image();n2.src=imageSrc(images[(safe-1+images.length)%images.length]);
 }
}
function setLightboxZoom(on){
 lightbox.zoomed=!!on;
 const wrap=$('#lbImgWrap'),btn=$('#lbZoomBtn');
 if(wrap)wrap.classList.toggle('zoomed',lightbox.zoomed);
 if(btn){btn.textContent=lightbox.zoomed?'2×':'1×';btn.classList.toggle('active',lightbox.zoomed);}
}
function renderLightbox(){
 if(!lightbox.open)return;
 const item=state.listings.find(x=>x.id===lightbox.id);if(!item){closeLightbox();return}
 const images=item.images?.length?item.images:[placeholder()];
 const safe=((lightbox.index%images.length)+images.length)%images.length;
 lightbox.index=safe;
 state.imageIndex.set(item.id,safe);
 if(state.currentId===item.id&&$('#detailDrawer')?.classList.contains('open'))updateDrawerPhoto(item.id,safe);
 const img=$('#lbImg');
 if(img){img.src=imageSrc(images[safe]);img.alt=item.title;img.onerror=()=>{img.src=placeholder()};}
 const titleEl=$('#lbTitle');if(titleEl)titleEl.textContent=`${item.title} · ${displayArea(item)}`;
 const cntEl=$('#lbCounter');if(cntEl)cntEl.textContent=`${safe+1} / ${images.length}`;
 const many=images.length>1;
 $('#lbPrevBtn')?.classList.toggle('hidden',!many);
 $('#lbNextBtn')?.classList.toggle('hidden',!many);
 const strip=$('#lbThumbs');
 if(strip){
  strip.classList.toggle('hidden',!many);
  bindHorizontalWheel(strip);
  if(strip.dataset.lid!==item.id){
   strip.dataset.lid=item.id;
   strip.innerHTML=images.map((src,i)=>`<button type="button" data-lb-thumb="${i}" class="${i===safe?'active':''}"><img src="${esc(imageSrc(src))}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`).join('');
  }else{
   $$('[data-lb-thumb]',strip).forEach((b,i)=>b.classList.toggle('active',i===safe));
  }
  const activeBtn=$(`[data-lb-thumb="${safe}"]`,strip);
  keepThumbVisible(strip,activeBtn);
 }
 // Preload neighbors for instant switching
 if(many){
  const nextImg=new Image();nextImg.src=imageSrc(images[(safe+1)%images.length]);
  const prevImg=new Image();prevImg.src=imageSrc(images[(safe-1+images.length)%images.length]);
 }
}
function openLightbox(id,idx){
 const item=state.listings.find(x=>x.id===id);if(!item)return;
 lightbox.open=true;lightbox.id=id;
 lightbox.index=idx!=null?idx:(state.imageIndex.get(id)||0);
 setLightboxZoom(false);
 const el=$('#photoLightbox');
 if(el){el.classList.add('open');el.setAttribute('aria-hidden','false');}
 document.body.classList.add('lb-open');
 renderLightbox();
}
function closeLightbox(){
 if(!lightbox.open)return;
 lightbox.open=false;setLightboxZoom(false);
 const el=$('#photoLightbox');
 if(el){el.classList.remove('open');el.setAttribute('aria-hidden','true');}
 document.body.classList.remove('lb-open');
}
function stepLightbox(delta){
 if(!lightbox.open)return;
 setLightboxZoom(false);
 lightbox.index+=delta;
 renderLightbox();
}
function openDrawer(id){
 const item=state.listings.find(x=>x.id===id);if(!item)return;state.currentId=id;const images=item.images?.length?item.images:[placeholder()];const idx=state.imageIndex.get(id)||0;const wa=contactLink(item);
 const pos=window.BaliRadarMap?.resolveCoords(item);
 const gmapsUrl=pos?.exact?`https://www.google.com/maps/search/?api=1&query=${pos.lat.toFixed(6)},${pos.lng.toFixed(6)}`:`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${item.title} ${displayArea(item)} Bali`)}`;
 $('#drawerContent').innerHTML=`<div class="drawer-hero">
   <img id="drawerMainImg" src="${esc(imageSrc(images[idx]||images[0]))}" alt="${esc(item.title)}" data-lightbox-open="${esc(item.id)}" data-idx="${idx}" referrerpolicy="no-referrer" onerror="this.src='${placeholder()}'">
   ${images.length>1?`<button class="drawer-nav drawer-prev" type="button" data-drawer-prev aria-label="Предыдущее фото">&#8249;</button><button class="drawer-nav drawer-next" type="button" data-drawer-next aria-label="Следующее фото">&#8250;</button>`:''}
   <span class="drawer-photo-counter" id="drawerPhotoCounter">${idx+1} / ${images.length}</span>
   <button class="drawer-expand-btn" type="button" data-lightbox-open="${esc(item.id)}" title="Открыть фото на весь экран">${icon('expand')}<span>На весь экран</span></button>
  </div>
  ${images.length>1?`<div class="thumb-bar"><button class="thumb-scroll-btn" type="button" data-strip-scroll="-1" aria-label="Прокрутить превью влево">&#8249;</button><div class="thumb-strip" id="drawerThumbStrip">${images.map((src,i)=>`<button class="${i===idx?'active':''}" data-thumb="${i}" type="button"><img src="${esc(imageSrc(src))}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`).join('')}</div><button class="thumb-scroll-btn" type="button" data-strip-scroll="1" aria-label="Прокрутить превью вправо">&#8250;</button></div>`:''}
  <h2 class="drawer-title">${esc(item.title)}</h2><div class="drawer-meta"><span>${esc(item.sourceName)}</span><span>${esc(displayArea(item))}</span><span>${item.bedrooms||'—'} спален</span><span>${item.bathrooms||'—'} ванн</span><span>${esc(kindLabel(item))}</span></div>
  <div class="drawer-price"><div><small>Цена источника</small><strong>${esc(priceLabel(item))}</strong></div><div><small>Месячный эквивалент</small><strong>${esc(monthlyLabel(item))}</strong></div></div>
  <div class="drawer-actions"><a class="action-btn primary" href="${esc(item.url)}" target="_blank" rel="noopener">${icon('link')}Открыть листинг</a>${wa?`<a class="action-btn primary" href="${esc(wa)}" target="_blank" rel="noopener">${icon('wa')}WhatsApp</a>`:item.contact?.email?`<a class="action-btn primary" href="${esc(emailLink(item))}">${icon('copy')}Email агенту</a>`:`<button class="action-btn" data-copy="${esc(item.url)}">${icon('copy')}Скопировать ссылку</button>`}<button class="round-btn" data-dismiss="${esc(item.id)}" title="Скрыть">${icon('eye-off')}</button></div>
  <div class="drawer-map-row"><button class="action-btn" type="button" data-drawer-map="${esc(item.id)}">${icon('pin')}Показать на карте</button><a class="action-btn" href="${esc(gmapsUrl)}" target="_blank" rel="noopener">${icon('map')}Google Maps</a></div>
  <div class="drawer-section"><h3>Факты</h3><div class="fact-grid"><div class="fact">Агентство / контакт<b>${esc(item.agency||item.contact?.email||item.contact?.website||'через источник')}</b></div><div class="fact">Доступность<b>${esc(item.availableFrom||item.minimumStay||'уточнять')}</b></div><div class="fact">Координаты<b>${pos?.exact?`${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)} (GPS)`:`~ район ${esc(displayArea(item))}`}</b></div><div class="fact">Обновлено<b>${esc(relTime(item.lastSeenAt||item.collectedAt))}</b></div></div></div>
  ${item.priceVariants?.length?`<div class="drawer-section"><h3>Цены у разных источников</h3><div class="fact-grid">${item.priceVariants.map(v=>`<div class="fact">${esc(v.source)}<b>${esc(fmtMoney(v.amount,v.currency))}${periodLabel[v.period]||''} · ${esc(monthlyLabel({monthlyIdr:v.monthlyIdr}))}</b></div>`).join('')}</div></div>`:''}
  <div class="drawer-section"><h3>Описание</h3><p class="drawer-desc">${esc((item.description||'Описание забирается из источника при следующем детальном обходе. Откройте листинг для полной информации.').slice(0,1800))}</p></div>`;
 $('#detailDrawer').classList.add('open');$('#detailDrawer').setAttribute('aria-hidden','false');history.replaceState(null,'',`#${id}`);
 const strip=$('#drawerThumbStrip');
 bindHorizontalWheel(strip);
 if(strip){const curBtn=$(`[data-thumb="${idx}"]`,strip);if(curBtn)keepThumbVisible(strip,curBtn);}
 $$('#drawerContent [data-strip-scroll]').forEach(b=>b.onclick=()=>{if(strip)strip.scrollBy({left:Number(b.dataset.stripScroll)*280,behavior:'smooth'})});
 $$('#drawerContent [data-thumb]').forEach(b=>b.onclick=()=>updateDrawerPhoto(id,Number(b.dataset.thumb),{fromThumbClick:true}));
 $('#drawerContent [data-drawer-prev]')?.addEventListener('click',e=>{e.stopPropagation();updateDrawerPhoto(id,(state.imageIndex.get(id)||0)-1)});
 $('#drawerContent [data-drawer-next]')?.addEventListener('click',e=>{e.stopPropagation();updateDrawerPhoto(id,(state.imageIndex.get(id)||0)+1)});
 const dis=$('#drawerContent [data-dismiss]');if(dis)dis.onclick=()=>{state.dismissed.add(id);store.set('bvr:dismissed',[...state.dismissed]);closeDrawer();toast('Вариант скрыт из выдачи');apply()};
 const cp=$('#drawerContent [data-copy]');if(cp)cp.onclick=()=>copyText(cp.dataset.copy);
 const dmap=$('#drawerContent [data-drawer-map]');if(dmap)dmap.onclick=()=>{closeDrawer();focusOnMap(id)};
}
function closeDrawer(){$('#detailDrawer').classList.remove('open');$('#detailDrawer').setAttribute('aria-hidden','true');history.replaceState(null,'','#inventory')}
function favoritesShareText(){
 const xs=[...state.favorites].map(id=>state.listings.find(x=>x.id===id)).filter(Boolean);
 if(!xs.length)return'';
 return`Шортлист Bali Villa Radar:\n\n${xs.map((x,i)=>`${i+1}. ${x.title}\n${kindLabel(x)} · ${priceLabel(x)} · экв. ${monthlyLabel(x)} · ${displayArea(x)} · спален: ${x.bedrooms||'—'} · score ${fmtInt(x.radarScore||0)}\n${x.url}`).join('\n\n')}`;
}
async function copyFavorites(){
 const text=favoritesShareText();
 if(!text){toast('Сначала отметь хотя бы один вариант звёздочкой');return}
 await navigator.clipboard?.writeText(text);
 toast('Шортлист скопирован — можно кидать в чат');
}
function copyText(text){navigator.clipboard?.writeText(text||'');toast('Контакт скопирован')}
function toast(text){const t=$('#toast');t.textContent=text;t.classList.add('show');clearTimeout(t._x);t._x=setTimeout(()=>t.classList.remove('show'),2200)}
function toggleFav(id){
 state.favorites.has(id)?state.favorites.delete(id):state.favorites.add(id);
 store.set('bvr:favorites',[...state.favorites]);
 if(state.favorites.has(id))syncFavSnapshots();
 if(state.onlyFavorites)apply();else{renderCards();renderStatus();mapCtrl?.render()}
}
function toggleCompare(id){
 if(state.compare.has(id))state.compare.delete(id);
 else{if(state.compare.size>=3){toast('В сравнении максимум 3 варианта');return}state.compare.add(id)}
 store.set('bvr:compare',[...state.compare]);
 renderCards();renderCompare();mapCtrl?.render();
}
function focusOnMap(id){
 if(state.viewMode==='grid')setViewMode('split');
 $('#mapStage')?.scrollIntoView({behavior:'smooth',block:'nearest'});
 setTimeout(()=>mapCtrl?.focusListing(id,{openPreview:true}),120);
}
function initMap(){
 const stage=$('#mapStage');
 if(!stage||!window.BaliRadarMap)return;
 mapCtrl=window.BaliRadarMap.createMapController({
  getAllListings:()=>state.listings,
  getFilteredListings:()=>state.filtered,
  getState:()=>state,
  isFav:id=>state.favorites.has(id),
  isCompare:id=>state.compare.has(id),
  formatPriceFull:priceLabel,
  formatMonthly:monthlyLabel,
  displayArea,
  imageSrc,
  imgFor,
  contactLink,
  emailLink,
  onFiltersChanged:()=>{apply()},
  onSelectListing:(id,{scrollCard}={})=>{state.selectedMapId=id;syncSelectedCardClass(scrollCard)},
  onOpenDrawer:id=>openDrawer(id),
  onToggleFav:toggleFav,
  onToggleCompare:toggleCompare,
  onDismiss:id=>{state.dismissed.add(id);store.set('bvr:dismissed',[...state.dismissed]);toast('Вариант скрыт из выдачи');apply()},
  onToggleFavoritesOnly:()=>{state.onlyFavorites=!state.onlyFavorites;$('#onlyFavorites').classList.toggle('active',state.onlyFavorites);apply({fitMap:true})},
  onToast:toast,
 });
 mapCtrl.init(stage);
 setViewMode(state.viewMode);
}
function bind(){
 $('#searchInput').addEventListener('input',e=>{state.query=e.target.value;apply()});$('#sortSelect').addEventListener('change',e=>{state.sort=e.target.value;apply()});
 $$('.segmented button').forEach(b=>b.onclick=()=>{$$('.segmented button').forEach(x=>x.classList.remove('active'));b.classList.add('active');state.stay=b.dataset.stay||'all';state.kind=b.dataset.kind||null;if(state.kind)state.stay='all';apply({fitMap:true})});
 $$('.view-switcher [data-view-mode]').forEach(b=>b.onclick=()=>setViewMode(b.dataset.viewMode));
 $('#openMapHeroBtn')?.addEventListener('click',()=>{if(state.viewMode==='grid')setViewMode('split',{scroll:true});else{$('#resultsSection')?.scrollIntoView({behavior:'smooth',block:'start'});mapCtrl?.invalidate()}});
 $('#navMapLink')?.addEventListener('click',()=>{if(state.viewMode==='grid')setViewMode('split');else mapCtrl?.invalidate()});
 $('#budgetRange').addEventListener('input',e=>{state.budget=Number(e.target.value);$('#budgetOut').textContent=state.budget>=500?'∞':`${state.budget} млн`;apply()});
 const toggles=[['onlyPhotos','onlyPhotos'],['onlyContacts','onlyContacts'],['onlyAvailable','onlyAvailable'],['onlyFavorites','onlyFavorites'],['hideDismissed','hideDismissed']];toggles.forEach(([id,key])=>$('#'+id).onclick=e=>{state[key]=!state[key];e.currentTarget.classList.toggle('active',state[key]);apply({fitMap:key==='onlyFavorites'})});
 const reset=()=>{state.query='';state.areas.clear();state.beds.clear();state.budget=500;state.stay='all';state.kind=null;state.onlyContacts=false;state.onlyFavorites=false;state.onlyPhotos=true;state.onlyAvailable=false;state.hideDismissed=true;state.selectedMapId=null;if(state.sort==='distance'){state.sort='radar';$('#sortSelect').value='radar'}$('#searchInput').value='';$('#budgetRange').value=500;$('#budgetOut').textContent='∞';$('#onlyPhotos').classList.add('active');$('#onlyContacts').classList.remove('active');$('#onlyAvailable').classList.remove('active');$('#onlyFavorites').classList.remove('active');$('#hideDismissed').classList.add('active');$$('.segmented button').forEach((x,i)=>x.classList.toggle('active',i===0));mapCtrl?.resetMapFilters(true);buildAreaChips();buildBedChips();apply({fitMap:true})};$('#resetFilters').onclick=reset;$('#emptyReset').onclick=reset;
 $('#presetBukit3br')?.addEventListener('click',()=>{
  state.query='';state.stay='all';state.kind=null;
  state.areas=new Set(['Uluwatu','Pecatu','Ungasan','Bingin','Balangan','Jimbaran','Nusa Dua']);
  state.beds=new Set(['3']);
  state.budget=40;
  state.onlyPhotos=true;state.onlyContacts=false;state.onlyFavorites=false;state.onlyAvailable=true;state.hideDismissed=true;
  $('#searchInput').value='';$('#budgetRange').value=40;$('#budgetOut').textContent='40 млн';
  $('#onlyPhotos').classList.add('active');$('#onlyContacts').classList.remove('active');$('#onlyAvailable').classList.add('active');$('#onlyFavorites').classList.remove('active');$('#hideDismissed').classList.add('active');
  $$('.segmented button').forEach((x,i)=>x.classList.toggle('active',i===0));
  mapCtrl?.resetMapFilters(true);
  buildAreaChips();buildBedChips();
  apply();
  mapCtrl?.jumpToZone('bukit');
  toast('Пресет: Букит · 3 спальни · до 40 млн · свободно сейчас');
 });
 $('#loadMore').onclick=()=>{state.visibleCount+=36;renderCards()};
 $('#refreshBtn').onclick=()=>loadData(true);$('#shortlistBtn').onclick=()=>{state.onlyFavorites=true;$('#onlyFavorites').classList.add('active');apply({fitMap:true});$('#inventory').scrollIntoView({behavior:'smooth'})};
 $('#shareFavoritesBtn').onclick=copyFavorites;
 let lastHoverCard=null;
 $('#cardsGrid')?.addEventListener('mouseover',e=>{
  const card=e.target.closest('.villa-card');const id=card?.dataset.id||null;
  if(id!==lastHoverCard){lastHoverCard=id;mapCtrl?.highlightCard(id)}
 });
 $('#cardsGrid')?.addEventListener('mouseleave',()=>{if(lastHoverCard){lastHoverCard=null;mapCtrl?.highlightCard(null)}});
 document.body.addEventListener('click',e=>{
  const lbOpen=e.target.closest('[data-lightbox-open]');if(lbOpen){e.stopPropagation();openLightbox(lbOpen.dataset.lightboxOpen);return}
  const clearMap=e.target.closest('[data-clear-map-filter]');if(clearMap){mapCtrl?.clearSingleMapFilter(clearMap.dataset.clearMapFilter);return}
  const mapFocus=e.target.closest('[data-map-focus]');if(mapFocus){focusOnMap(mapFocus.dataset.mapFocus);return}
  const fav=e.target.closest('[data-fav]');if(fav){toggleFav(fav.dataset.fav);return}
  const cmp=e.target.closest('[data-compare]');if(cmp){toggleCompare(cmp.dataset.compare);return}
  const cp=e.target.closest('[data-copy]');if(cp){copyText(cp.dataset.copy);return}
  const prev=e.target.closest('[data-prev]'),next=e.target.closest('[data-next]');if(prev||next){const card=e.target.closest('.villa-card');const item=state.listings.find(x=>x.id===card?.dataset.id);if(item){const len=item.images.length;const cur=state.imageIndex.get(item.id)||0;state.imageIndex.set(item.id,(cur+(next?1:-1)+len)%len);renderCards()}return}
  const open=e.target.closest('[data-open]');if(open){openDrawer(open.dataset.open);return}
  if(e.target.closest('[data-close-drawer]'))closeDrawer();
 });
 $('#lbCloseBtn')?.addEventListener('click',closeLightbox);
 $('#lbPrevBtn')?.addEventListener('click',()=>stepLightbox(-1));
 $('#lbNextBtn')?.addEventListener('click',()=>stepLightbox(1));
 $('#lbZoomBtn')?.addEventListener('click',()=>setLightboxZoom(!lightbox.zoomed));
 $('#lbImg')?.addEventListener('click',e=>{e.stopPropagation();setLightboxZoom(!lightbox.zoomed)});
 $('#lbStage')?.addEventListener('click',e=>{if(e.target===$('#lbStage')||e.target===$('#lbImgWrap'))closeLightbox()});
 $('#lbThumbs')?.addEventListener('click',e=>{
  const btn=e.target.closest('[data-lb-thumb]');
  if(btn){setLightboxZoom(false);lightbox.index=Number(btn.dataset.lbThumb);renderLightbox()}
 });
 let lbTouchX=0;
 $('#lbStage')?.addEventListener('touchstart',e=>{lbTouchX=e.touches[0]?.clientX||0},{passive:true});
 $('#lbStage')?.addEventListener('touchend',e=>{
  const dx=(e.changedTouches[0]?.clientX||0)-lbTouchX;
  if(Math.abs(dx)>45)stepLightbox(dx<0?1:-1);
 },{passive:true});
 document.addEventListener('keydown',e=>{
  if(lightbox.open){
   if(e.key==='Escape')closeLightbox();
   else if(e.key==='ArrowLeft'){e.preventDefault();stepLightbox(-1)}
   else if(e.key==='ArrowRight'){e.preventDefault();stepLightbox(1)}
   else if(e.key==='+'||e.key==='='){setLightboxZoom(true)}
   else if(e.key==='-'||e.key==='0'){setLightboxZoom(false)}
   return;
  }
  const drawerOpen=$('#detailDrawer')?.classList.contains('open');
  if(drawerOpen&&state.currentId){
   if(e.key==='ArrowLeft'){e.preventDefault();updateDrawerPhoto(state.currentId,(state.imageIndex.get(state.currentId)||0)-1);return}
   if(e.key==='ArrowRight'){e.preventDefault();updateDrawerPhoto(state.currentId,(state.imageIndex.get(state.currentId)||0)+1);return}
  }
  if(e.key==='Escape'){
   if(drawerOpen)closeDrawer();
   else mapCtrl?.handleEscape();
  }
 });
 window.addEventListener('resize',()=>mapCtrl?.invalidate());
 document.body.addEventListener('error',e=>{
  const img=e.target;if(!(img instanceof HTMLImageElement)||!img.dataset.lid)return;
  if(img.dataset.fallback)return;
  const item=state.listings.find(x=>x.id===img.dataset.lid);const images=item?.images||[];
  const next=Number(img.dataset.idx||0)+1;
  if(next<images.length){img.dataset.idx=next;state.imageIndex.set(item.id,next);img.src=imageSrc(images[next]);}
  else{img.dataset.fallback='1';img.src=placeholder();}
 },true);
 document.addEventListener('mousemove',e=>{const g=$('.cursor-glow');if(g){g.style.left=e.clientX+'px';g.style.top=e.clientY+'px'}});
}
initMap();bind();loadData();setInterval(()=>loadData(),15*60*1000);
if(location.hash.length>2&&location.hash!=='#inventory'&&location.hash!=='#resultsSection'&&location.hash!=='#compareDock'&&location.hash!=='#sources'&&location.hash!=='#top'){setTimeout(()=>openDrawer(decodeURIComponent(location.hash.slice(1))),500)}
