(function(){
'use strict';
// AICH_DISCOVERY_SORT_V1
// AICH_SESSION_30D_V1
// AICH_SESSION_INTEGRATION_V1
const KEY='sb_publishable_GF2VPswgkkieqYs1SCj1Hg_Fmxz0dPj';
const API='/supa';
const CATEGORIES=['전체','AI 영상','AI 이미지','AI 글쓰기','AI 영화','AI 교육','AI 정책'];
// Storage may be disabled by an embedded browser or full. Keep this tab usable.
const transient = new Map();
const storage = {
  getItem(k) {
    if (transient.has(k)) return transient.get(k);
    try { return localStorage.getItem(k) } catch { return null }
  },
  setItem(k,v) {
    try { localStorage.setItem(k,v); transient.delete(k); return true }
    catch {
      transient.set(k,v);
      try { localStorage.removeItem(k) } catch {}
      return false;
    }
  },
  removeItem(k) {
    try { localStorage.removeItem(k); transient.delete(k) }
    catch { transient.set(k,null) }
  }
};
let contests=[],activeCategory='전체',currentUser=null,sortMode=storage.getItem('aich_sort')||'recommended';
// The legacy key mixed guest and account records. Never merge it into another account.
const guestKey='aich_saved_guest_v2';
function guestSaves(){
  try {
    const ids=JSON.parse(storage.getItem(guestKey)||'[]');
    return new Set(Array.isArray(ids)?ids.map(String):[]);
  } catch { return new Set() }
}
let saved=guestSaves(), savedRevision=0, savedSyncFailed=false, savedLoading=false;
function switchSaves(account){
  savedRevision++;
  savedSyncFailed=false;
  savedLoading=Boolean(account);
  pendingSaves.clear();
  saved=account?new Set():guestSaves();
}
let visibleCount=24,loadState='loading',activeDetail=null,lastFocus=null,toastTimer;
let viewMode=storage.getItem('aich_view')==='list'?'list':'grid';
const pendingSaves=new Set();
// Calendar keys must be YYYY-MM-DD regardless of WebView locale data.
const KST_OFFSET_MS=9*60*60*1000;
const deadlineKeyCache=new Map();let todayMinute=-1,todayValue='';
function kstToday(){const minute=Math.floor(Date.now()/60000);if(minute!==todayMinute){todayMinute=minute;todayValue=kstDate()}return todayValue}
const ICONS={"search":"<circle cx=\"10.5\" cy=\"10.5\" r=\"6.5\"/><path d=\"m16 16 4.5 4.5\"/>","arrow":"<path d=\"M5 12h14m-5-5 5 5-5 5\"/>","bookmark":"<path d=\"M6 4h12v17l-6-4-6 4z\"/>","grid":"<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/>","home":"<path d=\"m3 10 9-7 9 7v10H3zM9 20v-7h6v7\"/>","user":"<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21v-2a8 8 0 0 1 16 0v2\"/>","clock":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/>","globe":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><ellipse cx=\"12\" cy=\"12\" rx=\"4\" ry=\"9\"/><path d=\"M3 12h18\"/>","list":"<path d=\"M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1\"/>","check":"<path d=\"m5 12 4 4L19 6\"/>","close":"<path d=\"m6 6 12 12M6 18 18 6\"/>","spark":"<path d=\"m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z\"/>"};
function icon(name){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[name]+'</svg>'}
function safeUrl(value){try{const u=new URL(String(value||''));return /^https?:$/.test(u.protocol)?u.href:''}catch(_){return ''}}
function applicationLink(value){
  const raw=String(value||'').trim();
  if(/^mailto:[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(raw))return raw;
  return safeUrl(raw);
}
function toast(message){clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').classList.add('show');toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3500)}
function empty(title,description,action=''){return '<div class="empty">'+icon('search')+'<b>'+esc(title)+'</b><span>'+esc(description)+'</span>'+action+'</div>'}
function resetFilters(){activeCategory='전체';$('#q').value='';$('#aiFilter').value='all';$('#scopeFilter').value='all';$('#statusFilter').value='open';visibleCount=24;render()}
function searchFromHome(term){
  const q=term.trim();
  activeCategory='전체';
  $('#q').value=q;
  $('#aiFilter').value=$('#scopeFilter').value='all';
  $('#statusFilter').value='open';
  go('explore');
  $('#q').focus();
}
function setView(mode){viewMode=mode;storage.setItem('aich_view',mode);$('#all').classList.toggle('listView',mode==='list');for(const type of ['grid','list']){const b=$('#'+type+'View');b.classList.toggle('on',mode===type);b.setAttribute('aria-pressed',String(mode===type))}}
function closeDetail(){if(!$('#detailModal').classList.contains('open'))return;$('#detailModal').classList.remove('open');document.body.classList.remove('modalOpen');const fallback=activeDetail?$$('.screen.active .card').find(c=>c.dataset.id===activeDetail.id)?.querySelector('.cardTitle'):null;const returnTo=lastFocus?.isConnected?lastFocus:fallback;requestAnimationFrame(()=>{const target=returnTo?.isConnected?returnTo:fallback;target?.focus({preventScroll:true})});activeDetail=null}
function paintDetailSave(){const b=$('#detailSave');if(!b||!activeDetail)return;const on=saved.has(saveKey(activeDetail.id));b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));b.innerHTML=icon('bookmark')+(on?'저장됨':'저장하기');b.disabled=pendingSaves.has(activeDetail.id)}
function renderFilters(){const values=[['q',$('#q').value.trim()],['category',activeCategory==='전체'?'':activeCategory],['aiFilter',$('#aiFilter').value==='all'?'':$('#aiFilter').selectedOptions[0].text],['scopeFilter',$('#scopeFilter').value==='all'?'':$('#scopeFilter').selectedOptions[0].text],['statusFilter',$('#statusFilter').value==='open'?'':$('#statusFilter').selectedOptions[0].text]];$('#activeFilters').innerHTML=values.filter(([,v])=>v).map(([k,v])=>'<button class="filterChip" data-clear="'+k+'" aria-label="'+esc(v)+' 조건 해제">'+esc(v)+' ×</button>').join('')}

let monthCheckins=0;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
function esc(s=''){return String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]))}
function pick(o,...ks){for(const k of ks)if(o?.[k]!==undefined&&o[k]!==null&&o[k]!=='')return o[k];return ''}
const SESSION_MAX_AGE_MS=30*24*60*60*1000;
const SESSION_REFRESH_SKEW_MS=60*1000;
const SESSION_KEYS={access:'aich_access_token',refresh:'aich_refresh_token',started:'aich_session_started_at',expires:'aich_access_expires_at'};
let refreshPromise=null, activeSessionStart=0;
function token(){return storage.getItem(SESSION_KEYS.access)||''}
function refreshToken(){return storage.getItem(SESSION_KEYS.refresh)||''}
function showGuest(message=''){currentUser=null;activeSessionStart=0;switchSaves(null);monthCheckins=0;
  $('#checkinBtn').disabled=true;
  $('#coffeeClaimBtn').disabled=true;
  $('#streakCount').textContent='출석 확인 중';
  $('#todayState').textContent='';
  $('#monthProgress').style.width='0%';
  $('#monthCount').textContent='— / 20일';
  $('#coffeeClaimBtn').textContent='신청 내역 확인 중';
  const name=$('#name'),email=$('#email'),auth=$('#authBox'),logged=$('#loggedBox'),reward=$('#rewardHub'),admin=$('#adminRewards'),msg=$('#authMsg');if(name)name.textContent='게스트';if(email)email.textContent='로그인하면 출석과 수상 인증 기록을 저장할 수 있습니다.';if(auth)auth.hidden=false;if(logged)logged.hidden=true;if(reward)reward.hidden=true;if(admin)admin.hidden=true;if(msg)msg.textContent=message;
  for(const id of ['awardHistory','adminAwardList','adminRewardList','awardMsg','coffeeMsg'])$('#'+id).textContent='';
  for(const id of ['authPw','awardContest','awardName','awardProof'])$('#'+id).value='';
  render();
}
function clearSession(message=''){Object.values(SESSION_KEYS).forEach(k=>storage.removeItem(k));showGuest(message)}
function sessionStartedAt(){const stored=Number(storage.getItem(SESSION_KEYS.started)||0);if(stored>0)return stored;if(token()||refreshToken()){const now=Date.now();storage.setItem(SESSION_KEYS.started,String(now));return now}return 0}
function sessionWithinLimit(){const started=sessionStartedAt();if(!started)return false;if(Date.now()-started>=SESSION_MAX_AGE_MS){clearSession('보안을 위해 30일 로그인 유지 기간이 끝났습니다. 다시 로그인해 주세요.');return false}return true}
function jwtExpiresAt(jwt){try{const part=String(jwt||'').split('.')[1];if(!part)return 0;const normalized=part.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(part.length/4)*4,'=');const bytes=Uint8Array.from(atob(normalized),c=>c.charCodeAt(0));const exp=Number(JSON.parse(new TextDecoder().decode(bytes)).exp||0);return exp>0?exp*1000:0}catch(_){return 0}}
function accessExpiresAt(){const stored=Number(storage.getItem(SESSION_KEYS.expires)||0);return stored>0?stored:jwtExpiresAt(token())}
function saveSession(data,{fresh=false}={}){if(!data||!data.access_token)return false;storage.setItem(SESSION_KEYS.access,data.access_token);if(data.refresh_token)storage.setItem(SESSION_KEYS.refresh,data.refresh_token);else if(fresh)storage.removeItem(SESSION_KEYS.refresh);if(fresh||!storage.getItem(SESSION_KEYS.started))storage.setItem(SESSION_KEYS.started,String(Date.now()));let expires=Number(data.expires_at||0)*1000;if(!expires&&Number(data.expires_in)>0)expires=Date.now()+Number(data.expires_in)*1000;if(!expires)expires=jwtExpiresAt(data.access_token);if(expires>0)storage.setItem(SESSION_KEYS.expires,String(expires));else storage.removeItem(SESSION_KEYS.expires);return true}
async function refreshSession(){if(refreshPromise)return refreshPromise;refreshPromise=(async()=>{const refresh=refreshToken();if(!refresh||!sessionWithinLimit())return false;try{const r=await fetch(API+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{'apikey':KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:refresh})});const d=await r.json().catch(()=>({}));if(refreshToken()!==refresh)return false;if(!r.ok&&![400,401,403].includes(r.status))return false;if(!r.ok||!saveSession(d)){clearSession('로그인 세션이 만료되었습니다. 다시 로그인해 주세요.');return false}return true}catch(e){console.warn('session refresh',e);return false}})().finally(()=>{refreshPromise=null});return refreshPromise}
async function ensureSession(){if(!sessionWithinLimit())return false;if(!token())return refreshToken()?refreshSession():false;const expires=accessExpiresAt();if(expires&&expires-Date.now()<=SESSION_REFRESH_SKEW_MS){if(refreshToken())return refreshSession();clearSession('로그인 세션이 만료되었습니다. 다시 로그인해 주세요.');return false}return true}
function headers(auth=true){const h={'apikey':KEY,'Content-Type':'application/json'};if(auth&&token())h.Authorization='Bearer '+token();return h}
async function req(path,opt={}){const auth=opt.auth!==false,requestOpt={...opt},customHeaders=Object.assign({},opt.headers||{});delete requestOpt.auth;if(auth)await ensureSession();requestOpt.headers=Object.assign(headers(auth),customHeaders);let r=await fetch(API+path,requestOpt);if(auth&&r.status===401&&refreshToken()){const refreshed=await refreshSession();if(refreshed){requestOpt.headers=Object.assign(headers(true),customHeaders);r=await fetch(API+path,requestOpt)}}return r}
window.AICHSession=Object.freeze({token,refreshToken,ensure:ensureSession,request:req,clear:clearSession,save:saveSession});
function normalize(x){const p=x.parsed_data||{},prize=pick(x,'prize')||pick(p,'prize')||'',benefit=pick(x,'benefit')||pick(p,'benefit')||prize;return {id:String(pick(x,'id','source_url')||Math.random()),title:pick(x,'title_ko','title','title_original')||pick(p,'title_ko','title_original','title')||'AI Opportunity',host:pick(x,'host','organizer')||pick(p,'host','organizer')||'',deadline:pick(x,'deadline_at','deadline','end_date')||pick(p,'deadline_at','deadline')||'',image:pick(x,'poster_url','thumbnail_url','banner_url','image_url','imageUrl','thumbnailUrl')||pick(p,'poster_url','thumbnail_url','image_url','imageUrl')||'',url:pick(x,'application_url','source_url','url')||pick(p,'application_url','source_url','url')||'#',source:pick(x,'source_url')||pick(p,'source_url')||'',countryCode:x.country_code,country:pick(x,'country','country_code','region')||pick(p,'country','country_code')||'',searchTerms:[x.title,x.title_original,...(Array.isArray(x.tags)?x.tags:[])].filter(Boolean).join(' '),summary:pick(x,'summary_ko','summary','description')||pick(p,'summary_ko','summary','description')||'',ai:pick(x,'ai_policy','ai_badge','ai_usage')||pick(p,'ai_policy','ai_usage')||'unclear',category:categorize(x,p),global:Boolean(pick(x,'is_global')||pick(p,'is_global')),created:pick(x,'created_at')||'',eligibility:pick(x,'eligibility')||pick(p,'eligibility')||'',benefit,prize,prizeScore:parsePrizeKrw(`${prize} ${benefit}`),featured:Boolean(pick(x,'featured')),hot:Boolean(pick(x,'is_hot')),popular:Boolean(pick(x,'is_popular')),score:Number(pick(x,'recommendation_score'))||0,order:Number(pick(x,'display_order'))||999999}}
function categorize(x,p){const direct=pick(x,'primary_ai_category')||pick(p,'primary_ai_category');if(CATEGORIES.includes(direct))return direct;const explicit=String(pick(x,'category','opportunity_category')||pick(p,'category','opportunity_category')||'').toLowerCase();const tags=Array.isArray(x.tags)?x.tags.join(' '):String(x.tags||'');const t=(pick(x,'title','title_ko','summary_ko','description')+' '+pick(p,'title_ko','title_original','summary_ko')+' '+tags).toLowerCase();if(/영화|film|cinema|드라마|trailer/.test(explicit+' '+t))return 'AI 영화';if(/교육|education|course|academy|training|fellowship|과정|캠퍼스/.test(explicit+' '+t))return 'AI 교육';if(/글|writing|writer|essay|소설|대본|script|논문/.test(explicit+' '+t))return 'AI 글쓰기';if(/이미지|image|photo|사진|illustration|세밀화|디자인|design/.test(explicit+' '+t))return 'AI 이미지';if(/영상|video|short|숏폼|광고|콘텐츠|media/.test(explicit+' '+t))return 'AI 영상';return 'AI 정책'}
function dateOnly(v){return /^\d{4}-\d{2}-\d{2}$/.test(String(v||''))}
function deadlineDateKey(v){if(!v)return '';if(dateOnly(v))return String(v);if(deadlineKeyCache.has(v))return deadlineKeyCache.get(v);const dt=new Date(v),key=isNaN(dt)?'':kstDate(dt);deadlineKeyCache.set(v,key);return key}
function days(d){const key=deadlineDateKey(d);if(!key)return null;const [y,m,day]=key.split('-').map(Number),[ty,tm,td]=kstToday().split('-').map(Number);return Math.round((Date.UTC(y,m-1,day)-Date.UTC(ty,tm-1,td))/86400000)}
// Only confirmed deadlines qualify. A date without a time stays visible through that KST date.
function deadlineBoundary(d){
  if(!d)return NaN;
  if(!dateOnly(d))return Date.parse(d);
  const start=Date.parse(d+'T00:00:00+09:00');
  return Number.isFinite(start)&&kstDate(new Date(start))===d?start+86400000:NaN;
}
function isExpired(d){return !(deadlineBoundary(d)>Date.now())}
function isOpen(c){return !!c && !isExpired(c.deadline) && aiLabel(c.ai)!=='AI 사용 불가'}
function canonical(id){return window.AICHAvailability?window.AICHAvailability.canonical(id):id}
function saveKey(id){return Array.from(saved).find(k=>canonical(k)===id)||id}
function dLabel(d){if(isExpired(d))return '마감';const n=days(d);if(n===null)return '일정 확인';if(n===0)return '오늘 마감';return 'D-'+n}
function deadlineDetail(v){
  const date=deadlineText(v);
  if(dateOnly(v))return date+' (마감 시각 미공개)';
  return date+' '+new Date(Date.parse(v)+KST_OFFSET_MS).toISOString().slice(11,16)+' (한국 시간)';
}
function deadlineText(v){const key=deadlineDateKey(v);if(!key)return '모집 일정 확인';return key.replace(/-/g,'. ')}
function aiLabel(v){v=String(v).toLowerCase();if(v.includes('필수')||v.includes('required'))return 'AI 필수';if(/사용 가능|편집 가능|활용 가능/.test(v)||v.includes('allowed')||v==='가능')return 'AI 사용 가능';if(v.includes('일부')||v.includes('limited'))return 'AI 일부 허용';if(v.includes('불가')||v.includes('prohibited'))return 'AI 사용 불가';return 'AI 규정 확인필요'}
function aiClass(v){const l=aiLabel(v);return l==='AI 규정 확인필요'||l==='AI 사용 불가'?'':'ai'}
const PRIZE_RATES={KRW:1,USD:1400,EUR:1600,GBP:1900,JPY:9.5,CAD:1020,AUD:920,SGD:1050,MYR:330,CNY:190,TWD:45,CHF:1750,INR:16};
function prizeNumber(v){const n=Number(String(v||'').replace(/,/g,''));return Number.isFinite(n)?n:0}
function prizeUnit(v=''){const u=String(v).toLowerCase();if(u==='billion'||u==='bn'||u==='b')return 1e9;if(u==='million'||u==='mn'||u==='m')return 1e6;if(u==='thousand'||u==='k')return 1e3;if(u==='lakh')return 1e5;if(u==='crore')return 1e7;if(v==='억')return 1e8;if(v==='만')return 1e4;if(v==='천')return 1e3;return 1}
function addPrizeMatches(values,text,regex,currency,numberIndex=1,unitIndex=2){let m;const re=new RegExp(regex.source,regex.flags.includes('g')?regex.flags:regex.flags+'g');while((m=re.exec(text))!==null){const amount=prizeNumber(m[numberIndex])*prizeUnit(m[unitIndex]||'');if(amount>0)values.push(amount*(PRIZE_RATES[currency]||1));if(m[0].length===0)re.lastIndex++}}
function addPrizeRanges(values,text,regex,currency){let m;const re=new RegExp(regex.source,regex.flags.includes('g')?regex.flags:regex.flags+'g');while((m=re.exec(text))!==null){const amount=Math.max(prizeNumber(m[1]),prizeNumber(m[2]))*prizeUnit(m[3]||'');if(amount>0)values.push(amount*(PRIZE_RATES[currency]||1));if(m[0].length===0)re.lastIndex++}}
function parsePrizeKrw(input){const text=String(input||'').replace(/\u00a0/g,' ').replace(/\s+/g,' '),values=[];if(!text)return 0;addPrizeRanges(values,text,/(?:US\$|USD\s*|\$)\s*([\d,.]+)\s*[-–~]\s*([\d,.]+)\s*(billion|million|thousand|bn|mn|[bmk])?/gi,'USD');addPrizeRanges(values,text,/€\s*([\d,.]+)\s*[-–~]\s*([\d,.]+)\s*(billion|million|thousand|bn|mn|[bmk])?/gi,'EUR');addPrizeRanges(values,text,/£\s*([\d,.]+)\s*[-–~]\s*([\d,.]+)\s*(billion|million|thousand|bn|mn|[bmk])?/gi,'GBP');addPrizeMatches(values,text,/(?:US\$|USD\s*|\$)\s*([\d,.]+)\s*(billion|million|thousand|bn|mn|[bmk])?/gi,'USD');addPrizeMatches(values,text,/([\d,.]+)\s*(억|만|천)?\s*(?:미국\s*)?(?:달러|USD)/gi,'USD');addPrizeMatches(values,text,/€\s*([\d,.]+)\s*(billion|million|thousand|bn|mn|[bmk])?/gi,'EUR');addPrizeMatches(values,text,/£\s*([\d,.]+)\s*(billion|million|thousand|bn|mn|[bmk])?/gi,'GBP');addPrizeMatches(values,text,/([\d,.]+)\s*(억|만|천)?\s*(?:원|KRW|₩)/gi,'KRW');addPrizeMatches(values,text,/([\d,.]+)\s*(억|만|천)?\s*(?:엔|JPY|¥)/gi,'JPY');addPrizeMatches(values,text,/(?:CAD|C\$)\s*([\d,.]+)\s*(billion|million|thousand|bn|mn|[bmk])?/gi,'CAD');addPrizeMatches(values,text,/(?:AUD|A\$)\s*([\d,.]+)\s*(billion|million|thousand|bn|mn|[bmk])?/gi,'AUD');addPrizeMatches(values,text,/(?:SGD|S\$)\s*([\d,.]+)\s*(billion|million|thousand|bn|mn|[bmk])?/gi,'SGD');addPrizeMatches(values,text,/(?:RM|MYR)\s*([\d,.]+)\s*(billion|million|thousand|bn|mn|[bmk])?/gi,'MYR');addPrizeMatches(values,text,/(?:CNY|RMB|CN¥|人民币)\s*([\d,.]+)\s*(billion|million|thousand|bn|mn|[bmk])?/gi,'CNY');addPrizeMatches(values,text,/(?:TWD|NT\$)\s*([\d,.]+)\s*(billion|million|thousand|bn|mn|[bmk])?/gi,'TWD');addPrizeMatches(values,text,/CHF\s*([\d,.]+)\s*(billion|million|thousand|bn|mn|[bmk])?/gi,'CHF');addPrizeMatches(values,text,/(?:INR|₹)\s*([\d,.]+)\s*(billion|million|thousand|lakh|crore|bn|mn|[bmk])?/gi,'INR');return values.length?Math.max(...values):0}
function compactPrize(v,n=48){const s=String(v||'').replace(/\s+/g,' ').trim();return s.length<=n?s:s.slice(0,n-1).trimEnd()+'…'}
function recommendationValue(c){return(c.featured?100000:0)+(c.hot?10000:0)+(c.popular?5000:0)+(Number(c.score)||0)*100-Math.min(Number(c.order)||999999,999999)/1000}
function deadlineValue(c){const n=days(c.deadline);return n===null||isExpired(c.deadline)?Number.MAX_SAFE_INTEGER:n}
function sortItems(items,mode=sortMode){return items.slice().sort((a,b)=>{if(mode==='deadline'){const d=deadlineValue(a)-deadlineValue(b);return d||recommendationValue(b)-recommendationValue(a)}if(mode==='prize'){const p=(Number(b.prizeScore)||0)-(Number(a.prizeScore)||0);return p||recommendationValue(b)-recommendationValue(a)}if(mode==='newest'){const n=new Date(b.created||0)-new Date(a.created||0);return n||recommendationValue(b)-recommendationValue(a)}const dated=Number(!a.deadline)-Number(!b.deadline);if(dated)return dated;const r=recommendationValue(b)-recommendationValue(a);return r||deadlineValue(a)-deadlineValue(b)||new Date(b.created||0)-new Date(a.created||0)})}
function chooseDaily(items,count=4){const sorted=sortItems(items,'recommended'),chosen=[],cats=new Set();for(const c of sorted){if(chosen.length>=count)break;if(!cats.has(c.category)){chosen.push(c);cats.add(c.category)}}for(const c of sorted){if(chosen.length>=count)break;if(!chosen.includes(c))chosen.push(c)}return chosen}
function sortLabel(v){return({recommended:'추천순',deadline:'마감임박순',prize:'상금 높은 순',newest:'최신 등록순'})[v]||'추천순'}
function shortPrize(c){if(!c.prizeScore)return'';const s=c.prize&&!/정보 없음|미공개|not stated/i.test(c.prize)?c.prize:c.benefit;return compactPrize(s)}
function categoryItems(items){return activeCategory==='전체'?items:items.filter(c=>c.category===activeCategory)}
function setExploreView({scope='all',sort='recommended'}={}){activeCategory='전체';$('#q').value='';$('#aiFilter').value='all';$('#scopeFilter').value=scope;$('#statusFilter').value='open';$('#sortFilter').value=sort;sortMode=sort;storage.setItem('aich_sort',sortMode);visibleCount=24;go('explore')}
function enhanceLayout(){setView(viewMode);if(!['recommended','deadline','prize','newest'].includes(sortMode))sortMode='recommended'}
function card(c){const n=days(c.deadline),closed=isExpired(c.deadline),urgent=!closed&&n!==null&&n>=0&&n<=7,img=safeUrl(c.image),prize=shortPrize(c),on=saved.has(saveKey(c.id));return `<article class="card" data-id="${esc(c.id)}"><div class="poster"><div class="fallback"><b>AI / HUB</b><span>${esc(c.category)}</span></div>${img?`<img src="${esc(img)}" alt="${esc(c.title)} 포스터" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:''}</div><div class="cardBody"><div class="cardTags"><span class="badge category">${esc(c.category)}</span><span class="badge ${aiClass(c.ai)}">${aiLabel(c.ai)}</span>${c.global?'<span class="badge global">GLOBAL</span>':''}</div><h3><a class="cardTitle" href="/contests/${esc(encodeURIComponent(c.id))}">${esc(c.title)}</a></h3><div class="host" title="${esc(c.host||c.country)}">${esc(c.host||c.country||'주최기관 확인')}</div><div class="prizeLine" title="${esc(c.prize||c.benefit)}">${prize?'혜택 · '+esc(prize):'혜택은 공식 요강에서 확인하세요'}</div><div class="cardFoot"><span class="deadline">${esc(deadlineText(c.deadline))}${deadlineDateKey(c.deadline)?' 마감':''}</span><span class="dday ${urgent?'urgent':''} ${closed?'closed':''}">${dLabel(c.deadline)}</span></div></div><button class="save ${on?'on':''}" data-save="${esc(c.id)}" aria-label="${esc(c.title)} ${on?'저장 취소':'저장'}" aria-pressed="${on}" ${pendingSaves.has(c.id)?'disabled':''}>${icon('bookmark')}</button></article>`}
function categories(){for(const id of ['homeCategories','exploreCategories']){const e=document.getElementById(id);if(e)e.innerHTML=CATEGORIES.map(c=>'<button class="cat '+(c===activeCategory?'on':'')+'" data-cat="'+c+'" aria-pressed="'+(c===activeCategory)+'">'+c+'</button>').join('')}const marks=['⊞','▷','▧','✎','▣','⌘','◎'];$('#sideCategories').innerHTML=CATEGORIES.slice(1).map((c,i)=>'<button data-cat="'+c+'" data-side-category class="'+(c===activeCategory?'on':'')+'" aria-pressed="'+(c===activeCategory)+'"><span class="sideCategoryIcon" aria-hidden="true">'+marks[i+1]+'</span>'+c+'</button>').join('')}
function isKorea(c){if(c.countryCode)return c.countryCode.toUpperCase()==='KR';return /korea|대한민국|한국|south korea|\bkr\b/i.test((c.country||'')+' '+(c.host||''))}
function openItems(){return contests.filter(isOpen)}
function filtered(){const q=($('#q').value||'').trim().toLocaleLowerCase(),ai=$('#aiFilter').value,scope=$('#scopeFilter').value,status=$('#statusFilter').value,mode=$('#sortFilter').value||sortMode;const rows=openItems().filter(c=>{const n=days(c.deadline);if(status==='week'&&(n===null||n<0||n>7))return false;if(status==='month'&&(n===null||n<0||n>30))return false;const text=(c.title+' '+c.searchTerms+' '+c.host+' '+c.summary+' '+c.category+' '+c.country+' '+c.prize).toLocaleLowerCase();if(q&&!q.split(/\s+/).every(part=>text.includes(part)))return false;if(activeCategory!=='전체'&&c.category!==activeCategory)return false;const label=aiLabel(c.ai);if(ai==='ready'&&!['AI 필수','AI 사용 가능','AI 일부 허용'].includes(label))return false;const labels={required:'AI 필수',allowed:'AI 사용 가능',limited:'AI 일부 허용',unclear:'AI 규정 확인필요'};if(labels[ai]&&label!==labels[ai])return false;if(scope==='global'&&!c.global)return false;if(scope==='korea'&&!isKorea(c))return false;if(scope==='overseas'&&isKorea(c))return false;return true});return sortItems(rows,mode);
}
function render(){
  if(activeDetail&&!isOpen(activeDetail))closeDetail();
  categories();renderFilters();const f=filtered();$('#resultCount').textContent=f.length.toLocaleString('ko-KR');$('#prizeGuide').hidden=$('#sortFilter').value!=='prize';const noRows=loadState==='loading'?empty('기회를 불러오고 있어요.','연결이 느리면 간편 목록을 이용해 보세요.','<a href="/opportunities">간편 목록 열기 ↗</a>'):loadState==='error'?empty(contests.length?'나머지 목록을 불러오지 못했어요.':'기회 목록을 불러오지 못했어요.','연결을 확인하고 다시 시도해 주세요.','<button data-retry>다시 불러오기</button><a href="/opportunities">간편 목록 열기 ↗</a>'):empty('조건에 맞는 기회가 없어요.','검색어를 바꾸거나 필터를 조금 넓혀 보세요.','<button data-reset>필터 초기화</button>');$('#all').innerHTML=f.length?f.slice(0,visibleCount).map(card).join(''):noRows;$('#loadMore').hidden=f.length<=visibleCount;$('#shownCount').textContent=f.length?Math.min(visibleCount,f.length)+' / '+f.length+'개 확인 중':'';const allOpen=openItems(),open=categoryItems(allOpen),picks=chooseDaily(open,6),deadlines=sortItems(open.filter(c=>days(c.deadline)!==null),'deadline').slice(0,4),globals=chooseDaily(open.filter(c=>c.global),3);$('#openCount').textContent=loadState==='ready'?allOpen.length.toLocaleString('ko-KR'):allOpen.length?allOpen.length+'+':'—';$('#dailyPicks').innerHTML=picks.length?picks.map(card).join(''):noRows;$('#deadlineGrid').innerHTML=deadlines.length?deadlines.map(card).join(''):loadState==='ready'?empty('마감일이 등록된 기회가 없어요.','다른 분야의 기회도 살펴보세요.'):noRows;$('#globalGrid').innerHTML=globals.length?globals.map(card).join(''):loadState==='ready'?empty('이 분야의 글로벌 기회를 준비 중이에요.','전체 분야에서 더 많은 기회를 살펴보세요.'):noRows;renderSaved(noRows);setView(viewMode);bindCards();paintDetailSave()}
function renderSaved(noRows){
  const visible=sortItems(openItems().filter(c=>saved.has(saveKey(c.id))),'deadline');
  const missing=loadState==='ready'?new Set(Array.from(saved,canonical)).size-visible.length:0;
  const messages=[];
  if(missing>0)messages.push('마감되었거나 지금 접수할 수 없는 저장 항목이 '+missing+'개 있어요.');
  if(savedSyncFailed)messages.push('계정의 저장 목록을 불러오지 못했어요.');
  const notice=messages.length?'<div class="empty" role="status">'+esc(messages.join(' '))+(savedSyncFailed?'<button data-sync>다시 시도</button>':'')+'</div>':'';
  const fallback=savedLoading?empty('저장 목록을 불러오고 있어요.','잠시만 기다려 주세요.'):saved.size&&loadState!=='ready'?noRows:
    empty('아직 저장한 기회가 없어요.','카드의 책갈피를 눌러 관심 있는 도전을 모아보세요.','<button data-browse>기회 탐색하기</button>');
  $('#savedGrid').innerHTML=notice+(visible.length?visible.map(card).join(''):notice?'':fallback);
  $$('.savedCount').forEach(x=>x.textContent=visible.length);
}
function bindCards(){$$('[data-save]').forEach(b=>b.onclick=e=>{e.stopPropagation();const id=b.dataset.save;toggleSave(id);requestAnimationFrame(()=>$$('.screen.active [data-save]').find(el=>el.dataset.save===id)?.focus({preventScroll:true}))});$$('.card').forEach(el=>el.onclick=e=>{if(e.target.closest('[data-save]'))return;const link=e.target.closest('a');if(link&&(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0))return;if(link)e.preventDefault();lastFocus=e.target.closest('button,a')||el.querySelector('.cardTitle');showDetail(contests.find(c=>c.id===el.dataset.id))});$$('.poster img').forEach(img=>{img.onload=()=>img.classList.add('loaded');img.onerror=()=>{img.hidden=true};if(img.complete&&img.naturalWidth)img.classList.add('loaded')})}
async function toggleSave(id){
  if(pendingSaves.has(id))return;
  if(!isOpen(contests.find(c=>c.id===id))){render();return}
  const owner=currentUser?.id, list=saved, key=saveKey(id), adding=!list.has(key);
  if(owner && savedLoading){toast('저장 목록을 불러오는 중이에요. 잠시 후 다시 시도해 주세요.');return}
  if(owner && savedSyncFailed){toast('먼저 저장 목록을 다시 불러와 주세요.');return}
  adding?list.add(key):list.delete(key);
  savedRevision++;
  const success=adding?'관심 있는 기회를 저장했어요.':'저장 목록에서 삭제했어요.';
  if(!owner){
    const persisted=storage.setItem(guestKey,JSON.stringify([...list]));
    render();
    toast(persisted?success:'저장소가 제한되어 이 탭에서만 변경돼요.');
    return;
  }
  pendingSaves.add(id);
  render();
  try{
    const r=adding
      ? await req('/rest/v1/saved_contests?on_conflict=user_id,contest_id',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates'},body:JSON.stringify({user_id:owner,contest_id:id})})
      : await req('/rest/v1/saved_contests?user_id=eq.'+encodeURIComponent(owner)+'&contest_id=eq.'+encodeURIComponent(key),{method:'DELETE'});
    if(!r.ok)throw Error('save '+r.status);
    if(saved===list)toast(success);
  }catch{
    if(saved===list){
      adding?list.delete(key):list.add(key);
      toast('계정에 저장하지 못했어요. 다시 시도해 주세요.');
    }
  }finally{
    if(saved===list){
      pendingSaves.delete(id);
      render();
    }
  }
}
function showDetail(c){if(!isOpen(c)){render();return}activeDetail=c;const img=safeUrl(c.image),url=safeUrl(c.source)||safeUrl(c.url),apply=applicationLink(c.url);
  const extra=apply&&apply!==url?'<p class="detailHelp"><a href="'+esc(apply)+'" target="_blank" rel="noopener noreferrer">'+(apply.startsWith('mailto:')?'이메일 접수처 · '+esc(apply.slice(7)):'신청 페이지 바로가기 ↗')+'</a></p>':'';
  $('#detailBody').innerHTML=`<div class="detailLayout"><div class="detailVisual">${img?`<img class="detailPoster" src="${esc(img)}" alt="${esc(c.title)} 포스터" referrerpolicy="no-referrer">`:'<div class="fallback"><b>AI / HUB</b><span>'+esc(c.category)+'</span></div>'}<p class="detailHelp">일정과 참가 조건은 변경될 수 있습니다.<br>지원 전 공식 모집요강을 확인해 주세요.</p></div><div class="detailContent"><div class="cardTags"><span class="badge ${aiClass(c.ai)}">${aiLabel(c.ai)}</span><span class="badge category">${esc(c.category)}</span><span class="dday ${isExpired(c.deadline)?'closed':''}">${dLabel(c.deadline)}</span></div><h2 id="detailTitle" class="detailTitle">${esc(c.title)}</h2><div class="detailBlock"><small>주최 · 모집 지역</small>${esc(c.host||'주최기관 확인')}${c.country?' · '+esc(c.country):''}</div><div class="detailBlock"><small>모집 마감</small>${esc(deadlineDetail(c.deadline))} · ${dLabel(c.deadline)}</div><div class="detailBlock"><small>어떤 기회인가요?</small>${esc(c.summary||'자세한 내용은 공식 모집요강을 확인해 주세요.')}</div><div class="detailBlock"><small>AI 사용 조건</small>${aiLabel(c.ai)}</div>${c.eligibility?'<div class="detailBlock"><small>참가 자격</small>'+esc(c.eligibility)+'</div>':''}${c.benefit||c.prize?'<div class="detailBlock"><small>상금 · 혜택</small>'+esc(c.benefit||c.prize)+'</div>':''}<p class="detailHelp"><a href="/contests/${esc(encodeURIComponent(c.id))}">이 공모전 상세 페이지 열기 ↗</a></p>${extra}<div class="detailActions"><button id="detailSave" class="detailSave" aria-pressed="false"></button>${url?'<a class="apply" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">공식 모집요강 보기 ↗</a>':'<span class="detailApplyUnavailable">공식 링크 확인이 필요해요.</span>'}</div></div></div>`;paintDetailSave();$('#detailSave').onclick=()=>toggleSave(c.id);const poster=$('.detailPoster');if(poster)poster.onerror=()=>{poster.hidden=true};$('#detailModal').classList.add('open');document.body.classList.add('modalOpen');$('.sheet').scrollTop=0;$('#detailClose').focus()}
function go(id,{historyUpdate=true,focus=false}={}){if(!['home','explore','saved','my'].includes(id))id='home';closeDetail();$$('.screen').forEach(x=>x.classList.toggle('active',x.id===id));$$('[data-go]').forEach(x=>{const active=x.dataset.go===id;x.classList.toggle('on',active);if(active)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')});if(historyUpdate){const u=new URL(location.href);u.searchParams.set('view',id);if(u.href!==location.href)history.pushState({view:id},'',u)}window.scrollTo(0,0);visibleCount=24;render();if(id==='my'&&currentUser)loadRewards();if(focus)$('#main').focus({preventScroll:true})}
// Fetch public display fields only. Load dated opportunities first and keep them on later errors.
const catalogueFields='id,opportunity_type,verification_status,official_source_verified,status,title,title_ko,title_original,host,category,primary_ai_category,region,deadline,deadline_at,prize,featured,summary,eligibility,url,source_url,created_at,poster_url,is_hot,is_popular,display_order,country_code,country,is_global,ai_policy,ai_badge,benefit,application_url,recommendation_score,tags';
async function fetchCatalogue(offset,limit,alternate,signal){
  const options=signal?{signal}:{};
  const r=alternate
    ? await fetch('/api/catalogue?offset='+offset,options)
    : await req('/rest/v1/contests?'+new URLSearchParams({...window.AICHAvailability.filters(),select:catalogueFields,
      order:'deadline.desc.nullslast,id.asc',limit:String(limit),offset:String(offset)}),{...options,auth:false});
  if(!r.ok)throw Error('Catalogue '+r.status);
  const rows=await r.json();
  if(!Array.isArray(rows)||(!rows.length&&!alternate))throw Error('Empty or invalid catalogue');
  return rows;
}
// Prefer the ordinary route. If it stalls, accept the first complete response from either route.
function cataloguePage(offset,limit,useAlternate){
  return new Promise((resolve,reject)=>{
    const controller=typeof AbortController==='function'?new AbortController():null;
    let finished=false,otherStarted=false,failures=0;
    const fallbackTimer=setTimeout(()=>start(!useAlternate),4500);
    const deadline=setTimeout(()=>finish(null,Error('Catalogue timeout')),20000);
    function finish(rows,error){
      if(finished)return;
      finished=true;
      clearTimeout(fallbackTimer);
      clearTimeout(deadline);
      if(controller)controller.abort();
      if(error)reject(error);else resolve(rows);
    }
    function start(alternate){
      if(finished||(alternate!==useAlternate&&otherStarted))return;
      if(alternate!==useAlternate)otherStarted=true;
      fetchCatalogue(offset,limit,alternate,controller?.signal).then(rows=>finish({rows,alternate})).catch(error=>{
        if(finished)return;
        if(++failures===2)finish(null,error);
        else if(!otherStarted)start(!useAlternate);
      });
    }
    start(useAlternate);
  });
}
let loadingCatalogue=false, lastLoad=0, expiryTimer, lastDay='';
const refreshEvery=5*60*1000;
function updateOpenCount(){
  if(loadState==='ready')$('#cloudState').textContent=openItems().length.toLocaleString('ko-KR')+'개 접수 중 · 연결됨';
}
function scheduleExpiry(){
  clearTimeout(expiryTimer);
  const now=Date.now();
  lastDay=kstDate(new Date(now));
  let next=deadlineBoundary(lastDay);
  for(const c of contests){
    const cutoff=deadlineBoundary(c.deadline);
    if(cutoff>now&&cutoff<next)next=cutoff;
  }
  expiryTimer=setTimeout(refreshOpen,Math.max(50,next-now+10));
}
function refreshOpen(){
  const changed=lastDay!==kstDate()||contests.some(c=>!isOpen(c));
  if(changed){
    contests=openItems();
    render();
    updateOpenCount();
  }
  scheduleExpiry();
  if(!document.hidden && (loadState==='error'||Date.now()-lastLoad>=refreshEvery))load();
}
setInterval(()=>{if(!document.hidden)refreshOpen()},60000);
window.addEventListener('pageshow',e=>{if(e.persisted)refreshOpen()});
async function load(){
  if(loadingCatalogue)return;
  loadingCatalogue=true;
  const background=loadState==='ready';
  if(!background)loadState='loading';
  const state=$('#cloudState'), notice=$('#connectionNotice');
  if(!background){
    state.textContent='공모전 목록 연결 중';
    notice.hidden=true;
    render();
  }
  const rows=new Map();
  let useAlternate=!window.AICHAvailability;
  try{
    for(let offset=0;;){
      const limit=offset===0?200:1000;
      const {rows:batch,alternate}=await cataloguePage(offset,limit,useAlternate);
      useAlternate=alternate;
      const before=rows.size;
      for(const item of batch){
        if(!item||!item.id||canonical(item.id)!==item.id)continue;
        if(item.status!=='live'||item.verification_status!=='verified'||item.official_source_verified!==true)continue;
        const isCall=item.opportunity_type==='open_call'&&['AI 영화','AI 영상','AI 이미지'].includes(item.primary_ai_category);
        if(!isCall&&!['contest','challenge','hackathon'].includes(item.opportunity_type))continue;
        if(!applicationLink(item.application_url))continue;
        rows.set(String(item.id),normalize(item));
      }
      if(batch.length>=limit && before===rows.size)throw Error('Repeated page');
      if(batch.length<limit)break;
      offset+=batch.length;
      if(!background&&rows.size>contests.length){
        contests=Array.from(rows.values()).filter(isOpen);
        state.textContent=contests.length.toLocaleString('ko-KR')+'개 표시 중 · 계속 불러오는 중';
        if(!before)render();
      }
    }
    contests=Array.from(rows.values()).filter(isOpen);
    if(activeDetail){
      const current=contests.find(c=>c.id===activeDetail.id);
      if(!current||current.deadline!==activeDetail.deadline||current.url!==activeDetail.url)closeDetail();
    }
    lastLoad=Date.now();
    loadState='ready';
    notice.hidden=true;
    updateOpenCount();
  }catch(e){
    loadState='error';
    state.textContent=contests.length?'일부 목록만 표시 중':'목록 연결을 확인해 주세요';
    notice.hidden=false;
    notice.innerHTML='<span>'+(contests.length?'일부 기회만 불러왔어요.':'기회 목록을 불러오지 못했어요. 연결을 확인해 주세요.')+'</span><button data-retry>다시 시도</button>';
    console.warn('Contest loading failed',e);
  }finally{
    loadingCatalogue=false;
    scheduleExpiry();
    render();
  }
}
async function current(){
  if(!(token()||refreshToken())||!sessionWithinLimit())return;
  try{
    if(!await ensureSession()){
      if(token()||refreshToken())$('#authMsg').textContent='로그인을 확인하지 못했어요. 연결을 확인하고 다시 시도해 주세요.';
      return;
    }
    const started=sessionStartedAt();
    const r=await req('/auth/v1/user');
    if(!token()||started!==sessionStartedAt())return;
    if(!r.ok){
      if(r.status===401)clearSession('로그인 세션이 만료되었습니다. 다시 로그인해 주세요.');
      else throw Error('profile '+r.status);
      return;
    }
    const user=await r.json();
    if(!token()||started!==sessionStartedAt()||!user.id)return;
    const changed=currentUser?.id!==user.id;
    if(changed){if(currentUser)showGuest();switchSaves(user)}
    activeSessionStart=started;
    currentUser=user;
    $('#name').textContent=user.user_metadata?.name||user.email?.split('@')[0]||'회원';
    $('#email').textContent=user.email||'';
    $('#authPw').value='';
    $('#authBox').hidden=true;
    $('#loggedBox').hidden=false;
    $('#rewardHub').hidden=false;
    if(changed){
      render();
      document.dispatchEvent(new Event('aich:signed-in'));
    }
    await Promise.all([syncSaved(),loadRewards()]);
  }catch(e){
    $('#authMsg').textContent='계정 정보를 불러오지 못했어요. 다시 시도해 주세요.';
    console.warn('session restore',e);
  }
}
async function syncSaved(){
  const owner=currentUser?.id;
  if(!owner||pendingSaves.size)return;
  savedLoading=true;
  const revision=++savedRevision;
  try{
    const r=await req('/rest/v1/saved_contests?user_id=eq.'+encodeURIComponent(owner)+'&select=contest_id');
    if(!r.ok)throw Error('saved '+r.status);
    const rows=await r.json();
    if(currentUser?.id!==owner||revision!==savedRevision)return;
    saved=new Set(rows.map(x=>String(x.contest_id)));
    savedSyncFailed=false;
  }catch{
    if(currentUser?.id!==owner||revision!==savedRevision)return;
    savedSyncFailed=true;
  }
  savedLoading=false;
  render();
}
async function signIn(){const email=$('#authEmail').value.trim(),password=$('#authPw').value,msg=$('#authMsg');if(!email||!password){msg.textContent='이메일과 비밀번호를 입력해 주세요.';return}msg.textContent='로그인 중...';try{const r=await req('/auth/v1/token?grant_type=password',{auth:false,method:'POST',body:JSON.stringify({email,password})});const d=await r.json();if(!r.ok){msg.textContent=d.msg||d.error_description||'로그인에 실패했습니다.';return}if(!saveSession(d,{fresh:true})){msg.textContent='로그인 세션을 저장하지 못했습니다.';return}msg.textContent='로그인되었습니다. 이 기기에서 최대 30일간 유지됩니다.';await current()}catch(_){msg.textContent='서버 연결에 실패했습니다.'}}
async function signUp(){const name=$('#authName').value.trim(),email=$('#authEmail').value.trim(),password=$('#authPw').value,msg=$('#authMsg');if(!email||password.length<8){msg.textContent='이메일과 8자 이상 비밀번호를 입력해 주세요.';return}msg.textContent='회원가입 중...';try{const redirect=location.origin+'/';const r=await req('/auth/v1/signup?redirect_to='+encodeURIComponent(redirect),{auth:false,method:'POST',body:JSON.stringify({email,password,data:{name}})});const d=await r.json();if(!r.ok){msg.textContent=d.msg||d.error_description||'회원가입에 실패했습니다.';return}if(d.access_token){saveSession(d,{fresh:true});msg.textContent='가입 및 로그인되었습니다. 이 기기에서 최대 30일간 유지됩니다.';await current()}else msg.textContent='가입 확인 메일을 보냈습니다. 이메일 인증 후 로그인해 주세요.'}catch(_){msg.textContent='서버 연결에 실패했습니다.'}}
async function resetPassword(){const email=$('#authEmail').value.trim(),msg=$('#authMsg');if(!email){msg.textContent='먼저 가입한 이메일을 입력해 주세요.';return}msg.textContent='재설정 메일을 보내는 중...';try{const redirect=location.origin+'/?password_recovery=1';const r=await req('/auth/v1/recover?redirect_to='+encodeURIComponent(redirect),{auth:false,method:'POST',body:JSON.stringify({email})});msg.textContent=r.ok?'비밀번호 재설정 메일을 보냈습니다.':'재설정 메일 발송에 실패했습니다.'}catch(_){msg.textContent='서버 연결에 실패했습니다.'}}
function signOut(){clearSession();location.reload()}
function kstDate(d=new Date()){
  return new Date(d.getTime()+KST_OFFSET_MS).toISOString().slice(0,10);
}
function monthKey(){return kstDate().slice(0,7)}
function calcStreak(dateRows){const set=new Set(dateRows.map(x=>x.checkin_date));let cursor=new Date();const today=kstDate(cursor);if(!set.has(today))cursor=new Date(cursor.getTime()-86400000);let n=0;for(let i=0;i<365;i++){const k=kstDate(cursor);if(!set.has(k))break;n++;cursor=new Date(cursor.getTime()-86400000)}return n}
let rewardRequest=0;
async function loadRewards(){
  if(!currentUser)return;
  const owner=currentUser.id, rev=++rewardRequest;
  const valid=()=>rev===rewardRequest&&currentUser?.id===owner;
  const checkin=$('#checkinBtn'), coffee=$('#coffeeClaimBtn');
  checkin.disabled=coffee.disabled=true;
  checkin.onclick=doCheckin;
  try{
    const r=await req('/rest/v1/daily_checkins?user_id=eq.'+encodeURIComponent(owner)+'&select=checkin_date&order=checkin_date.desc&limit=400');
    if(!r.ok)throw Error('check-in '+r.status);
    const rows=await r.json();
    if(!valid())return;
    const today=kstDate(),prefix=monthKey();
    monthCheckins=rows.filter(x=>String(x.checkin_date).startsWith(prefix)).length;
    const checked=rows.some(x=>x.checkin_date===today);
    $('#streakCount').textContent=calcStreak(rows)+'일 연속 출석';
    $('#todayState').textContent=checked?'오늘 출석 완료 ✓':'오늘 출석 전';
    checkin.textContent=checked?'오늘 출석 완료 ✓':'오늘 출석 도장 찍기';
    checkin.classList.toggle('done',checked);
    checkin.disabled=checked;
    $('#monthCount').textContent=monthCheckins+' / 20일';
    $('#monthProgress').style.width=Math.min(100,(monthCheckins/20)*100)+'%';
    await loadCoffeeClaim(valid);
  }catch(e){
    if(!valid())return;
    $('#todayState').textContent='출석 내역을 확인하지 못했어요.';
    checkin.textContent='출석 내역 다시 불러오기';
    checkin.classList.remove('done');
    checkin.disabled=false;
    checkin.onclick=()=>{checkin.onclick=doCheckin;loadRewards()};
    coffee.disabled=true;
    console.warn('reward load',e);
  }
  if(valid())await loadAwardHistory();
}
async function doCheckin(){if(!currentUser)return;const b=$('#checkinBtn');b.disabled=true;b.textContent='도장 찍는 중...';try{const r=await req('/rest/v1/daily_checkins',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({user_id:currentUser.id,checkin_date:kstDate()})});if(!r.ok&&r.status!==409)throw new Error('checkin '+r.status);await loadRewards()}catch(_){b.disabled=false;b.textContent='다시 시도하기'}}
async function loadCoffeeClaim(valid){
  if(!currentUser)return;
  const btn=$('#coffeeClaimBtn'),msg=$('#coffeeMsg'),ref=monthKey();
  try{
    const r=await req('/rest/v1/reward_claims?user_id=eq.'+encodeURIComponent(currentUser.id)+'&reward_type=eq.monthly_coffee&source_ref=eq.'+encodeURIComponent(ref)+'&select=id,status&limit=1');
    if(!r.ok)throw Error('claim '+r.status);
    const rows=await r.json();
    if(!valid()||monthKey()!==ref)return;
    const claim=rows[0];
    msg.textContent=claim?({fulfilled:'이번 달 리워드가 지급되었어요.',rejected:'이번 달 리워드 신청이 반려되었어요.'}[claim.status]||'☕ 이번 달 커피 리워드 신청이 접수되었습니다.'):'';
    btn.disabled=!!claim||monthCheckins<20;
    btn.textContent=claim?'신청 완료':monthCheckins>=20?'커피 리워드 신청':'20일 출석 후 신청 가능';
    btn.onclick=claimCoffee;
  }catch{
    if(!valid())return;
    msg.textContent='신청 내역을 확인하지 못했어요.';
    btn.textContent='신청 내역 다시 불러오기';
    btn.onclick=loadRewards;
    btn.disabled=false;
  }
}
async function claimCoffee(){if(!currentUser||monthCheckins<20)return;const owner=currentUser.id;const btn=$('#coffeeClaimBtn'),msg=$('#coffeeMsg');btn.disabled=true;msg.textContent='신청 중...';try{const r=await req('/rest/v1/reward_claims',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({user_id:currentUser.id,reward_type:'monthly_coffee',source_ref:monthKey()})});if(owner!==currentUser?.id)return;if(r.status===409)return loadRewards();if(!r.ok)throw new Error();msg.textContent='☕ 신청 완료! 리워드 대상 여부는 운영 확인 후 안내됩니다.';btn.textContent='신청 완료'}catch(_){if(owner!==currentUser?.id)return;msg.textContent='신청 중 문제가 발생했습니다. 다시 시도해 주세요.';btn.disabled=false}}
function safeName(s){return String(s||'proof').replace(/[^a-zA-Z0-9._-]/g,'_').slice(-80)}
async function uploadProof(file,owner){if(!await ensureSession()||currentUser?.id!==owner)throw new Error('session expired');const path=`${currentUser.id}/${Date.now()}-${safeName(file.name)}`;const r=await fetch(`${API}/storage/v1/object/award-proofs/${encodeURI(path)}`,{method:'POST',headers:{'apikey':KEY,'Authorization':'Bearer '+token(),'Content-Type':file.type||'application/octet-stream','x-upsert':'false'},body:file});if(!r.ok)throw new Error('upload '+r.status);return path}
async function submitAward(){if(!currentUser)return;const owner=currentUser.id;const title=$('#awardContest').value.trim(),award=$('#awardName').value.trim(),file=$('#awardProof').files[0],msg=$('#awardMsg'),btn=$('#awardSubmitBtn');if(!title||!award||!file){msg.textContent='공모전명, 수상명, 증빙 파일을 모두 입력해 주세요.';return}if(file.size>5*1024*1024){msg.textContent='증빙 파일은 5MB 이하로 업로드해 주세요.';return}btn.disabled=true;msg.textContent='증빙 파일 업로드 중...';try{const proof=await uploadProof(file,owner);if(owner!==currentUser?.id)return;msg.textContent='수상 인증 접수 중...';const r=await req('/rest/v1/award_verifications',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({user_id:currentUser.id,contest_title:title,award_name:award,proof_url:proof})});if(owner!==currentUser?.id)return;if(!r.ok)throw new Error('insert '+r.status);$('#awardContest').value='';$('#awardName').value='';$('#awardProof').value='';msg.textContent='🏆 수상 인증이 접수되었습니다. 확인 후 상태가 업데이트됩니다.';await loadAwardHistory()}catch(e){if(owner!==currentUser?.id)return;msg.textContent='인증 제출 중 문제가 발생했습니다. 다시 시도해 주세요.';console.warn(e)}finally{btn.disabled=false}}
async function loadAwardHistory(){if(!currentUser)return;const owner=currentUser.id;try{const r=await req('/rest/v1/award_verifications?user_id=eq.'+encodeURIComponent(currentUser.id)+'&select=id,contest_title,award_name,status,submitted_at&order=submitted_at.desc&limit=10');if(!r.ok)return;const rows=await r.json();if(owner!==currentUser?.id)return;$('#awardHistory').innerHTML=rows.length?rows.map(x=>`<div class="awardItem"><span class="awardStatus ${esc(x.status)}">${x.status==='approved'?'인증 완료':x.status==='rejected'?'반려':'검토 중'}</span><b>${esc(x.contest_title)}</b><small>🏆 ${esc(x.award_name)}</small></div>`).join(''):''}catch(_){}}
enhanceLayout();
$('#sortFilter').value=sortMode;
document.addEventListener('click',e=>{
 const nav=e.target.closest('[data-go]');if(nav){go(nav.dataset.go,{focus:true});return}
 const cat=e.target.closest('[data-cat]');if(cat){activeCategory=cat.dataset.cat;visibleCount=24;if(cat.hasAttribute('data-side-category'))go('explore');else render();return}
 const quick=e.target.closest('[data-quick]');if(quick){setExploreView(quick.dataset.quick==='global'?{scope:'global'}:{sort:'deadline'});if(quick.dataset.quick==='deadline'){$('#statusFilter').value='week';render()}return}
 const term=e.target.closest('[data-keyword]');if(term){searchFromHome(term.dataset.keyword);return}
 const chip=e.target.closest('[data-clear]');if(chip){const k=chip.dataset.clear;if(k==='category')activeCategory='전체';else $('#'+k).value=k==='q'?'':k==='statusFilter'?'open':'all';visibleCount=24;render();return}
 if(e.target.closest('[data-sync]'))syncSaved();
 if(e.target.closest('[data-reset]'))resetFilters();
 if(e.target.closest('[data-browse]'))go('explore');
 if(e.target.closest('[data-retry]')&&loadState!=='loading')load();
});
$('.brandLink').onclick=e=>{e.preventDefault();go('home',{focus:true})};
$('#searchTop').onclick=()=>{go('explore');$('#q').focus()};
$('#homeSearch').onsubmit=e=>{e.preventDefault();searchFromHome($('#homeQ').value)};
let searchTimer;$('#q').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{visibleCount=24;render()},150)});
for(const id of ['aiFilter','scopeFilter','statusFilter'])$('#'+id).addEventListener('change',()=>{visibleCount=24;render()});
$('#sortFilter').addEventListener('change',e=>{sortMode=e.target.value;storage.setItem('aich_sort',sortMode);visibleCount=24;render()});
$('#resetFilters').onclick=resetFilters;
$('#loadMore').onclick=()=>{const firstNew=visibleCount;visibleCount+=24;render();$('#all').querySelectorAll('.cardTitle')[firstNew]?.focus({preventScroll:true})};
$('#gridView').onclick=()=>setView('grid');$('#listView').onclick=()=>setView('list');
$('[data-picks]').onclick=()=>setExploreView();$('[data-deadline]').onclick=()=>setExploreView({sort:'deadline'});$('[data-global]').onclick=()=>setExploreView({scope:'global'});
$('#detailClose').onclick=closeDetail;$('#detailModal').onclick=e=>{if(e.target.id==='detailModal')closeDetail()};
document.addEventListener('keydown',e=>{if(!$('#detailModal').classList.contains('open'))return;if(e.key==='Escape'){e.preventDefault();closeDetail();return}if(e.key==='Tab'){const nodes=[...$('#detailModal').querySelectorAll('button:not(:disabled),a[href],input,select,[tabindex="0"]')].filter(el=>el.getClientRects().length);const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}});
window.addEventListener('popstate',()=>go(new URL(location.href).searchParams.get('view')||'home',{historyUpdate:false,focus:true}));
$('#signInBtn').onclick=signIn;$('#signUpBtn').onclick=signUp;$('#resetBtn').onclick=resetPassword;$('#signOutBtn').onclick=signOut;
$('#checkinBtn').onclick=doCheckin;$('#coffeeClaimBtn').onclick=claimCoffee;$('#awardSubmitBtn').onclick=submitAward;
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(token()||refreshToken())current();else if(currentUser)showGuest();refreshOpen()}});
window.addEventListener('online',()=>{if(loadState==='error')load()});
window.addEventListener('storage',e=>{
  if(e.key===guestKey&&!currentUser){saved=guestSaves();render()}
  if(e.key===null||e.key===SESSION_KEYS.access){
    if(currentUser&&(!token()||activeSessionStart!==sessionStartedAt()))showGuest();
    if(token())current();
  }
});
go(new URL(location.href).searchParams.get('view')||'home',{historyUpdate:false});load();current();
})();
