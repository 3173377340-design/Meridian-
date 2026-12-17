const $=s=>document.querySelector(s), esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const icon=n=>`<i data-lucide="${n}"></i>`
const btn=(action,label,ico='',cls='',title=label)=>`<button class="${cls}" data-act="${action}" title="${esc(title)}" aria-label="${esc(title)}">${ico?icon(ico):''}${esc(label)}</button>`
const link=(url,text)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`
const tabs=['市场总览','情报流','研究简报','知识库'],icons=['chart-no-axes-combined','radio','newspaper','notebook']
document.documentElement.dataset.theme=localStorage.meridianTheme==='light'?'light':'dark'
let showAverage=localStorage.meridianMA!=='off'
let s,page=0,asset='',span=90,filter='全部',term='',report=0,stories=[],timer,group='自选'
const money=(v,k=asset)=>v.toLocaleString('en-US',{minimumFractionDigits:s.markets[k].digits,maximumFractionDigits:s.markets[k].digits})
const basis=k=>s.markets[k].unit==='%'
const format=(k,v)=>money(v,k)+(basis(k)?'%':'')
const diff=(k,a,b)=>basis(k)?(b-a)*100:(b/a-1)*100
const delta=(k,a,b)=>{
  const v=diff(k,a,b)
  return `<span class="${v>0?'up':v<0?'down':'muted'}">${v>0?'+':''}${v.toFixed(2)}${basis(k)?' bp':'%'}</span>`
}
const failed=k=>!!s.health[k]?.error
const markets=()=>group==='自选'?s.watch:Object.keys(s.markets).filter(k=>group==='全部'||s.markets[k].group===group)
function download(name,text){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\uFEFF',text],{type:'text/plain;charset=utf-8'}))
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function toast(msg){
  const o=$('output');o.hidden=false;o.textContent=msg;clearTimeout(timer);timer=setTimeout(()=>o.hidden=true,3500)
}
async function api(path,text){
  const response=await fetch('/'+path,text===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(typeof text==='object'?text:{text})})
  if(!response.ok)throw Error('本地服务请求失败')
  const data=await response.json()
  if(data.error)throw Error(data.error)
  return data
}
function quote(k){
  const rows=s.data[k]||[],[d,v]=rows.at(-1)||[],star=s.watch.includes(k)
  return `<div class="ticker ${asset===k?'chosen':''}">
    ${btn('watch:'+k,'','star',star?'star':'dim',star?'移出自选':'加入自选')}
    <button data-act="asset:${k}" title="${k} · ${d||'暂无数据'}" aria-pressed="${asset===k}" class="tickerBody">
      <span class="tickerName">${k}<small class="${failed(k)?'late':''}">${d?.slice(5)||''}${failed(k)?(d?' · 缓存':'未更新'):''}</small></span>
      ${rows.length>1?`<canvas class="spark" data-name="${k}" aria-hidden="true"></canvas>`:'<span class="spark muted">–</span>'}<b>${d?format(k,v):'暂无'}</b>
      ${rows.length>1?delta(k,rows.at(-2)[1],v):'<span class="muted">–</span>'}</button></div>`
}
function overview(){
  const keys=markets()
  if(!keys.includes(asset))asset=keys.find(k=>s.data[k]?.length>1)||keys[0]||'沪深 300'
  const rows=(s.data[asset]||[]).slice(-span),meta=s.markets[asset],values=rows.map(r=>r[1])
  const [day,value]=rows.at(-1)||[],r=s.reports[0],hasMA=s.data[asset]?.length>=21
  return `<div class="row filters"><div class="tabs">${['自选','全部',...new Set(Object.values(s.markets).map(m=>m.group))].map(g=>btn('group:'+g,g,g==='自选'?'star':'',group===g?'sel':'')).join('')}</div>
  ${btn('snapshot','保存快照','camera','link')}</div>
  ${keys.length?`<div class="desk">
    <section class="detail"><div class="row"><h2>${asset} <small>${meta.unit}</small></h2>
    <div class="group">${btn('snapshot','','camera','mobileSnapshot','保存市场快照')}${btn('limit','','bell-plus','',`变动提醒 · ${s.limits[asset]}${basis(asset)?' bp':'%'}`)}${rows.length?btn('csv','','download','','导出完整历史 CSV'):''}</div></div>
    <div class="row summary"><div class="group price">${day?`<b>${format(asset,value)}</b> ${rows.length>1?delta(asset,values.at(-2),value):''}`:'暂无数据'}</div>
    <small class="${failed(asset)?'late':''}">${day||''}${failed(asset)?' · '+(day?'缓存 · ':'')+s.health[asset].error:''} · ${link(s.sources[asset],meta.provider+' ↗')}</small></div>
    ${rows.length>1?`<div class="row controls"><div class="tabs period">${[7,30,90,180,365].map(n=>btn('span:'+n,n+'期','',span===n?'sel':'')).join('')}</div>
    ${hasMA?`<button class="average" aria-pressed="${showAverage}" data-act="average" title="20 期简单移动平均线">MA 20</button>`:''}</div>
    <div class="chart"><canvas id="plot" tabindex="0" aria-label="${asset}，${rows[0][0]} 至 ${day} 的走势"></canvas><div class="tip" hidden></div></div>
    <div class="stats"><span>区间变化<b>${delta(asset,values[0],value)}</b></span><span>区间最高<b>${money(Math.max(...values))}</b></span><span>区间最低<b>${money(Math.min(...values))}</b></span><span>观测数<b>${rows.length}</b></span></div>`:
    `<div class="empty">${icon('chart-line')}${day?'首期快照 · 等待下一观测日':s.busy?'同步中':'尚无可用观测'}</div>`}</section>
    <section class="watchlist"><div class="cap"><span>标的 <small>${keys.length}</small></span><span>近 30 期</span><span>最新值</span><span>较上期</span></div><div id="tickers">${keys.map(quote).join('')}</div></section></div>`:
    `<div class="empty">自选为空 ${btn('group:全部','查看全部市场','arrow-right','link')}</div>`}
    <div class="below">${feed()}<aside><div class="row heading"><h2>${icon('newspaper')}研究简报</h2>${btn('page:2','历史','arrow-right','link')}</div>
    ${r?`<div class="brief">${esc(r.slot)}</div>${r.ai&&!r.ai.startsWith('模型未响应')?`<p class="preview">${esc(r.ai)}</p>`:r.facts.split('\n').slice(0,5).map(t=>`<div class="line">${esc(t.replace(/^\[\d+\] /,'').replace(/ · 较 .*? /,' · '))}</div>`).join('')}
    <div class="row">${btn('page:2','查看全文','arrow-right','link')}<small>${r.time.slice(11)} 生成</small></div>`:'等待首份简报'}</aside></div>`
}
function draw(){
  const styles=getComputedStyle(document.documentElement)
  const color=name=>styles.getPropertyValue('--'+name).trim()
  for(const c of document.querySelectorAll('canvas.spark')){
    const vs=(s.data[c.dataset.name]||[]).slice(-30).map(r=>r[1])
    if(vs.length<2)continue
    const lo=Math.min(...vs),hi=Math.max(...vs)
    c.width=144;c.height=48
    const ctx=c.getContext('2d')
    ctx.strokeStyle=color(vs.at(-1)>=vs[0]?'up':'down');ctx.lineWidth=2.6;ctx.lineJoin='round'
    vs.forEach((v,i)=>ctx.lineTo(2+140*i/(vs.length-1),hi===lo?24:44-40*(v-lo)/(hi-lo)));ctx.stroke()
  }
  const cv=$('#plot')
  if(!cv||!s.data[asset])return
  const history=s.data[asset],rows=history.slice(-span),vs=rows.map(r=>r[1])
  // The first visible moving average also needs the preceding 19 observations.
  const ma=vs.map((_,i)=>{
    const end=history.length-vs.length+i+1
    if(!showAverage||history.length<21||end<20)return null
    return history.slice(end-20,end).reduce((total,r)=>total+r[1],0)/20
  })
  const range=vs.concat(ma.filter(v=>v!==null)),lo=Math.min(...range),hi=Math.max(...range)
  const step=Math.max((hi-lo)/4,10**-s.markets[asset].digits)
  const max=(hi+lo)/2+step*2
  const w=cv.clientWidth,h=cv.clientHeight,ratio=devicePixelRatio
  cv.width=w*ratio;cv.height=h*ratio
  const ctx=cv.getContext('2d');ctx.scale(ratio,ratio)
  ctx.font='12px "Segoe UI",sans-serif';ctx.textBaseline='middle'
  const label=Math.ceil(ctx.measureText(money(max)).width)+16,right=w-label-12,bottom=h-32
  const x=i=>4+i*(right-4)/(rows.length-1),y=v=>14+(max-v)*(bottom-22)/(4*step)
  const last=vs.length-1,latest=y(vs[last])
  function line(x1,y1,x2,y2,ink,dash=[]){
    ctx.beginPath();ctx.strokeStyle=ink;ctx.lineWidth=1;ctx.setLineDash(dash)
    ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.setLineDash([])
  }
  ctx.textAlign='center';ctx.fillStyle=color('muted')
  for(let i=0;i<=4;i++){
    const v=max-i*step,py=y(v)
    line(4,py,right,py,color('grid'),[3,4])
    if(Math.abs(py-latest)>18)ctx.fillText(money(v),w-label/2,py)
  }
  const count=Math.min(rows.length,w<430?4:7)
  for(let i=0;i<count;i++){
    const j=Math.round(i*last/(count-1))
    line(x(j),12,x(j),bottom,color('grid'),[2,5])
    ctx.fillText(rows[j][0].slice(5).replace('-','/'),Math.max(18,x(j)),h-11)
  }
  ctx.lineJoin='round';ctx.beginPath();vs.forEach((v,i)=>ctx.lineTo(x(i),y(v)))
  ctx.strokeStyle=color('accent');ctx.lineWidth=2.1;ctx.stroke()
  ctx.lineTo(right,bottom);ctx.lineTo(4,bottom)
  const fill=ctx.createLinearGradient(0,0,0,bottom)
  fill.addColorStop(0,color('area'));fill.addColorStop(1,color('clear'));ctx.fillStyle=fill;ctx.fill()
  ctx.beginPath();ma.forEach((v,i)=>{if(v!==null)ctx.lineTo(x(i),y(v))})
  ctx.strokeStyle=color('ma');ctx.lineWidth=1.55;ctx.stroke()
  line(4,latest,right+10,latest,color('accent'),[3,5])
  ctx.fillStyle=color('accent');ctx.beginPath();ctx.arc(right,latest,4,0,2*Math.PI);ctx.fill()
  ctx.beginPath();ctx.roundRect(w-label,latest-11,label,22,4);ctx.fill()
  ctx.fillStyle=color('on-accent');ctx.fillText(money(vs[last]),w-label/2,latest)
  const tip=$('.tip')
  let cursor=last
  function inspect(i){
    cursor=Math.max(0,Math.min(last,i))
    const px=x(cursor),py=y(vs[cursor])
    tip.hidden=false
    tip.textContent=`${rows[cursor][0]}\n${asset}  ${format(asset,vs[cursor])}`+(ma[cursor]===null?'':`\nMA 20  ${format(asset,ma[cursor])}`)
    tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,px>w/2?px-tip.offsetWidth-12:px+12))+'px'
    tip.parentElement.style.setProperty('--cx',px+'px')
    tip.parentElement.style.setProperty('--cy',py+'px')
  }
  cv.onpointermove=e=>inspect(Math.round((e.offsetX-4)*last/(right-4)))
  cv.onpointerdown=cv.onpointermove
  cv.onkeydown=e=>{
    if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();inspect(cursor+(e.key==='ArrowRight'?1:-1))}
    if(e.key==='Escape')tip.hidden=true
  }
  cv.onblur=cv.onpointerleave=()=>tip.hidden=true
}
function feed(){
  return `<section class="panel"><div class="row heading"><h2>${icon('radio')}全球情报</h2><div class="group">
    <label class="search">${icon('search')}<input id="search" aria-label="搜索原文标题" type="search" placeholder="搜索标题" value="${esc(term)}"></label><select id="source" aria-label="资讯来源">${['全部','我的课题',...s.feeds].map(k=>`<option value="${k}" ${filter===k?'selected':''}>${k==='全部'?'全部来源':k}</option>`).join('')}</select>
    ${btn('topics','','sliders-horizontal','','跟踪课题')}</div></div><div id="items"></div></section>`
}
function list(){
  if(!$('#items'))return
  stories=s.feeds.flatMap(k=>s.data[k]||[]).sort((a,b)=>b.date.localeCompare(a.date))
    .filter(i=>i.title.toLowerCase().includes(term.toLowerCase())&&(filter==='全部'||i.source===filter||
    filter==='我的课题'&&s.topics.some(w=>i.title.toLowerCase().includes(w.toLowerCase()))))
  $('#items').innerHTML=stories.slice(0,page?Infinity:7).map((i,n)=>`<div class="story"><time>${i.date.slice(5)}</time><b class="${i.source==='CoinDesk'?'coin':i.source==='纽约联储'?'':'tech'}">${i.source}</b>${link(i.url,i.title)}${btn('clip:'+n,'','bookmark','','收藏到知识库')}</div>`).join('')||'<p>没有匹配的情报</p>'
  if(!page&&stories.length>7)$('#items').innerHTML+=btn('page:1',`全部 ${stories.length} 条`,'arrow-right','link')
  lucide.createIcons()
}
function facts(r){
  return r.facts.split('\n').map((t,i)=>`<div class="line">${link(r.links[i],t+' ↗')}</div>`).join('')
}
function materials(r){
  return r.facts.split('\n').map((t,i)=>t+'\n'+r.links[i]).join('\n')
}
function reports(){
  const r=s.reports[report]
  if(!r)return btn('snapshot','保存首份快照','camera')
  return `<section class="panel report"><div class="row heading"><select id="history" aria-label="简报历史">${s.reports.map((a,i)=>`<option value="${i}" ${report===i?'selected':''}>${a.slot} · ${a.time.slice(11)}</option>`).join('')}</select>
  <div class="group">${btn('copy','复制研究材料','copy')}${btn('archive','存入知识库','bookmark')}${btn('md','','download','','导出 Markdown')}</div></div>
  <div class="copy">${esc(r.ai||'数据摘要 · 未使用大模型')}</div>${r.errors?.length?`<div class="warn">生成时未更新：${r.errors.join('、')}</div>`:''}${facts(r)}</section>`
}
function notes(){
  return `<section class="panel report"><div class="row heading"><h2>研究记录 · ${s.notes.length}</h2>${btn('note','新建笔记','plus','primary')}</div>`+(s.notes.map(n=>`<div class="line"><div class="row"><time>${n.time}</time><div class="group">${btn('edit:'+n.id,'','pencil','','编辑笔记')}${btn('delete:'+n.id,'','trash-2','','删除笔记')}</div></div><div class="copy">${esc(n.text)}</div></div>`).join('')||`<div class="empty">${icon('notebook')}暂无研究记录</div>` )+'</section>'
}
function render(){
  const focus=document.activeElement?.dataset.act
  const scroll=$('#tickers')?.scrollTop||0
  const done=Object.values(s.health).filter(h=>h.ok&&!h.error).length
  const dark=document.documentElement.dataset.theme==='dark'
  const failures=s.errors?.length||0
  $('nav').innerHTML=tabs.map((t,i)=>btn('page:'+i,t,icons[i],page===i?'active':'')).join('')
  $('#tools').innerHTML=`<span class="connection">${s.connected?'中转站已配置':s.model?'本地模型':'规则模式'}</span>`+
    btn('theme','',dark?'sun':'moon','',dark?'切换浅色模式':'切换深色模式')+btn('alerts','','bell',s.alerts.length?'notice':'',`提醒记录 · ${s.alerts.length}`)+btn('settings','','settings','','研究设置')
  $('main').innerHTML=`<div class="row top"><div class="group title"><h1>${tabs[page]}</h1><small>${s.busy?'同步中':s.updated?'上次同步':'首次同步'} ${s.updated||''}</small></div><div class="group actions">
    ${btn('health',`数据源 ${done}/${Object.keys(s.sources).length}`+(failures&&!s.busy?` · ${failures} 项未更新`:''),'database',failures?'late':'','数据源状态')}${btn('refresh','','refresh-cw',s.busy?'spinning':'','刷新数据，不调用模型')}${btn('ask','研究助手','sparkles','primary')}</div></div>`+
    [overview,feed,reports,notes][page]()
  if($('#tickers'))$('#tickers').scrollTop=scroll
  $('[data-act="refresh"]').disabled=s.busy
  if($('#search')){
    $('#search').oninput=e=>{term=e.target.value;list()}
    $('#source').onchange=e=>{filter=e.target.value;list()}
  }
  if($('#history'))$('#history').onchange=e=>{report=+e.target.value;render()}
  list();draw();lucide.createIcons()
  if(focus&&!dialog.open)$(`[data-act="${CSS.escape(focus)}"]`)?.focus({preventScroll:true})
}
const dialog=$('dialog')
dialog.addEventListener('close',()=>{if($('#key'))$('#key').value=''})
function modal(title,html){
  dialog.innerHTML=`<div class="row heading"><h2 id="dialogTitle">${title}</h2>${btn('close','','x','','关闭')}</div>`+html
  dialog.showModal();lucide.createIcons()
}
async function load(force=true){
  if(!force&&s&&!s.busy){
    const status=await api('status')
    if(!status.busy&&status.updated==s.updated&&status.report==s.reports[0]?.time)return
  }
  const next=await api('state')
  const changed=!s||next.updated!==s.updated||s.busy!==next.busy||next.reports[0]?.time!==s.reports[0]?.time||
    (next.busy&&JSON.stringify(next.health)!==JSON.stringify(s.health))
  if(s&&next.alerts[0]&&next.alerts[0].text!==s.alerts[0]?.text&&localStorage.notify==='yes'&&window.Notification?.permission==='granted'){
    try{new Notification('Meridian · 新提醒',{body:next.alerts[0].text,tag:'meridian'})}catch{toast('新提醒已存入站内记录')}
  }
  if(force||changed){
    if(!force&&document.activeElement===$('#search'))return
    if(!force&&report>0)report=Math.max(0,next.reports.findIndex(r=>r.time===s.reports[report]?.time))
    s=next;render()
  }
}
async function handle(b){
  const [a,v]=b.dataset.act.split(':')
  if(a==='page'){page=+v;report=0;window.scrollTo(0,0)}
  else if(a==='theme'){
    const root=document.documentElement
    root.dataset.theme=root.dataset.theme==='dark'?'light':'dark'
    localStorage.meridianTheme=root.dataset.theme
  }
  else if(a==='average'){showAverage=!showAverage;localStorage.meridianMA=showAverage?'on':'off'}
  else if(a==='group'){group=v;asset='';$('#tickers')?.scrollTo(0,0)}
  else if(a==='watch'){await api('watch',v);return load()}
  else if(a==='csv'){
    const rows=s.data[asset].map(([d,n])=>[d,asset,n,s.markets[asset].unit,s.markets[asset].provider].join(','))
    return download(asset.replace('/','-')+'.csv','date,asset,value,unit,source\r\n'+rows.join('\r\n'))
  }
  else if(a==='md'){
    const r=s.reports[report]
    return download('Meridian '+r.slot+'.md',`# ${r.slot}\n\n${r.time}\n\n${r.ai||'数据摘要'}\n\n${materials(r)}`)
  }
  else if(a==='snapshot'){
    await api('snapshot','');report=0;page=2;await load();window.scrollTo(0,0);return toast('快照已保存，未调用模型')
  }
  else if(a==='health'){
    return modal('数据源状态',`<div class="row"><small>观测日期 / 本机成功同步时间</small>${s.errors?.length&&!s.busy?btn('retry','重试失败项','refresh-cw','link'):''}</div>`+
      Object.keys(s.sources).map(k=>{
        const h=s.health[k],rows=s.data[k],d=s.markets[k]?rows?.at(-1)?.[0]:rows?.[0]?.date.slice(0,10)
        return `<div class="line row"><span>${link(s.sources[k],k+' ↗')}<br><small>${d||'暂无'}</small></span><div class="right"><span class="${h?.error?'late':'up'}">${h?.error||(h?.ok?'已同步':'等待中')}</span><br><small>${h?.ok||'尚未成功'}</small></div></div>`
      }).join(''))
  }
  else if(a==='limit')return modal(asset+' · 变动提醒',`<label>较上一期绝对变化（${basis(asset)?'基点 bp':'%'}，0 为关闭）<input id="threshold" type="number" required min="0" max="10000" step="any" value="${s.limits[asset]}"></label>${btn('setlimit','保存','check','primary')}`)
  else if(a==='setlimit'){
    const input=$('#threshold')
    if(!input.reportValidity())return
    await api('limit',{text:asset,value:input.valueAsNumber});dialog.close();await load();return toast('提醒阈值已更新')
  }
  else if(a==='span')span=+v
  else if(a==='asset')asset=v
  else if(a==='close')return dialog.close()
  else if(a==='refresh'||a==='retry'){b.disabled=true;dialog.close();await api(a,'');return load()}
  else if(a==='notify'){
    if(localStorage.notify==='yes')localStorage.notify='no'
    else if(window.Notification&&await Notification.requestPermission()==='granted')localStorage.notify='yes'
    else return alert('浏览器未授予通知权限，仍保留站内提醒。')
    dialog.close();return toast(localStorage.notify==='yes'?'浏览器通知已开启':'浏览器通知已关闭')
  }
  else if(a==='alerts')return modal('提醒记录',`${btn('notify',localStorage.notify==='yes'?'关闭浏览器通知':'开启浏览器通知','bell','link')}`+(s.alerts.map(i=>`<div class="line"><small>${i.time}</small><p>${esc(i.text)}</p></div>`).join('')||'暂无提醒'))
  else if(a==='topics')return modal('跟踪标题关键词',`<input id="field" placeholder="多个关键词用逗号分隔" value="${esc(s.topics.join(', '))}">${btn('save:topics','保存课题','check','primary')}`)
  else if(a==='settings'){
    const c=s.relay
    return modal('研究设置 · 云端中转站',`<br>
    <label>Base URL<input id="base" type="url" value="${esc(c.base)}" placeholder="https://api.example.com/v1"></label>
    <label>协议 <select id="wire"><option value="responses">Responses</option><option value="chat/completions" ${c.wire==='chat/completions'?'selected':''}>Chat Completions</option></select></label>
    <input aria-label="模型名" id="model" value="${esc(c.model)}" placeholder="模型名">
    <label>API Key<input type="password" id="key" autocomplete="off" placeholder="${s.connected?'已加密保存，留空保留':'仅保存在当前 Windows 账户'}"></label>
    <label><input style="width:auto" type="checkbox" id="auto" ${c.auto?'checked':''}> 自动生成 AI 晨报和晚报（08:00 / 20:00）</label>
    <p class="muted">测试、研究和自动简报可能计费。研究请求发送问题、市场快照和资讯标题，不含知识库。</p>
    <p id="status" class="copy" role="status"></p><div class="group">${btn('test','测试连接','plug')}${btn('relay','保存设置','check','primary')}${s.connected?btn('disconnect','清除密钥','trash-2'):''}</div>
    <details><summary>本地 Ollama</summary><input id="field" value="${esc(s.model)}" placeholder="模型名，留空使用规则摘要">${btn('save:model','切换到本地并清除云端密钥')}</details>`)
  }
  else if(a==='test'||a==='relay'){
    const status=$('#status')
    const payload={base:$('#base').value,model:$('#model').value,wire:$('#wire').value,key:$('#key').value,auto:$('#auto').checked}
    b.disabled=true;status.textContent=a==='test'?'正在测试…':'正在保存…'
    try{
      await api(a,payload)
      if(a==='test'){status.textContent='测试成功，模型已响应。';return}
      dialog.close();await load();toast('中转站设置已保存')
    }catch(err){status.textContent=err.message}finally{b.disabled=false}
    return
  }
  else if(a==='disconnect'){
    if(!confirm('清除中转站密钥并停用自动 AI 简报？'))return
    await api('disconnect','');dialog.close();return load()
  }
  else if(a==='note')return modal('研究笔记',`<textarea id="field" placeholder="假设、证据、反例与复盘时间"></textarea>${btn('save:note','保存','save','primary')}`)
  else if(a==='edit')return modal('编辑笔记',`<textarea id="field">${esc(s.notes.find(n=>n.id===v).text)}</textarea>${btn('update:'+v,'保存','check','primary')}`)
  else if(a==='update'){
    if(!$('#field').value.trim())return $('#field').focus()
    await api('edit',{id:v,text:$('#field').value});dialog.close();return load()
  }
  else if(a==='ask')return modal('研究助手 · 最新快照',s.model||s.connected?`<small>${esc(s.connected?s.relay.model:s.model)}</small><textarea id="question">根据最新观测分析 ${asset} 的变化，列出反证和需要补充的数据。</textarea>${btn('run','开始分析','sparkles','primary')}<div id="answer"></div>`:`<p class="copy">尚未配置模型。当前可复制最近简报的原始材料。</p>${btn('settings','配置中转站','settings','primary')}${s.reports.length?btn('latest','复制最新材料','copy'):''}`)
  else if(a==='run'){
    b.disabled=true;b.textContent='分析中…'
    const q=$('#question').value
    try{
      const r=await api('ask',q)
      if(b.isConnected)$('#answer').innerHTML=`<textarea id="field">${esc(q+'\n'+r.answer+'\n'+materials(r))}</textarea>${btn('save:note','保存研究')}${facts(r)}`
    }finally{b.disabled=false;b.textContent='开始分析'}
    return
  }else if(a==='copy'||a==='latest'){
    await navigator.clipboard.writeText('请基于下列材料分析跨市场变化，标注日期、证据和反例，不把相关性视为因果。\n'+materials(s.reports[a==='latest'?0:report]))
    dialog.close();return toast('已复制研究材料')
  }else{
    if(a==='save'){
      const text=$('#field').value
      if(v==='note'&&!text.trim())return $('#field').focus()
      await api(v,text);dialog.close()
      if(v==='topics')filter='我的课题'
    }else if(a==='clip')await api('note',stories[v].title+'\n'+stories[v].date+' '+stories[v].url)
    else if(a==='archive')await api('note',s.reports[report].slot+'\n'+s.reports[report].ai+'\n'+materials(s.reports[report]))
    else if(a==='delete'){
      if(!confirm('删除这条研究记录？'))return
      await api('delete',v)
    }
    toast(a==='delete'?'已删除':'已保存到本机');return load()
  }
  render()
}
document.onclick=e=>{
  const b=e.target.closest('[data-act]')
  if(b)handle(b).catch(err=>{if(dialog.open)alert(err.message);else toast(err.message);b.disabled=false})
}
window.onresize=draw
load().catch(()=>toast('本地服务连接失败'))
setInterval(()=>{if((!document.hidden||localStorage.notify==='yes')&&!dialog.open)load(false).catch(()=>toast('本地服务已断开'))},15000)
