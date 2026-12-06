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
const imageProxyHosts=new Set(['d2m45uogmhoov.cloudfront.net','bali-home-immo.com','balicoconutliving.com','a0.muscache.com','www.balihotelsassociation.com','www.balifamilyvillas.com','cf-img.villa-finder.com','www.baliluxuryvillas.com','cf.bstatic.com']);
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
 get(k,f){try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}},set(k,v){localStorage.setItem(k,JSON.stringify(v))}
};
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
 if(raw.includes('bingin'))return'Bingin';if(raw.includes('ungasan')||raw.includes('melasti'))return'Ungasan';if(raw.includes('jimbaran'))return'Jimbaran';
 if(raw.includes('balangan'))return'Balangan';if(raw.includes('pecatu'))return'Pecatu';if(raw.includes('nusa dua'))return'Nusa Dua';
 if(raw.includes('sanur'))return'Sanur';if(raw.includes('nusa penida'))return'Nusa Penida';if(raw.includes('nusa lembongan'))return'Nusa Lembongan';
 if(raw.includes('ubud'))return'Ubud';if(raw.includes('canggu'))return'Canggu';if(raw.includes('seminyak'))return'Seminyak';if(raw.includes('legian'))return'Legian';
 if(raw.includes('amed'))return'Amed';if(raw.includes('lovina'))return'Lovina';if(raw.includes('sidemen'))return'Sidemen';if(raw.includes('munduk'))return'Munduk';if(raw.includes('kintamani'))return'Kintamani';
 if(raw.includes('kuta'))return'Kuta';if(raw.includes('denpasar'))return'Denpasar';
 if(raw.includes('padang')||raw.includes('nyang')||raw.includes('uluwatu'))return'Uluwatu';
 return normalizeArea(item);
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
  if(state.budget<500&&item.monthlyIdr&&item.monthlyIdr>state.budget*1_000_000)return false;
  if(state.onlyPhotos&&!(item.images||[]).length)return false;
  if(state.onlyContacts&&!hasContact(item))return false;
  if(state.onlyAvailable&&!String(item.availableFrom||'').toLowerCase().includes('now'))return false;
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
function cardHtml(item){
 const fav=state.favorites.has(item.id),cmp=state.compare.has(item.id);const wa=contactLink(item);const feats=featureList(item);
 const pos=window.BaliRadarMap?.resolveCoords(item);const dist=mapCtrl?.getDistanceFromPin(item);const sel=state.selectedMapId===item.id;
 return`<article class="villa-card ${sel?'map-selected':''}" data-id="${esc(item.id)}">
  <div class="card-media" data-open="${esc(item.id)}"><img src="${esc(imageSrc(imgFor(item)))}" alt="${esc(item.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-lid="${esc(item.id)}" data-idx="${state.imageIndex.get(item.id)||0}"><div class="media-shade"></div>
   <span class="source-badge">${esc(item.sourceName||item.source)}${item.stale?' · cache':''}</span><span class="score-badge">${fmtInt(item.radarScore||0)}</span>
   ${dist!=null?`<span class="card-dist-badge">${dist<1?`${Math.round(dist*1000)} м`:`${dist.toFixed(1)} км`}</span>`:pos?.exact?`<span class="card-gps-chip">● GPS</span>`:''}
   <span class="photo-count">${icon('photo')} ${item.images?.length||0}</span>
   ${item.images?.length>1?`<div class="gallery-arrows"><button data-prev type="button">‹</button><button data-next type="button">›</button></div>`:''}
  </div>
  <div class="card-body"><div class="price-line"><div class="price-main">${esc(priceLabel(item))}<small>${esc(monthlyLabel(item))}</small></div><div class="price-alt">${item.priceVariants?.length?`${item.priceVariants.length} цены у источников`:item.minimumStay?esc(item.minimumStay):item.priceNote?esc(item.priceNote.split(',')[0]):''}</div></div>
   <h3 class="villa-title" data-open="${esc(item.id)}">${esc(item.title)}</h3>
   <div class="meta-line"><span>${icon('pin')}${esc(displayArea(item))}</span><span>${icon('bed')}${item.bedrooms?`${item.bedrooms} сп.`:'спальни —'}</span><span>${icon('bath')}${item.bathrooms?`${item.bathrooms} ванн.`:'ванны —'}</span></div>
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
 $('#cardsGrid').innerHTML=xs.map(cardHtml).join('');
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
function openDrawer(id){
 const item=state.listings.find(x=>x.id===id);if(!item)return;state.currentId=id;const images=item.images?.length?item.images:[placeholder()];const idx=state.imageIndex.get(id)||0;const wa=contactLink(item);
 const pos=window.BaliRadarMap?.resolveCoords(item);
 const gmapsUrl=pos?.exact?`https://www.google.com/maps/search/?api=1&query=${pos.lat.toFixed(6)},${pos.lng.toFixed(6)}`:`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${item.title} ${displayArea(item)} Bali`)}`;
 $('#drawerContent').innerHTML=`<div class="drawer-hero"><img id="drawerMainImg" src="${esc(imageSrc(images[idx]||images[0]))}" alt="${esc(item.title)}" onerror="this.src='${placeholder()}'"></div>
  <h2 class="drawer-title">${esc(item.title)}</h2><div class="drawer-meta"><span>${esc(item.sourceName)}</span><span>${esc(displayArea(item))}</span><span>${item.bedrooms||'—'} спален</span><span>${item.bathrooms||'—'} ванн</span><span>${esc(kindLabel(item))}</span></div>
  ${images.length>1?`<div class="thumb-strip">${images.slice(0,14).map((src,i)=>`<button class="${i===idx?'active':''}" data-thumb="${i}" type="button"><img src="${esc(imageSrc(src))}" loading="lazy"></button>`).join('')}</div>`:''}
  <div class="drawer-price"><div><small>Цена источника</small><strong>${esc(priceLabel(item))}</strong></div><div><small>Месячный эквивалент</small><strong>${esc(monthlyLabel(item))}</strong></div></div>
  <div class="drawer-actions"><a class="action-btn primary" href="${esc(item.url)}" target="_blank" rel="noopener">${icon('link')}Открыть листинг</a>${wa?`<a class="action-btn primary" href="${esc(wa)}" target="_blank" rel="noopener">${icon('wa')}WhatsApp</a>`:item.contact?.email?`<a class="action-btn primary" href="${esc(emailLink(item))}">${icon('copy')}Email агенту</a>`:`<button class="action-btn" data-copy="${esc(item.url)}">${icon('copy')}Скопировать ссылку</button>`}<button class="round-btn" data-dismiss="${esc(item.id)}" title="Скрыть">${icon('eye-off')}</button></div>
  <div class="drawer-map-row"><button class="action-btn" type="button" data-drawer-map="${esc(item.id)}">${icon('pin')}Показать на карте</button><a class="action-btn" href="${esc(gmapsUrl)}" target="_blank" rel="noopener">${icon('map')}Google Maps</a></div>
  <div class="drawer-section"><h3>Факты</h3><div class="fact-grid"><div class="fact">Агентство / контакт<b>${esc(item.agency||item.contact?.email||item.contact?.website||'через источник')}</b></div><div class="fact">Доступность<b>${esc(item.availableFrom||item.minimumStay||'уточнять')}</b></div><div class="fact">Координаты<b>${pos?.exact?`${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)} (GPS)`:`~ район ${esc(displayArea(item))}`}</b></div><div class="fact">Обновлено<b>${esc(relTime(item.lastSeenAt||item.collectedAt))}</b></div></div></div>
  ${item.priceVariants?.length?`<div class="drawer-section"><h3>Цены у разных источников</h3><div class="fact-grid">${item.priceVariants.map(v=>`<div class="fact">${esc(v.source)}<b>${esc(fmtMoney(v.amount,v.currency))}${periodLabel[v.period]||''} · ${esc(monthlyLabel({monthlyIdr:v.monthlyIdr}))}</b></div>`).join('')}</div></div>`:''}
  <div class="drawer-section"><h3>Описание</h3><p class="drawer-desc">${esc((item.description||'Описание забирается из источника при следующем детальном обходе. Откройте листинг для полной информации.').slice(0,1800))}</p></div>`;
 $('#detailDrawer').classList.add('open');$('#detailDrawer').setAttribute('aria-hidden','false');history.replaceState(null,'',`#${id}`);
 $$('#drawerContent [data-thumb]').forEach(b=>b.onclick=()=>{state.imageIndex.set(id,Number(b.dataset.thumb));openDrawer(id)});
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
  const clearMap=e.target.closest('[data-clear-map-filter]');if(clearMap){mapCtrl?.clearSingleMapFilter(clearMap.dataset.clearMapFilter);return}
  const mapFocus=e.target.closest('[data-map-focus]');if(mapFocus){focusOnMap(mapFocus.dataset.mapFocus);return}
  const fav=e.target.closest('[data-fav]');if(fav){toggleFav(fav.dataset.fav);return}
  const cmp=e.target.closest('[data-compare]');if(cmp){toggleCompare(cmp.dataset.compare);return}
  const cp=e.target.closest('[data-copy]');if(cp){copyText(cp.dataset.copy);return}
  const prev=e.target.closest('[data-prev]'),next=e.target.closest('[data-next]');if(prev||next){const card=e.target.closest('.villa-card');const item=state.listings.find(x=>x.id===card?.dataset.id);if(item){const len=item.images.length;const cur=state.imageIndex.get(item.id)||0;state.imageIndex.set(item.id,(cur+(next?1:-1)+len)%len);renderCards()}return}
  const open=e.target.closest('[data-open]');if(open){openDrawer(open.dataset.open);return}
  if(e.target.closest('[data-close-drawer]'))closeDrawer();
 });
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
   if($('#detailDrawer')?.classList.contains('open'))closeDrawer();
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
