'use strict';
const desk=(()=>{
 const list=x=>Array.isArray(x)?x:[], entries=x=>Object.entries(x||{}), html=x=>esc(typeof x==='object'?JSON.stringify(x):x);
 const use=()=>state.ui||{}, key=k=>'mt3:'+state.campaign+':'+k;
 function read(k,f){try{return JSON.parse(localStorage.getItem(key(k)))??f}catch{return f}}
 function write(k,v){try{localStorage.setItem(key(k),JSON.stringify(v));return true}catch{note('브라우저 저장 공간을 확인하세요.');return false}}
 let timer,drag,checking=false,problems=new Set(),filter='',kind='',sort='이름',favorites=false;
 function note(t){$('toast').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',3800)}
 const btn=(op,label,v='')=>'<button data-op="'+esc(op)+'" data-v="'+esc(v)+'">'+esc(label)+'</button>';
 const fold=(title,body)=>'<details><summary>'+esc(title)+'</summary>'+body+'</details>';
 const grid=a=>'<div class="tiles">'+a.join('')+'</div>';
 const hint=t=>'<p class="muted tiny">'+esc(t)+'</p>';
 const tag=t=>'<span class="stamp">'+esc(t)+'</span>';
 const dataRows=x=>entries(x).filter(([,v])=>v!=null).map(([k,v])=>pair(k,typeof v==='object'?JSON.stringify(v):v)).join('');
 function valid(x){
  return x.campaign.trim()&&x.turn>=0&&new Set(x.choices.map(a=>a.id)).size===x.choices.length&&
   x.choices.every(a=>a.id&&typeof a.detail==='string')&&
   ['history','monsters','hatchery','equipment','research','buildings','quests','regionCatalog','facilityCatalog','candidates','pending','automation'].every(k=>x[k]==null||Array.isArray(x[k]))&&
   ['inventory','images','ui'].every(k=>x[k]==null||typeof x[k]==='object'&&!Array.isArray(x[k]));
 }
 function reconcile(prev){
  const byId=id=>state.choices.find(a=>a.id===id);
  const stale=selected.some(id=>!byId(id)||prev&&prev.turn===state.turn&&JSON.stringify(prev.choices.find(a=>a.id===id))!==JSON.stringify(byId(id)));
  selected=[...new Set(selected.filter(byId))];
  alloc=Object.fromEntries(entries(alloc).filter(([k,v])=>Object.hasOwn(state.player.stats,k)&&Number.isInteger(v)&&v>=0));
  if(allocated()>state.player.points)alloc={};
  if(stale||lastCode&&lastCode!==makePacket()){waiting=false;lastCode='';note('선택지가 변경되었습니다. 행동을 다시 확인하세요.')}
  if(prev&&prev.turn!==state.turn)drag=null;
  problems=new Set(Object.keys(state.images||{}).filter(id=>!safeImage(id,{})));
 }
 function snapshot(s){
  let p=s.player;
  return {turn:s.turn,values:{...Object.fromEntries(['level','gold','cash','exp','hp','mp'].map((k,i)=>[['레벨','골드','현금','경험치','HP','MP'][i],p[k]])),...p.stats,...s.inventory},
   companions:Object.fromEntries([...list(s.monsters),...list(s.hatchery)].map(m=>[m.id,[m.name,m.species,m.level,m.hatched,m.affinity,safeImage(m.id,m,s)]])),
   tasks:Object.fromEntries([...list(s.quests),...list(s.buildings),...list(s.research),...list(s.regionCatalog)].map(x=>[x.name,x.status]))};
 }
 function arrival(prev){
  const cached=prev?.campaign===state.campaign?prev:read('current',null);
  if(cached&&cached.turn<state.turn)write('previous',cached);
  write('current',state);
  const old=prev?.campaign===state.campaign?snapshot(prev):read('seen',null),now=snapshot(state);
  if(!old||old.turn!==now.turn){
   let lines=[];
   if(old&&old.turn<now.turn){
    for(const [k,v] of entries(now.values)){let n=old.values[k];if(Number.isFinite(v)&&Number.isFinite(n)&&v!==n)lines.push(pair(k,(v>n?'+':'')+num(v-n)));else if(n==null&&v>0)lines.push(pair('신규 · '+k,num(v)))}
    for(const [id,m] of entries(now.companions)){let a=old.companions[id];if(!a||m[3]&&!a[3]||m[1]!==a[1])lines.push('<div class="reveal">'+portrait({id,name:m[0]})+tag(!a?'새 동료':m[3]&&!a[3]?'부화':'종족 변화')+esc(m[0])+'</div>');else if(a[2]!==m[2]||a[4]!==m[4])lines.push(pair(m[0],'Lv.'+m[2]+' · 친밀도 '+(m[4]??'미공개')))}
    for(const [k,v] of entries(now.tasks))if(v&&v!==old.tasks[k])lines.push(pair(k,v));
   }
   write('seen',now);write('changes',{from:old?.turn??null,to:now.turn,lines:lines.map(line=>{const box=document.createElement('div');box.innerHTML=line;return [...box.querySelectorAll('span')].length===2?[...box.querySelectorAll('span')].map(x=>x.textContent).join('  '):box.textContent})});
   if(old&&old.turn<now.turn)report();
  }else write('seen',now);
 }
 function report(){
  const d=read('changes',{}),ok=d.to===state.turn&&d.from!=null;
  const before=read('previous',null);
  const reveals=[...list(state.monsters),...list(state.hatchery)].map(m=>{
   const old=before&&findMonster(m.id,before);
   if(!ok||!before||old&&old.species===m.species&&old.hatched===m.hatched)return '';
   return '<div class="reveal">'+portrait(m)+tag(!old?'새 동료':m.hatched&&!old.hatched?'부화':'종족 변화')+esc(m.name)+'</div>'
  }).join('');
  $('report').innerHTML='<div class="row">'+tag('EP. '+state.turn)+btn('close','닫기')+'</div><h2>'+esc(state.title)+'</h2>'+reveals+list(state.events).map(t=>'<p>'+html(t)+'</p>').join('')+(ok?'<h3>EP.'+esc(d.from)+' 이후 변화</h3>'+list(d.lines).map(t=>'<div class="listline">'+esc(t)+'</div>').join(''):'')+btn('close','계속하기');
  if(!$('report').open)$('report').showModal()
 }
 function rail(){
  const t=state.territory;
  $('rail').innerHTML=card('원정 일지',tag('EP. '+state.turn)+'<p>'+esc(state.time)+'</p>'+btn('report','이번 턴 결과')+' '+btn('jump','행동 계획'))+
    card('계약 동료',list(state.monsters).map(m=>'<div class="mate">'+portrait(m)+'<div><b>'+esc(m.name)+'</b><br>'+esc(m.role)+' · Lv.'+esc(m.level)+'</div></div>').join(''))+
    card('작업 현황',[...list(state.buildings),...list(state.research),...list(state.hatchery)].filter(x=>!x.hatched&&(!/완료/.test(x.status)||x.progress<100)).slice(0,5).map(x=>pair(x.name,x.status)+(Number.isFinite(x.progress)?bar(x.progress):'')).join('')||hint('진행 중인 작업 없음'))+
    card('하루 생산량',pair('마력석',num(t.stoneDaily))+pair('합금',num(t.alloyDaily)));
 }
 function mentions(name){
  return [...list(state.history),state].filter(s=>JSON.stringify([s.story,s.events,s.episodeDetail?.sections]).includes(name)).map(s=>fold('EP.'+s.turn+' · '+s.title,list(s.story).concat(list(s.events)).filter(t=>typeof t==='string'&&t.includes(name)).map(t=>'<p>'+esc(t)+'</p>').join('')||hint('기록에서 상세 장면을 확인하세요.'))).join('');
 }
 function album(m){
  let last='',items=[];
  for(const s of [...list(state.history),state]){
   const x=findMonster(m.id,s);if(!x)continue;
   const path=safeImage(x.id,x,s),sig=JSON.stringify([x.species,x.level,x.hatched,path,x.affinity]);
   if(sig===last)continue;last=sig;
   items.push('<div class="tile">'+(path?portrait(x,s):'')+tag('EP.'+s.turn)+'<b>'+esc(x.species||x.name)+'</b>'+hint('Lv.'+(x.level??'—')+' · 친밀도 '+(x.affinity??'—'))+'</div>')
  }
  return fold(m.name+' · 성장 앨범 ('+items.length+')',grid(items)+mentions(m.name));
 }
 function roster(){
  const mons=list(state.monsters);
  return card('동료 비교',grid(mons.map(m=>'<div class="tile rare">'+portrait(m)+tag(m.rarity)+'<h3>'+esc(m.name)+'</h3>'+pair(m.role,'Lv.'+m.level)+pair('등급',m.rank)+pair('전투력',m.power??'미확정')+pair('기분',m.mood??'미공개')+hint(list(m.skills).join(' · '))+'</div>')))+card('성장 기록',[...mons,...list(state.hatchery)].map(album).join(''));
 }
 function inventory(){
  const fav=read('favorites',[]),meta=use().items||{};
  let items=entries(state.inventory).map(([name,count])=>({name,count,category:/포션|이용권|입장권/.test(name)?'소비품':/열쇠|인장|증서|지도/.test(name)?'퀘스트':'재료',...meta[name]})).concat(list(state.equipment).map(x=>({...x,category:'장비'})));
  items=items.filter(x=>(!kind||kind===x.category)&&(!favorites||fav.includes(x.name))&&(x.name+' '+(x.detail||'')).toLowerCase().includes(filter.toLowerCase()));
  items.sort((a,b)=>sort==='수량'?(b.count||0)-(a.count||0):a.name.localeCompare(b.name,'ko'));
  $('slots').innerHTML=grid(items.map(x=>'<article class="tile slot" title="'+esc(x.detail||x.category)+'" data-grade="'+esc(x.rarity)+'">'+btn('fav',fav.includes(x.name)?'★':'☆',x.name)+portrait({id:x.id||x.name,name:x.name})+tag(x.rarity||x.category)+'<b>'+esc(x.name)+'</b><strong>'+esc(x.count!=null?num(x.count)+'개':'Lv.'+(x.level??'—'))+'</strong>'+hint(x.detail||'')+'</article>'))||'';
  if(!items.length)$('slots').textContent='조건에 맞는 아이템이 없습니다.';
 }
 function toolsPanel(){
  const gear=list(state.equipment);
  const opts=gear.map((x,i)=>'<option value="'+i+'">'+esc(x.name)+'</option>').join('');
  return card('가방 · '+(entries(state.inventory).length+gear.length)+'종','<div class="tools"><input id="query" placeholder="아이템 검색" aria-label="아이템 검색"><select id="kind" aria-label="분류"><option value="">전체</option><option>장비</option><option>소비품</option><option>재료</option><option>퀘스트</option></select><select id="sort" aria-label="정렬"><option>이름</option><option>수량</option></select><label><input type="checkbox" id="stars"> 즐겨찾기</label></div><div id="slots"></div>')+
    (gear.length?card('장비 비교','<div class="tools"><select id="gearA" aria-label="기준 장비">'+opts+'</select> → <select id="gearB" aria-label="비교 장비">'+opts+'</select></div><div id="compare"></div>'):'');
 }
 function compare(){
  const a=state.equipment[$('gearA').value],b=state.equipment[$('gearB').value];
  const stats=x=>use().gearStats?.[x.id]||x.stats||{};
  const values=[...new Set([...Object.keys(stats(a)),...Object.keys(stats(b))])];
  $('compare').innerHTML=grid([a,b].map(assetTile))+values.map(k=>{const v=stats(a)[k],w=stats(b)[k];return pair(k,Number.isFinite(v)&&Number.isFinite(w)?v+' → '+w+' ('+(w>v?'+':'')+(w-v)+')':'미확정')}).join('')+(!values.length?hint('수치가 확정된 장비만 차이를 계산합니다.'):'');
 }

 function atlas(){
  return card('두 세계의 지도', ['tower','real'].map(r=>'<h3>'+ (r==='tower'?'잊혀진 용왕국':'현실 세계')+'</h3><div class="map">'+list(state.regionCatalog).filter(x=>x.realm===r).map(x=>{
   const a=use().regions?.[x.id]||{},here=state.location.includes(x.name),fog=!here&&a.visited!==true;
   return '<details class="node '+(fog?'fog':'')+'"><summary>'+portrait(x)+esc(x.name)+tag(here?'현재 위치':fog?a.visited===false?'미방문':'방문 미확인':'방문 완료')+'</summary>'+hint(x.status)+dataRows({'이동 경로':a.route,'소요 시간(분)':a.minutes,'자원':a.resources,'인물':a.contacts,'의뢰':a.quests,'탐험':a.exploration}).replaceAll(/<div class="row listline"><span class="muted">[^<]*<\/span><span><\/span><\/div>/g,'')+mentions(x.name)+'</details>'
  }).join('')+'</div>').join('')+hint('도감 등록과 실제 방문은 별개입니다. 경로와 소요 시간은 확인된 경우에만 표시됩니다.'));
 }
 function people(){
  return card('조련사의 인맥',list(state.world?.contacts).map(x=>{
   const info=use().contacts?.[x.id]||{},quests=list(state.quests).filter(q=>JSON.stringify(q).includes(x.name));
   return '<article class="person">'+tag('조련사 ─ '+x.role)+'<h2>'+esc(x.name)+'</h2><p>'+esc(x.detail)+'</p>'+dataRows(info)+quests.map(q=>pair(q.name,q.status)).join('')+fold('함께한 에피소드',mentions(x.name)||hint('관련 기록 없음'))+'</article>'
  }).join('')||hint('아직 등록된 인물이 없습니다.'));
 }
 function territory(){
  const t=state.territory,h=t.heart||{};
  return card('영지 배치도 · Lv.'+t.level,'<div class="map estate" style="--stage:'+Math.min(6,Number(t.level)||1)+'">'+list(state.facilityCatalog).map(x=>'<details class="node"><summary>'+portrait(x)+esc(x.name)+'</summary>'+tag(x.category)+hint(x.status)+hint(x.detail)+dataRows(use().facilities?.[x.id])+'</details>').join('')+'</div>'+hint('시설 분류별 개념도 · 실제 좌표와 연결은 확정 기록을 따릅니다.')+
  pair('마력 생성 / 유지',num(h.generate)+' / '+num(h.maintenance))+(Number.isFinite(h.generate)&&Number.isFinite(h.maintenance)?pair('순생산',num(h.generate-h.maintenance)):'')+
  dataRows(use().production)+fold('작업 배치 및 자동화',list(state.automation).map(x=>'<p>'+html(x)+'</p>').join(''))+
  list(state.buildings).map(b=>fold(b.name+' · '+b.status,pair('비용',b.cost)+hint(b.detail)+(Number.isFinite(b.progress)?bar(b.progress):''))).join(''));
 }
 function growth(){
  const recipes=list(use().recipes),stock=state.inventory||{};
  return card('진화 계획',list(state.monsters).map(m=>fold(m.name+' · '+m.species,hint(m.detail)+dataRows(use().evolutions?.[m.id])+(m.expMax?meter('레벨 경험치',m.exp,m.expMax,'exp'):''))).join('')+fold('예약 자원',dataRows(state.reservations)))+
  card('제작 수첩',recipes.map(r=>{
   let need=entries(r.materials),ok=need.length&&need.every(([k,n])=>Number.isFinite(n)&&n>0&&(stock[k]||0)>=n);
   return fold(r.name+' · '+(ok?'보유량 충족':'재료 확인'),need.map(([k,n])=>pair(k,(stock[k]||0)+' / '+n+' · 부족 '+Math.max(0,n-(stock[k]||0)))).join('')+hint('예약분과 사용 승인은 GM 확인 필요'))
  }).join('')+grid(entries(stock).filter(([k])=>/설계도|육성서|연구 문서/.test(k)).map(([k,n])=>metric(k,n)))+hint('GM이 등록한 제작법에 한해 재료를 계산합니다.'))+
  card('연구 계통', [...new Set(list(state.research).map(r=>r.manager))].map(m=>fold(m||'기타',state.research.filter(r=>r.manager===m).map(r=>'<div class="branch">'+tag(r.status)+'<h3>'+esc(r.name)+'</h3>'+hint(r.result||'')+list(r.requires).map(x=>pair('선행 연구',x)).join('')+'</div>').join(''))).join(''));
 }
 function paint(){
  rail();document.body.dataset.realm=state.world?.realm||'tower';
  document.querySelectorAll('#nav button').forEach(b=>{if(b.dataset.tab===tab)b.setAttribute('aria-current','page')});
  let m=$('main');
  if(tab==='story'){
   m.insertAdjacentHTML('afterbegin','<div class="chapter"><div>'+tag('EP. '+state.turn)+' <b>'+esc(state.location)+'</b></div>'+btn('jump','행동 선택 ↓')+'</div>');
   $('sequence').insertAdjacentHTML('afterend','<div id="planner"></div>');
   document.querySelectorAll('#main .story-hud').forEach(x=>{const d=document.createElement('details');d.innerHTML='<summary>상태·자원 상세</summary>';x.before(d);d.append(x)});
  }
  if(tab==='monsters')m.insertAdjacentHTML('beforeend',roster());
  if(tab==='inventory'){m.innerHTML=toolsPanel();$('query').value=filter;$('kind').value=kind;$('sort').value=sort;$('stars').checked=favorites;inventory();if($('gearB')){$('gearB').selectedIndex=Math.min(1,state.equipment.length-1);compare()}}
  if(tab==='territory')m.insertAdjacentHTML('afterbegin',territory());
  if(tab==='world')m.insertAdjacentHTML('afterbegin',atlas());
  if(tab==='people')m.innerHTML=people();
  if(tab==='plans')m.innerHTML=growth();
  if(tab==='history')m.insertAdjacentHTML('afterbegin',card('저장 진단',pair('현재 기록',state.campaign+' · EP.'+state.turn)+pair('선택지',state.choices.length+'개 · ID 중복 없음')+pair('이미지 경고',problems.size)+btn('audit','이미지 검사')+' '+btn('backup','직전 백업 받기')+' '+btn('restore','백업 확인')+'<input hidden id="restoreInput" type="file" accept=".json"><div id="analysis"></div>'+hint('복구 전 파일을 미리 확인합니다. 서버 복원은 GM이 최신 턴과 대조 후 진행합니다.')));
  if(tab==='hatchery')m.insertAdjacentHTML('beforeend',card('부화와 성장',list(state.hatchery).map(x=>pair(x.name,x.status)).join('')));
  if(tab==='story'&&innerWidth<=1150)m.querySelector('.chapter').insertAdjacentHTML('beforeend',btn('report','턴 결과'));
  if(tab==='territory'){
   const estate=m.querySelector('.estate');
   const nodes=[...estate.children];
   for(const group of new Set(list(state.facilityCatalog).map(x=>x.category))){
    const heading=document.createElement('h3');heading.textContent=group;heading.style.gridColumn='1/-1';estate.append(heading);
    nodes.forEach((n,i)=>{if(state.facilityCatalog[i].category===group)estate.append(n)});
   }
  }
  if(tab==='people'){
   m.querySelectorAll('.person').forEach((el,i)=>{
    const name=state.world.contacts[i].name;
    const records=[...list(state.history),state].filter(s=>JSON.stringify([s.story,s.events,s.episodeDetail?.sections]).includes(name));
    if(records.length)el.insertAdjacentHTML('beforeend',pair('기록상 첫 등장 / 최근 등장','EP.'+records[0].turn+' / EP.'+records.at(-1).turn));
   });
  }
 }
 function plan(){
  if(!$('planner'))return;
  const items=selected.map(id=>state.choices.find(x=>x.id===id)).filter(Boolean);
  const sum=k=>items.reduce((a,x)=>a+(Number.isFinite(x[k])?x[k]:0),0);
  const complete=k=>items.length&&!custom.trim()&&items.every(x=>Number.isFinite(x[k])&&x[k]>=0);
  const warnings=items.filter(a=>list(a.conflicts).some(id=>selected.includes(id))).map(a=>a.title+' · 동시 실행 불가');
  if(sum('goldCost')>state.player.gold)warnings.push('보유 골드 부족');
  if(items.some(x=>x.realm==='real')&&items.some(x=>x.realm==='tower'))warnings.push('세계 간 이동 순서 확인 필요');
  const end=new Date(state.time.replace(' ','T')+'Z');
  end.setUTCMinutes(end.getUTCMinutes()+sum('minutes'));
  const times=complete('minutes')&&Number.isFinite(+end)?sum('minutes')+'분 · 종료 '+end.toISOString().slice(0,16).replace('T',' '):'GM 판정';
  $('planner').innerHTML='<div class="tools">'+btn('save','계획 저장')+btn('load','계획 불러오기')+btn('preset','반복 행동 저장')+btn('reuse','반복 행동 추가')+'</div>'+pair('예상 시간',times)+pair('예상 비용',complete('goldCost')?num(sum('goldCost'))+' G':'GM 판정')+warnings.map(t=>'<p class="red">'+esc(t)+'</p>').join('')+list(state.pending).map((x,i)=>btn('pending','보류 '+(i+1)+' 다시 추가',i)).join('')+(waiting?hint('GM 결과 대기 중입니다. 수정하려면 대기 표시를 해제하세요.'):'');
  [...$('sequence').children].forEach((el,i)=>{el.draggable=!waiting;el.dataset.order=i});
  $('makeCode').disabled=waiting||checking||warnings.some(w=>!w.includes('확인 필요'))||!selected.length&&!allocated()&&!custom.trim();
  $('actions').querySelectorAll('input,button,textarea').forEach(el=>{if(waiting&&!el.closest('#codeArea'))el.disabled=true});
 }
 async function check(){
  if(checking||waiting||$('makeCode').disabled)return false;
  const packet=makePacket();
  const before=fingerprint;checking=true;plan();
  try{
   if(busy){note('동기화가 끝난 뒤 다시 시도하세요.');return false}
   await refresh(true);
   if(before!==fingerprint||$('sync').classList.contains('red')){note('최신 데이터를 확인한 뒤 다시 선택하세요.');return false}
   return tab==='story'&&packet===makePacket()&&!waiting
  }finally{checking=false;plan()}
 }
 function jump(){if(tab!=='story'){tab='story';render()}$('actions').scrollIntoView({block:'start'});}
 document.addEventListener('dragstart',e=>{drag=e.target.closest('[data-order]')?.dataset.order});
 document.addEventListener('dragover',e=>{if(e.target.closest('[data-order]'))e.preventDefault()});
 document.addEventListener('dragend',()=>drag=null);
 document.addEventListener('drop',e=>{const v=e.target.closest('[data-order]')?.dataset.order;if(waiting||drag==null||v==null)return;e.preventDefault();selected.splice(+v,0,selected.splice(+drag,1)[0]);drag=null;renderActions()});
 document.addEventListener('input',e=>{if(e.target.id==='query'){filter=e.target.value;inventory()}});
 document.addEventListener('change',async e=>{
  if(['gearA','gearB'].includes(e.target.id))compare();
  if(['kind','sort','stars'].includes(e.target.id)){kind=$('kind').value;sort=$('sort').value;favorites=$('stars').checked;inventory()}
  if(e.target.id==='restoreInput'&&e.target.files.length){
   const target=$('analysis');
   try{
    const x=JSON.parse(await e.target.files[0].text());
    if(!validate(x)||!valid(x)||x.campaign!==state.campaign)throw Error();
    target.innerHTML=card('복구 전 비교 · EP.'+x.turn,hint(x.title+' · '+x.time)+pair('현재 → 백업','EP.'+state.turn+' → EP.'+x.turn)+['level','gold','hp','mp'].map(k=>pair(k,num(state.player[k])+' → '+num(x.player[k]))).join('')+hint('복구하려면 GM에게 백업 파일과 아래 요청을 전달하세요. 서버에는 아직 변경이 없습니다.'));
    const message=document.createElement('textarea');message.readOnly=true;
    message.value=state.campaign+' 현재 EP.'+state.turn+' 기준으로 첨부한 EP.'+x.turn+' 백업과 최신 main을 비교하고 복구 시 사라질 기록을 알려주세요. 확인 전에는 쓰지 마세요.';
    target.append(message);
   }catch{note('다른 캠페인이거나 잘못된 백업입니다.')}
  }
 });
 document.addEventListener('error',e=>{if(e.target.matches?.('img[data-image]')){problems.add(e.target.dataset.image);e.target.replaceWith(document.createTextNode('이미지 불러오기 실패'))}},true);
 document.addEventListener('click',async e=>{
  if(e.target.closest('#wide')){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{note('이 브라우저는 전체 화면을 지원하지 않습니다.')}return}
  const b=e.target.closest('[data-op]');if(!b||!state)return;
  const {op,v}=b.dataset;
  if(op==='close')$('report').close();
  if(op==='jump')jump();
  if(op==='report')report();
  if(op==='fav'){const a=new Set(read('favorites',[]));if(a.has(v))a.delete(v);else a.add(v);write('favorites',[...a]);inventory()}
  if(op==='save'||op==='preset'){if(write(op,{turn:state.turn,custom,alloc,items:state.choices.filter(a=>selected.includes(a.id)).sort((a,b)=>selected.indexOf(a.id)-selected.indexOf(b.id))}))note('이 브라우저에 저장했습니다.')}
  if(op==='load'||op==='reuse'){
   const x=read(op==='load'?'save':'preset',null);
   if(!x||op==='load'&&x.turn!==state.turn){note('불러올 계획이 없습니다.');return}
   const ids=x.items.map(a=>state.choices.find(t=>t.title===a.title&&t.detail===a.detail)?.id).filter(Boolean);
   if(op==='load'){selected=ids;custom=x.custom;alloc=x.alloc}else{selected=[...new Set([...selected,...ids])];if(x.custom&&!custom.includes(x.custom))custom=[custom,x.custom].filter(Boolean).join('\n')}
   reconcile();render();note('일치하는 행동 '+ids.length+'개 반영 · 실행 전 내용을 확인하세요.')
  }
  if(op==='pending'){const x=state.pending[+v],t=typeof x==='string'?x:JSON.stringify(x);if(!custom.includes(t))custom=[custom,t].filter(Boolean).join('\n');$('custom').value=custom;renderActions()}
  if(op==='restore')$('restoreInput').click();
  if(op==='backup'){const x=read('previous',null);if(!x){note('이 브라우저에서 다음 턴을 받으면 직전 백업이 생깁니다.');return}const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(x)],{type:'application/json'}));a.download='MT-EP'+x.turn+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)}
  if(op==='audit'){const paths=[...new Set(Object.keys(state.images||{}).map(id=>safeImage(id,{})).filter(Boolean))];const target=$('analysis');b.disabled=true;target.textContent='이미지 검사 중…';await Promise.all(paths.map(async p=>{const im=new Image();im.src=p;try{await im.decode();problems.delete(p)}catch{problems.add(p)}}));target.textContent=paths.length+'개 검사 · 경고 '+problems.size+' '+[...problems].join(', ');b.disabled=false}
 });
 return {valid,reconcile,arrival,paint,plan,check};
})();
