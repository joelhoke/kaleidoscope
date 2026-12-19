import {CellEditor} from './cell-editor.ts'
import {angle} from './chamber.ts'
import './styles.css'
import './styles-extra.css'
import './optics.css'
import {Instrument} from './scene.ts'
import {all, el, escapeText, icon, paletteOption, scaffold, tool} from './layout.ts'
import {loadLibrary,saveLibrary,savePosition} from './storage.ts'
import {change, clamp, colorsAt, controls, copy, duration, front, initialLibrary, keyAt, limits, names, palettes, parseProject, randomize, removeKey, sample, setKey, snap, tracks, wrap,
  type CameraPose, type Entry, type Library, type Slider, type Study, type Track, type Values} from './study.ts'
import {exportDialog} from './export.ts'
import {paletteEditor} from './palette-editor.ts'

scaffold()
const button=(id:string)=>el<HTMLButtonElement>('#'+id)
const input=(id:string)=>el<HTMLInputElement>('#'+id)
const on=(id:string,fn:(e:MouseEvent)=>void)=>{button(id).onclick=fn}
const pressed=(id:string,v:boolean)=>button(id).setAttribute('aria-pressed',String(v))
const app=el('#app'),stage=el('#stage'),art=el<HTMLCanvasElement>('#art'),ruler=el('#ruler')
const modal=el<HTMLDialogElement>('#modal'),popover=el('#popover'),tooltip=el('#tooltip'),toast=el('#toast')
let lib:Library,storageError=false
try {lib=loadLibrary()} catch {lib=initialLibrary();storageError=true}
const current=()=>lib.entries.find(e=>e.id===lib.current)!
let entry=current(),study=entry.edit,time=entry.time,playing=entry.playing
let loop=true,speed=1,live=false,dirty=true,modalPaused=false,exporting=false
let prevTick=performance.now(),lastSave=0,saveTimer=0,toastTimer=0,tipTimer=0,liveTimer=0
let scene:Instrument,thumbScene:Instrument,cell:CellEditor
let orbitMode=study.style!=='flat'
const thumbs=new Map<string,string>()
const thumbCanvas=document.createElement('canvas')
let past:Study[]=[],future:Study[]=[]
const triangles=['60° · 60° · 60°','45° · 45° · 90°','30° · 60° · 90°']
const motionLabel={outward:'Outward wave',inward:'Contracting ring',duet:'Twin pulse'}
function message(s:string,ms=2500){
  toast.hidden=false;toast.textContent=s;clearTimeout(toastTimer)
  toastTimer=window.setTimeout(()=>toast.hidden=true,ms)
}
function tip(b:HTMLElement,s:string) {b.dataset.tip=s;b.setAttribute('aria-label',s)}
function hideTip(){clearTimeout(tipTimer);tooltip.hidden=true}
document.addEventListener('pointerover',e=>{
  const target=(e.target as HTMLElement).closest<HTMLElement>('[data-tip]')
  if(!target||target.contains(e.relatedTarget as Node)||e.pointerType==='touch'||modal.open) return
  hideTip()
  tipTimer=window.setTimeout(()=>{
    const r=target.getBoundingClientRect()
    if(!target.matches(':hover')||!r.width||!target.dataset.tip) return
    tooltip.textContent=target.dataset.tip;tooltip.hidden=false
    const y=r.bottom+8+tooltip.offsetHeight<innerHeight?r.bottom+8:r.top-tooltip.offsetHeight-8
    tooltip.style.top=y+'px'
    tooltip.style.left=clamp((r.left+r.right-tooltip.offsetWidth)/2,8,innerWidth-tooltip.offsetWidth-8)+'px'
  },430)
})
document.addEventListener('pointerout',e=>{if((e.target as HTMLElement).closest('[data-tip]'))hideTip()})
document.addEventListener('pointerdown',e=>{
  hideTip()
  if(!popover.contains(e.target as Node) && !(e.target as HTMLElement).closest('[aria-haspopup=menu]')) closeMenu()
})
document.addEventListener('wheel',hideTip)
function closeMenu(){popover.hidden=true;popover.innerHTML='';popover.dataset.owner=''}
function menu(anchor:HTMLElement,items:{text:string,fn:()=>void,active?:boolean}[],wide=0) {
  hideTip()
  if(!popover.hidden&&anchor.id&&popover.dataset.owner===anchor.id){closeMenu();return}
  popover.dataset.owner=anchor.id
  popover.innerHTML=items.map(x=>`<button role="menuitem" class="${x.active?'selected':''}">${x.text}${x.active?icon('Check',15):''}</button>`).join('')
  popover.style.minWidth=(wide||135)+'px';popover.hidden=false
  const r=anchor.getBoundingClientRect()
  const top=r.bottom+popover.offsetHeight+15<innerHeight?r.bottom+7:r.top-popover.offsetHeight-7
  popover.style.top=Math.max(6,top)+'px'
  popover.style.left=clamp(r.right-popover.offsetWidth,7,innerWidth-popover.offsetWidth-7)+'px'
  all('button',popover).forEach((b,i)=>b.onclick=()=>{closeMenu();anchor.focus({preventScroll:true});items[i].fn()})
  el('button',popover).focus({preventScroll:true})
}
popover.onkeydown=e=>{
  if(!['ArrowDown','ArrowUp'].includes(e.key))return
  e.preventDefault()
  const buttons=all('button',popover)
  buttons[(buttons.indexOf(document.activeElement as HTMLElement)+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus()
}
function dialog(title:string,contents:string,type=''){
  closeMenu();hideTip()
  modalPaused=true
  modal.className=type
  modal.innerHTML=`<div class="modal-heading"><h1 id="modal-title">${title}</h1>${tool('close-modal','X','Close dialog',19)}</div>${contents}`
  on('close-modal',()=>modal.close())
  if(!modal.open)modal.showModal()
}
modal.oncancel=e=>{if(exporting)e.preventDefault()}
modal.onclick=e=>{if(e.target===modal&&!exporting){
  const r=modal.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) modal.close()
}}
modal.onclose=()=>{modalPaused=false;prevTick=performance.now()}
function askText(title:string,label:string,initial:string,confirm:string,submit:(v:string)=>void,desc=''){
  dialog(title,`<form class="name-form">${desc?`<p>${desc}</p>`:''}<label>${label}
    <input id="name-input" required type="text" autocomplete="off" maxlength="80" value="${escapeText(initial)}"></label>
    <footer><button type="button" class="btn quiet" id="cancel-name">Cancel</button><button class="btn primary" type="submit">${confirm}</button></footer></form>`)
  input('name-input').focus();input('name-input').select()
  on('cancel-name',()=>modal.close())
  el<HTMLFormElement>('form',modal).onsubmit=e=>{
    e.preventDefault()
    const v=input('name-input').value.trim()
    if(!v)return
    modal.close();submit(v)
  }
}
function confirmAction(title:string,detail:string,action:string,fn:()=>void){
  dialog(title,`<p>${detail}</p><footer><button class="btn quiet" id="cancel-action">Cancel</button><button class="btn primary" id="confirm">${action}</button></footer>`)
  on('cancel-action',()=>modal.close());on('confirm',()=>{modal.close();fn()})
}
function save(){
  clearTimeout(saveTimer)
  entry.edit=study;entry.time=time;entry.playing=playing
  lastSave=performance.now()
  try{
    if(storageError)throw Error()
    saveLibrary(lib)
    if(el('#saved span').textContent!=='Saved')el('#saved').innerHTML=icon('CloudCheck',16)+'<span>Saved</span>'
    el('#saved').dataset.tip='Autosaved in this browser'
  }catch{
    el('#saved').innerHTML=icon('CircleAlert',16)+'<span>Unsaved</span>'
    el('#saved').dataset.tip='Storage unavailable. Export a project file to keep this study.'
  }
}
function schedule(){
  entry.edit=study;entry.time=time;entry.playing=playing
  clearTimeout(saveTimer)
  saveTimer=window.setTimeout(save,180)
}
function push(){
  past.push(copy(study));if(past.length>80)past.shift()
  future=[]
  historyState()
}
function historyState(){
  button('undo').disabled=!past.length;button('redo').disabled=!future.length
}
function undo(reverse=false){
  const from=reverse?future:past,to=reverse?past:future
  if(!from.length)return
  to.push(copy(study));study=from.pop()!
  refresh();schedule()
}
on('undo',()=>undo());on('redo',()=>undo(true))
const changed=(e:Entry)=>JSON.stringify(e.edit)!==JSON.stringify(e.original)
function thumb(s:Study,force=false){
  const k=JSON.stringify(s)
  if(!force&&thumbs.has(k))return thumbs.get(k)!
  if(!scene)return ''
  if(!thumbScene){thumbScene=new Instrument(thumbCanvas,true);thumbScene.size(180,180)}
  const pose=copy(s)
  if(pose.motion==='duet') pose.values.camera.zoom*=1.015
  thumbScene.draw(pose,pose.motion==='outward'?2.65:0)
  const url=thumbCanvas.toDataURL('image/webp',.91)
  if(thumbs.size>32)thumbs.clear()
  thumbs.set(k,url)
  return url
}
function renderQuick(){
  const nav=el('#quick-studies')
  const list=lib.entries.slice(0,3)
  if(!list.includes(entry))list.push(entry)
  nav.innerHTML=list.map(e=>`<button class="thumb" aria-label="Open ${escapeText(e.edit.name)}" data-tip="${escapeText(e.edit.name)}" aria-pressed="${e===entry}">
    <img draggable="false" src="${thumb(e.edit)}" alt=""></button>`).join('')+
    `<button class="thumb new" id="create-study" aria-label="New study" data-tip="New study">${icon('Plus',21)}</button>`
  all('.thumb:not(.new)',nav).forEach((b,i)=>b.onclick=()=>go(list[i]))
  on('create-study',newStudy)
}
function go(to:Entry,force=false){
  if(entry===to&&!force){if(modal.open)modal.close();return}
  if(modal.open)modal.close()
  if(cell?.editing)cell.toggle(false)
  if(!force)save()
  closeMenu();hideTip()
  lib.current=to.id;entry=to;study=to.edit
  time=live?0:to.time;playing=live||to.playing;orbitMode=study.style!=='flat';prevTick=performance.now()
  past=[];future=[]
  refresh();renderQuick();save()
  if(live)showLive()
}
function addStudy(s:Study,t=0,play=true){
  save()
  const to={id:crypto.randomUUID(),original:copy(s),edit:copy(s),time:t,playing:play}
  lib.entries.push(to);go(to)
}
function saveAs(){
  askText('Save as new study','Study name',(study.name+' variation').slice(0,80),'Save study',name=>{
    const s=copy(study);s.name=name
    entry.edit=study=copy(entry.original)
    addStudy(s,time,playing)
    message('Saved “'+name+'” in this browser')
  },'Your current settings, camera, and keyframes will be saved together. The source study will return to its saved version.')
}
function newStudy(){
  const presets=initialLibrary().entries
  dialog('New study',`<p>Choose a starting motion.</p><div class="templates">${presets.map(p=>
    `<button type="button" class="template"><img src="${thumb(p.edit)}" alt=""><span>${motionLabel[p.edit.motion]}</span></button>`).join('')}</div>
    <footer><button id="empty" class="btn quiet">${icon('Plus',16)}Start empty</button><div class="flex"></div><button id="import-new" class="btn">${icon('FolderOpen')}Import project</button></footer>`,'library')
  all('.template',modal).forEach((b,i)=>b.onclick=()=>askText('New study','Study name','Untitled study','Create study',name=>{
    addStudy({...copy(presets[i].edit),name})
  }))
  on('empty',()=>askText('Empty chamber','Study name','Untitled study','Create study',name=>{
    const s=copy(presets[0].edit)
    s.pieces=[];s.name=name;s.values.tumble=0
    addStudy(s,0,false);tab(false);cell.toggle(true)
  }))
  on('import-new',()=>input('file-input').click())
}
function library(){
  save()
  dialog('Study library',`<div class="library-summary">${lib.entries.length} studies saved in this browser</div><div class="library-list">${lib.entries.map((e,i)=>
    `<div class="library-row ${entry===e?'active':''}"><button class="open-entry"><img class="mini" src="${thumb(e.edit)}" alt="">
      <span class="entry-name"><strong class="ellip">${escapeText(e.edit.name)}</strong><small>${motionLabel[e.edit.motion]} · ${e.edit.mirrors===3?'Three mirrors':'Two mirrors'}${changed(e)?' · Edited':''}</small></span>
      ${entry===e?icon('Check',17):''}</button>${tool('rename-'+i,'Pencil','Rename study',15)}
      ${i>2?tool('delete-'+i,'Trash2','Delete study',15):''}</div>`).join('')}</div>
    <footer class="lib-footer"><button id="import" class="btn quiet">${icon('FolderOpen',16)}Import project</button><div class="flex"></div>
    ${changed(entry)?'<button id="commit" class="btn">'+icon('Save',15)+'Save changes</button>':''}
    <button id="new-study" class="btn primary">${icon('Plus',16)}New study</button></footer>`,'library')
  all('.open-entry',modal).forEach((b,i)=>{
    const e=lib.entries[i]
    b.onclick=()=>go(e)
    on('rename-'+i,()=>askText('Rename study','Study name',e.edit.name,'Rename',name=>{
      e.edit.name=e.original.name=name
      if(e===entry)past.concat(future).forEach(s=>s.name=name)
      save();refresh();renderQuick()
    }))
    if(i>2)on('delete-'+i,()=>confirmAction('Delete study?','“'+escapeText(e.edit.name)+'” and its keyframes will be removed from this browser.','Delete',()=>{
      lib.entries.splice(i,1)
      if(entry===e)go(lib.entries[0],true)
      else {save();renderQuick()}
    }))
  })
  on('import',()=>input('file-input').click());on('new-study',newStudy)
  if(changed(entry)) on('commit',()=>{entry.original=copy(study);save();modal.close();renderQuick();message('Saved changes to “'+study.name+'”')})
}
input('file-input').onchange=async()=>{
  const file=input('file-input').files?.[0]
  if(!file)return
  input('file-input').value=''
  try {
    if(file.size>2_000_000)throw Error('Project file is too large.')
    const imported=parseProject(JSON.parse(await file.text()))
    addStudy(imported.study,imported.time,false);message('Project imported as a new study')
  }catch{
    dialog('Import failed','<p>Choose a valid Kaleidoscope v1 JSON file. Your studies are unchanged.</p><footer><button class="btn primary" id="retry">Choose file</button></footer>')
    on('retry',()=>input('file-input').click())
  }
}
on('library',library);on('save-as',saveAs)
on('reset',()=>{
  if(!changed(entry)&&JSON.stringify(study)===JSON.stringify(entry.original)){seek(0);return}
  push();study=copy(entry.original);time=0;refresh();renderQuick();save();message('Restored saved study')
})
on('export',()=>{
  save()
  exportDialog({study:copy(study),time,dialog,modal,on,close:()=>modal.close(),busy:b=>{exporting=b},message})
})
function format(k:Slider,n:number) {
  return k==='spacing'?n.toFixed(2)+'×':k==='phase'||k==='rotation'?Math.round(n)+'°':k==='symmetry'?String(Math.round(n)):Math.round(n)+'%'
}
const updatePalette=paletteEditor({
  begin:()=>push(),pause:()=>autoPause('palette'),message,
  change:colors=>edit('palette',colors)
})
function updateValues(v:Values) {
  for(const k of controls){
    if(k==='palette'){
      updatePalette(v.palette)
      continue
    }
    const [min,max]=limits[k]
    const c=input(k),x=v[k]
    if(c.dataset.value!==String(x)){
      c.dataset.value=String(x);c.value=String(x);c.style.setProperty('--amount',(x-min)/(max-min)*100+'%')
      button('value-'+k).textContent=format(k,x)
    }
  }
  const mirrorText=angle(v.symmetry)
  if(el('#mirror-angle').textContent!==mirrorText) el('#mirror-angle').textContent=mirrorText
  const zoom=Math.round(v.camera.zoom*100)+'%'
  if(button('zoom').textContent!==zoom)button('zoom').textContent=zoom
}
function keyStates(){
  for(const k of tracks){
    const node=button('key-'+k),active=!!keyAt(study,k,time),tracked=!!study.tracks[k]
    if(node.dataset.status===String(active)+String(tracked))continue
    node.dataset.status=String(active)+String(tracked)
    node.classList.toggle('marked',tracked)
    pressed('key-'+k,active)
    tip(node,(active?'Remove ':'Add ')+names[k].toLowerCase()+' keyframe')
  }
}
function refresh(){
  dirty=true
  entry.edit=study
  el('#title').textContent=study.name
  input('seed').value=String(study.seed)
  pressed('two',study.mirrors===2);pressed('three',study.mirrors===3)
  el('[data-param="symmetry"]').hidden=study.mirrors===3
  el('#triangle-settings').hidden=study.mirrors===2
  el('#triangle span').textContent=triangles[study.triangle]
  el('#animation span').textContent=motionLabel[study.motion]
  pressed('flat',study.style==='flat')
  pressed('hold-pieces',study.holdPieces)
  button('hold-pieces').innerHTML=icon(study.holdPieces?'Lock':'LockOpen',15)
  if(study.style==='flat')orbitMode=false
  pressed('orbit',orbitMode)
  tip(button('orbit'),orbitMode?'Turn the barrel':'Orbit in 3D')
  el('#gesture').textContent=orbitMode?'Drag to orbit':'Drag to turn'
  art.setAttribute('aria-label',orbitMode?'Drag to orbit. Scroll to zoom.':'Drag to turn the barrel. Scroll to zoom.')
  el('#depth-hint').textContent=study.style==='flat'?'Select a depth style to orbit the reflections in 3D.':'Drag to orbit. Use the front view button to recenter.'
  el('[data-param="depth"]').hidden=study.style==='flat'
  cell?.sync()
  pressed('relief',study.style==='relief');pressed('shells',study.style==='shells')
  for (const k of controls) {
    const b=button('lock-'+k),locked=study.locks.includes(k)
    b.innerHTML=icon(locked?'Lock':'LockOpen',15)
    pressed('lock-'+k,locked);tip(b,(locked?'Unlock ':'Lock ')+names[k].toLowerCase()+(locked?'':' during reroll'))
  }
  updateValues(sample(study,time));historyState();playState();markers();keyStates();timeline()
}
function autoPause(k:Track) {
  if(study.tracks[k]){setPlaying(false);time=wrap(snap(time))}
}
function edit<K extends Track>(k:K,value:Values[K]){
  change(study,k,time,value)
  dirty=true;updateValues(sample(study,time));schedule()
  if(study.tracks[k]){keyStates();markers()}
}
function toggleKey(k:Track){
  setPlaying(false)
  time=wrap(snap(time))
  push()
  if(keyAt(study,k,time)){removeKey(study,k,time);message(names[k]+' keyframe removed',1100)}
  else {setKey(study,k,time,sample(study,time)[k]);message(names[k]+' keyed at '+formatTime(time),1600)}
  refresh();save()
}
for(const key of tracks)on('key-'+key,()=>toggleKey(key))
for(const key of controls){
  on('lock-'+key,()=>{
    push()
    study.locks=study.locks.includes(key)?study.locks.filter(k=>k!==key):[...study.locks,key]
    refresh();schedule()
  })
  if(key==='palette')continue
  const c=input(key)
  let editing=false
  c.oninput=()=>{
    if(!editing){push();autoPause(key);editing=true}
    edit(key,Number(c.value))
  }
  c.onchange=()=>{editing=false}
  c.onblur=()=>{editing=false}
  on('value-'+key,()=>{
    const [min,max,step]=limits[key]
    askText('Set '+names[key].toLowerCase(),`${names[key]} (${min} – ${max})`,String(Number(c.value)),'Apply',v=>{
      const val=Number(v.replace(/[°×%]/g,''))
      if(!Number.isFinite(val)){message('Enter a numeric value');return}
      push();autoPause(key);edit(key,clamp(Math.round(val/step)*step,min,max))
    })
  })
}
function selectPalette(value:Values['palette']){
  push();autoPause('palette');edit('palette',value)
  if(Array.isArray(value))el('#custom-palette').scrollIntoView({block:'nearest'})
}
on('customize-palette',()=>selectPalette(colorsAt(study,time)))
on('swap-palette',()=>{
  const colors=colorsAt(study,time)
  selectPalette([...colors.slice(3),...colors.slice(0,3)])
})
on('palette',()=>{
  const value=sample(study,time).palette
  const custom=Array.isArray(value)?value:study.lastCustom??colorsAt(study,time)
  menu(button('palette'),[...palettes.map((_,i)=>({text:paletteOption(i),active:i===value,fn:()=>{
    if(i!==sample(study,time).palette)selectPalette(i)
  }})),{text:paletteOption(custom),active:Array.isArray(value),fn:()=>{
    if(!Array.isArray(sample(study,time).palette))selectPalette(custom)
    else el('#custom-palette').scrollIntoView({block:'nearest'})
  }}],button('palette').offsetWidth)
})
function tab(motion:boolean){
  pressed('motion-tab',motion);pressed('optics-tab',!motion)
  el('#motion-pane').hidden=!motion;el('#optics-pane').hidden=motion
  el('.inspector-body').scrollTop=0
  dirty=true
}
on('motion-tab',()=>tab(true));on('optics-tab',()=>tab(false))
for(const n of [2,3] as const)on(n===2?'two':'three',()=>{
  if(study.mirrors===n)return
  push();study.mirrors=n;refresh();schedule()
})
on('hold-pieces',()=>{push();study.holdPieces=!study.holdPieces;refresh();schedule()})
on('triangle',()=>menu(button('triangle'),triangles.map((text,i)=>({text,active:i===study.triangle,fn:()=>{
  push();study.triangle=i;refresh();schedule()
}})),button('triangle').offsetWidth))
on('animation',()=>menu(button('animation'),(Object.keys(motionLabel) as Study['motion'][]).map(motion=>({text:motionLabel[motion],active:study.motion===motion,fn:()=>{
  push();study.motion=motion;refresh();schedule()
}})),button('animation').offsetWidth))
for(const style of ['flat','relief','shells'] as const)on(style,()=>{
  if(style===study.style)return
  push();study.style=style;orbitMode=style!=='flat';refresh();schedule()
})
function reroll(n:number) {
  if(study.locks.length===controls.length&&study.holdPieces){input('seed').value=String(study.seed);message('Unlock a control to generate a variation');return}
  push();randomize(study,n);refresh();schedule()
}
on('reroll',()=>reroll(Math.floor(10000+Math.random()*90000)))
input('seed').onchange=()=>{
  const seed=input('seed').value.trim()
  if(!/^\d{1,9}$/.test(seed)){input('seed').value=String(study.seed);message('Enter a seed from 0 to 999999999');return}
  reroll(Number(seed))
}
input('seed').onkeydown=e=>{
  if(e.key==='Enter')input('seed').blur()
  if(e.key==='Escape'){input('seed').value=String(study.seed);input('seed').blur()}
}

function playState(){
  button('play').innerHTML=icon(playing?'Pause':'Play',17,true)
  tip(button('play'),(playing?'Pause':'Play')+'  ·  Space')
  pressed('loop',loop)
  el('#speed span').textContent=String(speed)+'×'
}
function formatTime(t:number){
  return '00:'+t.toFixed(2).padStart(5,'0')
}
function timeline(){
  const now=formatTime(time)
  button('current').textContent=now
  ruler.style.setProperty('--progress',(time/duration*100)+'%')
  ruler.setAttribute('aria-valuenow',time.toFixed(3))
  ruler.setAttribute('aria-valuetext',now)
  if(Object.keys(study.tracks).length){keyStates();updateValues(sample(study,time))}
}
function markers(){
  const times=[...new Set(tracks.flatMap(k=>study.tracks[k]?.map(f=>f.time)??[]))].sort((a,b)=>a-b)
  el('#markers').innerHTML=times.map((t,i)=>{
    const label=tracks.filter(k=>keyAt(study,k,t)).map(k=>names[k]).join(', ')+' · '+formatTime(t)
    return `<button class="marker" id="mark-${i}" style="left:${100*t/duration}%" aria-label="${label}" data-tip="${label}"></button>`
  }).join('')
  times.forEach((t,i)=>on('mark-'+i,()=>seek(t)))
}
function setPlaying(v:boolean){
  playing=v;prevTick=performance.now()
  if(playing&&time>=duration)time=0
  playState();schedule()
}
function seek(t:number){
  setPlaying(false);time=clamp(snap(t),0,duration)
  timeline();dirty=true;schedule()
}
function step(direction:number){
  seek(wrap(snap(time)+direction/30))
}
function scrub(e:PointerEvent){
  const rect=ruler.getBoundingClientRect()
  seek((e.clientX-rect.x)/rect.width*duration)
}
ruler.onpointerdown=e=>{
  if(e.button!==0||(e.target as HTMLElement).closest('.marker'))return
  e.preventDefault();ruler.setPointerCapture(e.pointerId);scrub(e)
}
ruler.onpointermove=e=>{if(ruler.hasPointerCapture(e.pointerId))scrub(e)}
on('play',()=>setPlaying(!playing));on('back',()=>step(-1));on('forward',()=>step(1))
on('loop',()=>{loop=!loop;playState();message(loop?'Looping on':'Stop at the end of this loop',1400)})
on('speed',()=>menu(button('speed'),[.25,.5,1,1.5,2].map(n=>({
  text:n+'×',active:speed===n,fn:()=>{speed=n;playState()}
}))))
on('current',()=>{
  seek(time)
  askText('Go to time','Seconds (0 – 12)',String(Number(time.toFixed(3))),'Go to time',v=>{
    const secs=Number(v.replace(/^00:/,''))
    if(!Number.isFinite(secs)){message('Enter a time in seconds');return}
    seek(secs)
  })
})
on('add-key',()=>{
  seek(time)
  menu(button('add-key'),tracks.map(k=>({
    text:icon(k==='camera'?'Camera':'Diamond',15,!!keyAt(study,k,time))+(keyAt(study,k,time)?'Remove ':'')+names[k],
    fn:()=>toggleKey(k)
  })),175)
})
on('toggle-guides',()=>{scene.guides=!scene.guides;pressed('toggle-guides',scene.guides);dirty=true})
on('orbit',()=>{
  orbitMode=!orbitMode
  if(orbitMode&&study.style==='flat'){push();study.style='relief';tab(true);schedule()}
  refresh()
})
let orbit:{x:number,y:number,camera:CameraPose,moved:boolean,rotation:number,orbit:boolean}|null=null
art.onpointerdown=e=>{
  if(live||e.button!==0)return
  art.setPointerCapture(e.pointerId)
  const v=sample(study,time)
  orbit={x:e.clientX,y:e.clientY,camera:v.camera,rotation:v.rotation,orbit:orbitMode,moved:false}
  art.classList.add('dragging')
}
art.onpointermove=e=>{
  if(!orbit||!art.hasPointerCapture(e.pointerId))return
  const dx=e.clientX-orbit.x,dy=e.clientY-orbit.y
  if(!orbit.moved){
    if(Math.hypot(dx,dy)<2)return
    push();autoPause(orbit.orbit?'camera':'rotation');orbit.moved=true
  }
  if(!orbit.orbit){
    const degrees=orbit.rotation+(dx-dy*.3)*.22
    edit('rotation',((degrees+180)%360+360)%360-180)
    return
  }
  const start=orbit.camera
  edit('camera',{yaw:clamp(start.yaw+dx*.32,-80,80),pitch:clamp(start.pitch+dy*.32,-80,80),zoom:start.zoom})
}
art.onlostpointercapture=()=>{orbit=null;art.classList.remove('dragging')}
let lastZoom=-Infinity
function zoom(factor:number,fromWheel=false){
  const cam=sample(study,time).camera
  if(!fromWheel||performance.now()-lastZoom>340){push();autoPause('camera')}
  lastZoom=performance.now()
  edit('camera',{...cam,zoom:factor===0?1:clamp(cam.zoom*factor,.35,3)})
}
art.addEventListener('wheel',e=>{
  if(live)return
  e.preventDefault()
  zoom(Math.exp(clamp(-e.deltaY*.0016,-.3,.3)),true)
},{passive:false})
function home(){
  push();autoPause('camera');edit('camera',copy(front));message('Front view',900)
}
on('minus',()=>zoom(1/1.1));on('plus',()=>zoom(1.1));on('zoom',()=>zoom(0));on('front',home)
function resize(){
  if(!scene)return
  // Allow full output resolution during export; limit interactive fill on large Retina displays.
  const rect=stage.getBoundingClientRect()
  const scale=Math.min(devicePixelRatio,2,2048/Math.max(rect.width,rect.height))
  scene.size(Math.max(1,Math.round(rect.width*scale)),Math.max(1,Math.round(rect.height*scale)))
  dirty=true
}
function showLive(){
  clearTimeout(liveTimer)
  el('#live-info').innerHTML=`<strong>${escapeText(study.name)}</strong><span>← → &nbsp; Switch study &nbsp; · &nbsp; Space &nbsp; Play / pause &nbsp; · &nbsp; Esc &nbsp; Exit</span>`
  stage.classList.add('live-controls')
  liveTimer=window.setTimeout(()=>stage.classList.remove('live-controls'),2600)
}
let priorPlaying=true
function enterLive(){
  if(live)return
  priorPlaying=playing
  if(cell?.editing)cell.toggle(false)
  if(scene)scene.guides=false
  pressed('toggle-guides',false)
  live=true;closeMenu();hideTip();app.classList.add('live');setPlaying(true)
  if(stage.requestFullscreen)stage.requestFullscreen().catch(()=>{ /* In-page view also fills the window. */ })
  resize();showLive()
}
function exitLive(){
  if(!live)return
  live=false;app.classList.remove('live');stage.classList.remove('live-controls')
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
  setPlaying(priorPlaying);resize();save()
}
on('live',enterLive);on('exit-live',exitLive)
document.addEventListener('fullscreenchange',()=>{if(live&&!document.fullscreenElement)exitLive();resize()})
stage.addEventListener('pointermove',()=>{if(live)showLive()})
function nextStudy(n:number){go(lib.entries[(lib.entries.indexOf(entry)+n+lib.entries.length)%lib.entries.length])}
on('panel-toggle',()=>{if(cell?.editing)cell.toggle(false);app.classList.toggle('controls-open')})
on('panel-close',()=>app.classList.remove('controls-open'))
// Hosted Sites display an owner badge over the lower-right corner. Keep
// that corner free of editing controls, including on short laptop displays.
if(location.hostname.endsWith('.chatgpt.site')){
  app.classList.add('hosted')
  app.insertAdjacentHTML('beforeend','<div id="site-footer"><button id="shortcuts">'+icon('Keyboard',16)+'Shortcuts</button></div>')
  on('shortcuts',shortcuts)
}
function shortcuts(){
  const items=[
    ['Play or pause','Space'],['Step one frame','← / →'],['Jump to first or last frame','Home / End'],
    ['Return to front view','R'],['Enter or exit live view','F'],['Switch studies in live view','← / → or 1–9'],
    ['Leave live view or close editor','Esc'],['Save as new study','⌘ / Ctrl + S'],['Undo','⌘ / Ctrl + Z'],
    ['Redo','⇧ + ⌘ / Ctrl + Z'],['Delete selected glass','Delete'],['Pan the chamber','Shift + drag']
  ]
  dialog('Keyboard shortcuts','<div class="shortcut-list">'+items.map(([label,keys])=>'<div><span>'+label+'</span><kbd>'+keys+'</kbd></div>').join('')+'</div>')
}
window.addEventListener('keydown',e=>{
  if(modal.open)return
  if(e.target instanceof HTMLInputElement && (e.target.type!=='range'||![' ','f','r','escape','delete','backspace'].includes(e.key.toLowerCase())))return
  const key=e.key.toLowerCase()
  if(!popover.hidden){
    if(key==='escape')closeMenu()
    return
  }
  if(live){
    if(key==='escape'||key==='f')exitLive()
    else if(key==='arrowright'||key==='arrowdown')nextStudy(1)
    else if(key==='arrowleft'||key==='arrowup')nextStudy(-1)
    else if(/^[1-9]$/.test(key)&&lib.entries[Number(key)-1])go(lib.entries[Number(key)-1])
    else if(key===' ')setPlaying(!playing)
    else return
  }else if(e.ctrlKey||e.metaKey){
    if(key==='z')undo(e.shiftKey)
    else if(key==='s')saveAs()
    else return
  }else if(key==='?')shortcuts()
  else if(key===' ')setPlaying(!playing)
  else if(key==='f')enterLive()
  else if(key==='r')home()
  else if(key==='arrowleft')step(-1)
  else if(key==='arrowright')step(1)
  else if(key==='home')seek(0)
  else if(key==='end')seek(duration)
  else if(key==='escape'&&cell?.editing)cell.toggle(false)
  else if((key==='delete'||key==='backspace')&&cell?.editing)cell.remove()
  else if(key==='escape')app.classList.remove('controls-open')
  else return
  e.preventDefault()
})
function frame(now:number) {
  const dt=Math.max(0,now-prevTick)/1000
  prevTick=now
  if(!document.hidden){
    if(playing&&!modalPaused){
      time+=dt*(live?1:speed)
      if(time>=duration){
        if(loop||live)time=wrap(time)
        else{time=duration;setPlaying(false)}
      }
      dirty=true
    }
    if(dirty&&scene){
      scene.draw(study,time)
      if(!live){timeline();cell?.draw()}
      dirty=false
    }
    if(!modalPaused&&playing&&now-lastSave>2000){
      entry.time=time;entry.playing=playing;lastSave=now
      if(!storageError)try{savePosition(lib)}catch{save()}
    }
  }
  requestAnimationFrame(frame)
}
document.addEventListener('visibilitychange',()=>{prevTick=performance.now();if(document.hidden)save()})
window.addEventListener('pagehide',save)
window.addEventListener('resize',closeMenu)
el('.inspector-body').addEventListener('scroll',closeMenu)
art.addEventListener('webglcontextlost',e=>{
  e.preventDefault();el('#render-error').hidden=false;el('#render-error').textContent='Graphics paused. Waiting for WebGL to reconnect.'
})
art.addEventListener('webglcontextrestored',()=>{el('#render-error').hidden=true;dirty=true})
try{
  scene=new Instrument(art)
  cell=new CellEditor({study:()=>study,now:()=>time,begin:push,update:()=>{dirty=true;schedule()},pause:()=>seek(time),menu,message,resize})
  resize();scene.draw(study,time)
  new ResizeObserver(resize).observe(stage)
}catch(e){
  console.error(e)
  el('#render-error').hidden=false
  el('#render-error').textContent='WebGL 2 is required to render studies. Enable hardware acceleration and reload.'
}
refresh();renderQuick();save()
if(storageError)message('Local storage is unavailable. Use Export to keep a project file.',6000)
prevTick=performance.now()
requestAnimationFrame(frame)
