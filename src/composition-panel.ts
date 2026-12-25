import {all,el,escapeText,icon,tool} from './layout.ts'
import {clamp,type Study} from './study.ts'
import {layouts,maxDimension,phaseAt,resizeGrid,snapshot,type Composition,type Layout} from './composition.ts'

type Actions={
  root:()=>Study, index:()=>number, select:(index:number)=>void,
  begin:()=>void, update:()=>void, refresh:()=>void, chooseSource:()=>void,
  message:(text:string)=>void
}

function gridIcon(layout:Layout){
  const {columns,rows}=layouts[layout]
  const w=36/columns,h=24/rows
  const cells=Array.from({length:columns*rows},(_,i)=>
    `<rect x="${i%columns*w+1.5}" y="${Math.floor(i/columns)*h+1.5}" width="${w-3}" height="${h-3}" rx="1.5"/>`)
  return `<svg viewBox="0 0 36 24" width="36" height="24" stroke="currentColor" stroke-width="1.35" fill="none" aria-hidden="true">${cells.join('')}</svg>`
}
function dimension(id:'rows'|'columns',name:string){
  return `<div><label for="grid-${id}">${name}</label>
    <div class="stepper">${tool('less-'+id,'Minus','Fewer '+id,15)}
      <input id="grid-${id}" aria-label="${name}" type="number" min="1" max="${maxDimension}" step="1">
      ${tool('more-'+id,'Plus','More '+id,15)}</div></div>`
}
function slider(id:string,label:string,max:number,unit:string){
  return `<div class="param"><div class="param-line"><label for="${id}">${label}</label>
    <div class="readout"><input type="number" min="0" max="${max}" step="1" id="${id}-value" aria-label="${label} value">${unit}</div></div>
    <input type="range" min="0" max="${max}" step="1" id="${id}" aria-label="${label}"></div>`
}

export function compositionPanel(a:Actions){
  const pane=el('#composition-pane')
  const presets=Object.keys(layouts) as Layout[]
  pane.innerHTML=`
    <section class="parameters">
      <div class="comp-title"><h2>Layout</h2><span id="frame-count"></span></div>
      <div class="layout-options">${presets.map(layout=>`
        <button id="layout-${layout}" data-layout="${layout}">${gridIcon(layout)}
          <span>${layouts[layout].name}</span>${layout==='custom'?icon('ChevronDown',15):''}
        </button>`).join('')}</div>
      <div id="grid-dimensions" hidden>${dimension('columns','Columns')}${dimension('rows','Rows')}</div>
      ${slider('frame-gap','Spacing',20,'%')}
      <div class="param-line param"><label for="frame-background" data-tip="Color the gaps between glass pieces and frames">Background</label>
        <div class="color-field"><input id="frame-background" type="color" aria-label="Background color">
          <input id="background-hex" type="text" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Background hex"></div></div>
    </section>
    <section class="parameters" id="frame-settings">
      <div class="comp-title"><h2 id="frame-heading"></h2><div id="phase-actions">
        <button id="sync-frames" data-tip="Set every frame’s phase offset to zero">Sync</button>
        <button id="stagger-frames" data-tip="Space the wave phases evenly across the grid">Stagger</button>
      </div></div>
      <div id="frame-map" role="group" aria-label="Select frame"></div>
      <div class="source-choice"><label for="frame-source">Frame source</label>
        <div><button id="frame-source" class="dropdown" aria-haspopup="dialog"></button>
          ${tool('link-frame','Unlink2','Make independent',17)}</div>
        <p id="frame-help"></p></div>
      ${slider('frame-phase','Phase offset',360,'°')}
    </section>`
  const button=(id:string)=>el<HTMLButtonElement>('#'+id)
  const input=(id:string)=>el<HTMLInputElement>('#'+id)
  const current=()=>a.root().composition
  const mutate=(fn:(c:Composition)=>void)=>{a.begin();fn(current());a.refresh()}
  for(const layout of presets)button('layout-'+layout).onclick=()=>{
    if(layout!==current().layout)mutate(c=>resizeGrid(c,layout))
  }
  for(const id of ['columns','rows'] as const){
    const field=input('grid-'+id)
    const set=(value:number)=>{
      const n=Number.isFinite(value)?clamp(Math.round(value),1,maxDimension):current()[id]
      if(n!==current()[id])mutate(c=>resizeGrid(c,'custom',id==='columns'?n:c.columns,id==='rows'?n:c.rows))
      field.value=String(n)
    }
    button('less-'+id).onclick=()=>set(current()[id]-1)
    button('more-'+id).onclick=()=>set(current()[id]+1)
    field.onchange=()=>set(field.valueAsNumber)
    field.onkeydown=e=>{if(e.key==='Enter')field.blur()}
  }
  function gesture(field:HTMLInputElement,write:()=>void){
    let editing=false
    field.oninput=()=>{
      if(!editing){a.begin();editing=true}
      write();a.update()
    }
    field.onchange=field.onblur=()=>{editing=false}
  }
  function range(id:string,get:()=>number,set:(v:number)=>void){
    const slider=input(id),number=input(id+'-value')
    const sync=()=>{
      const value=get()
      number.value=slider.value=String(value)
      slider.style.setProperty('--amount',value/Number(slider.max)*100+'%')
    }
    gesture(slider,()=>{set(slider.valueAsNumber);sync()})
    number.onchange=()=>{
      const n=clamp(Math.round(number.valueAsNumber),0,Number(slider.max))
      if(Number.isFinite(n)&&n!==get()){a.begin();set(n);a.update()}
      sync()
    }
    number.onkeydown=e=>{if(e.key==='Enter')number.blur()}
    return sync
  }
  const gap=range('frame-gap',()=>current().gap,n=>current().gap=n)
  const phase=range('frame-phase',()=>phaseAt(current(),a.index()),n=>current().frames[a.index()].phase=n)
  const color=input('frame-background'),hex=input('background-hex')
  gesture(color,()=>{current().background=color.value;hex.value=color.value})
  hex.onfocus=()=>hex.select()
  hex.onkeydown=e=>{
    if(e.key==='Escape')hex.value=color.value
    if(e.key==='Escape'||e.key==='Enter')hex.blur()
  }
  hex.onchange=()=>{
    let value=hex.value.trim().replace(/^#/,'').toLowerCase()
    if(/^[0-9a-f]{3}$/.test(value))value=value.replace(/./g,'$&$&')
    if(!/^[0-9a-f]{6}$/.test(value))a.message('Enter a 3- or 6-digit hex color.')
    else if('#'+value!==color.value){a.begin();current().background=color.value='#'+value;a.update()}
    hex.value=color.value
  }
  button('sync-frames').onclick=()=>mutate(c=>c.frames.forEach(f=>f.phase=0))
  button('stagger-frames').onclick=()=>mutate(c=>c.frames.forEach(f=>delete f.phase))
  button('frame-source').onclick=a.chooseSource
  button('link-frame').onclick=()=>mutate(c=>{
    const f=c.frames[a.index()]
    if(f.pattern)delete f.pattern
    else f.pattern=snapshot(a.root())
  })
  const map=el('#frame-map')
  function sync(){
    const c=current(),i=a.index(),n=c.frames.length
    const independent=c.frames[i].pattern
    const label=independent?escapeText(independent.name):'Shared pattern'
    const linked=icon(independent?'Unlink2':'Link2',16)
    const focus=button('editing-frame')
    focus.hidden=!pane.hidden||n===1&&!independent
    focus.innerHTML=`${linked}<strong>Frame ${i+1}</strong><span class="ellip">${label}</span>${icon('ChevronDown',14)}`
    for(const layout of presets)button('layout-'+layout).setAttribute('aria-pressed',String(layout===c.layout))
    el('#frame-count').textContent=n+(n===1?' frame':' frames')
    el('#grid-dimensions').hidden=c.layout!=='custom'
    for(const id of ['columns','rows'] as const){
      input('grid-'+id).value=String(c[id])
      button('less-'+id).disabled=c[id]<=1
      button('more-'+id).disabled=c[id]>=maxDimension
    }
    gap();phase()
    color.value=hex.value=c.background
    el('#frame-heading').textContent='Frame '+(i+1)
    el('#phase-actions').hidden=map.hidden=n===1
    map.style.gridTemplateColumns='repeat('+c.columns+',minmax(0,1fr))'
    map.innerHTML=c.frames.map((f,j)=>{
      const name=f.pattern?escapeText(f.pattern.name):'Shared pattern'
      return `<button aria-label="Frame ${j+1}, ${name}" data-tip="Frame ${j+1} · ${name}" aria-pressed="${j===i}" data-frame="${j}">${j+1}${f.pattern?'<i></i>':''}</button>`
    }).join('')
    all('button',map).forEach((b,j)=>b.onclick=()=>{a.select(j);el('button[aria-pressed=true]',map).focus({preventScroll:true})})
    button('frame-source').innerHTML=linked+'<span class="ellip">'+label+'</span>'+icon('ChevronDown',15)
    const link=button('link-frame')
    link.innerHTML=icon(independent?'Link2':'Unlink2',17)
    link.dataset.tip=independent?'Link to shared pattern':'Make independent'
    link.setAttribute('aria-label',link.dataset.tip)
    el('#frame-help').textContent=independent?'Edits apply only to this frame.':n===1?'Choose a study to use its pattern here.':'Edits apply to all linked frames. Choose a study for an independent copy.'
  }
  return sync
}
