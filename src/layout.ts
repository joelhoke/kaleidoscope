import {
  Grid2X2, ChevronDown, CloudCheck, Undo2, Redo2, Copy, Maximize, Download, RotateCcw, Rotate3D, Minus, Plus,
  Focus, Camera, Diamond, LockKeyhole, LockKeyholeOpen, Shuffle, Play, Pause, SkipBack, SkipForward, Repeat,
  DiamondPlus, X, Check, Trash2, FolderOpen, FileJson, ChevronRight, Clapperboard, Film, Images, Expand, Pencil,
  Monitor, FileDown, Save, Upload, SlidersHorizontal, Orbit, Dice5, PanelRightClose, PanelRightOpen, Move3D, Box,
  Layers3, Aperture, Keyboard, LibraryBig, ImageDown, Waves, Sun, Mouse, MousePointer2, RefreshCw, Scan, Grid2X2Plus,
  CircleAlert, CircleCheck,LockOpen,Lock,Maximize2,Frame,Square,RectangleHorizontal,ChevronUp,ArrowLeftRight,Link2,Unlink2
} from 'lucide'
import {limits, names, palettes, paletteColors, type Palette, type Control, type Slider, type Track} from './study.ts'
const icons={Grid2X2,ChevronDown,CloudCheck,Undo2,Redo2,Copy,Maximize,Download,RotateCcw,Rotate3D,Minus,Plus,
  Focus,Camera,Diamond,LockKeyhole,LockKeyholeOpen,Shuffle,Play,Pause,SkipBack,SkipForward,Repeat,DiamondPlus,X,
  Check,Trash2,FolderOpen,FileJson,ChevronRight,Clapperboard,Film,Images,Expand,Pencil,Monitor,FileDown,Save,Upload,
  SlidersHorizontal,Orbit,Dice5,PanelRightClose,PanelRightOpen,Move3D,Box,Layers3,Aperture,Keyboard,LibraryBig,
  ImageDown,Waves,Sun,Mouse,MousePointer2,RefreshCw,Scan,Grid2X2Plus,CircleAlert,CircleCheck,LockOpen,Lock,Maximize2,
  Frame,Square,RectangleHorizontal,ChevronUp,ArrowLeftRight,Link2,Unlink2}
type Glyph=keyof typeof icons
export const el=<T extends HTMLElement=HTMLElement>(selector:string,parent:ParentNode=document)=>parent.querySelector<T>(selector)!
export const all=<T extends HTMLElement=HTMLElement>(selector:string,parent:ParentNode=document)=>[...parent.querySelectorAll<T>(selector)]
export const escapeText=(s:string)=>s.replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]!))
export function icon(name:Glyph,size=17,fill=false) {
  const lines=icons[name].map(([tag,props])=>'<'+tag+' '+Object.entries(props).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="ico i-${name}">${lines}</svg>`
}
export function tool(id:string,glyph:Glyph,title:string,size=17,extra='') {
  return `<button id="${id}" class="tool ${extra}" data-tip="${title}" aria-label="${title}">${icon(glyph,size)}</button>`
}
function actions(k:Control){
  return `<div class="param-actions">${tool('lock-'+k,'LockOpen','Lock '+names[k].toLowerCase(),15,'lock')}${keyTool(k)}</div>`
}
function keyTool(k:Track) {
  return tool('key-'+k,'Diamond','Keyframe '+names[k].toLowerCase(),15,'key')
}
function row(k:Slider) {
  const [min,max,step]=limits[k]
  return `<div class="param" data-param="${k}"><div class="param-line"><label for="${k}">${names[k]}${k==='symmetry'?'<span id="mirror-angle"></span>':''}</label>
    <button class="readout" id="value-${k}" aria-label="Edit ${names[k].toLowerCase()} value"></button>
    ${actions(k)}</div>
    <input type="range" id="${k}" min="${min}" max="${max}" step="${step}" aria-label="${names[k]}">
  </div>`
}
export function paletteOption(p:Palette) {
  const colors=paletteColors(p),name=typeof p==='number'?palettes[p].name:'Custom'
  const stops=[colors[0],colors[1],colors[2],colors[5],colors[4],colors[3]]
  return `<span class="spectrum" style="background:linear-gradient(103deg,#${stops.join(',#')})"></span><span>${name}</span>`
}
function paletteFields(){
  const groups=['Glass','Wave']
  return `<div id="custom-palette" role="group" aria-label="Custom palette" hidden>
    <span></span><span>Glass</span><span>Wave</span>
    ${['Shadow','Base','Highlight'].map((tone,row)=>`
      <span class="tone">${tone}</span>
      ${groups.map((group,col)=>{
        const label=group+' '+tone.toLowerCase()
        return `<div class="color-field" data-stop="${col*3+row}">
          <input type="color" aria-label="${label} color" data-tip="Choose ${label.toLowerCase()} color">
          <input type="text" aria-label="${label} hex" maxlength="7" spellcheck="false" autocomplete="off" autocapitalize="characters">
        </div>`
      }).join('')}`).join('')}
  </div>`
}
function mirrorIcon(three:boolean){
  const edges=three?'M5 30 24 3 43 30Z':'M4 5 24 30 44 5'
  const light=three?'M14.5 16.5 33.5 16.5 24 30Z M19 23.25 28.75 23.25 24 16.5Z':'M12 3 34 17.5 19 24 31 2 M36 3 14 17.5 29 24 17 2'
  return `<svg viewBox="0 0 48 34" fill="none" class="style-art mirror-icon" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round"><path d="${edges}" stroke-width="2.15"/><path d="${light}" stroke-width="1.05" opacity=".85"/></svg>`
}
function reliefIcon(){
  function pt(i:number,j:number){
    const x=(i-6)/6,y=(j-6)/6
    const h=13*Math.exp(-3.7*(x*x+y*y))+3*Math.sin(3.8*x-2.6*y)
    return (25+10*(x-y)).toFixed(1)+','+(22+5*(x+y)-h).toFixed(1)
  }
  let paths=''
  for(let a=0;a<2;a++) for(let i=0;i<=12;i+=1.5) {
    paths+='<polyline points="'+Array.from({length:25},(_,j)=>a?pt(j/2,i):pt(i,j/2)).join(' ')+'"/>'
  }
  return `<svg class="style-art relief-art" viewBox="0 0 50 34" fill="none" stroke="currentColor" stroke-width=".95" stroke-linejoin="round">${paths}</svg>`
}
function shellIcon(){
  return `<svg class="style-art" viewBox="0 0 50 34" stroke="currentColor" stroke-width=".95" fill="none">
  <circle cx="25" cy="17" r="14.5"/><g transform="rotate(-28,25,17)">
    ${[5,9.6,12.75].map(r=>`<ellipse cx="25" cy="17" rx="${r}" ry="14.5"/>`).join('')}
    ${[-2,-1,0,1,2].map(i=>`<ellipse cx="25" cy="${17+i*5.3}" rx="${Math.sqrt(210.25-(i*5.55)**2)}" ry="${4.0-.44*Math.abs(i)}"/>`).join('')}
  </g></svg>`
}
export function scaffold(){
  el('#app').innerHTML=`
  <header>
    <div class="brand"><img src="/mark.svg" width="34" height="34" alt=""><span>Kaleidoscope</span></div>
    <div class="bar-divider"></div>
    <button id="library" aria-haspopup="dialog" aria-label="Study library" data-tip="Study library">
      ${icon('Grid2X2',17)}<span id="title"></span>${icon('ChevronDown',15)}
    </button>
    <span class="saved" id="saved" data-tip="Autosaved in this browser">${icon('CloudCheck',16)}<span>Saved</span></span>
    <div class="flex"></div>
    <div class="history">${tool('undo','Undo2','Undo  ·  ⌘ Z',18)}${tool('redo','Redo2','Redo  ·  ⇧ ⌘ Z',18)}</div>
    <div class="bar-divider end"></div>
    <div class="commands">
      <button class="btn quiet" id="save-as" aria-label="Save as new study">${icon('Copy',16)}<span>Save as</span></button>
      <button class="btn" id="live" aria-label="Live view" data-tip="Fullscreen playback  ·  F">${icon('Maximize',16)}<span>Live view</span></button>
      <button class="btn primary" id="export" aria-label="Export">${icon('Download',16)}<span>Export</span></button>
      ${tool('panel-toggle','SlidersHorizontal','Show controls',18)}
    </div>
  </header>
  <main>
    <section id="stage" aria-label="Kaleidoscope view">
      <canvas id="art" aria-label="Animated interference study. Drag to turn the barrel or orbit in depth mode. Scroll to zoom."></canvas>
      <div id="frame-outline" hidden aria-hidden="true"><span></span></div>
      <div id="render-error" hidden></div>
      <nav id="quick-studies" aria-label="Studies"></nav>
      <div class="stage-hint">${icon('Orbit',16)}<span id="gesture">Drag to turn</span><i></i><span>Scroll to zoom</span></div>
      <div id="camera-tools">
        ${tool('toggle-guides','Frame','Show mirror seams',17)}
        ${tool('orbit','Orbit','Orbit in 3D',17)}
        <div class="zoom-controls">${tool('minus','Minus','Zoom out',15)}<button id="zoom" data-tip="Reset zoom" aria-label="Reset zoom">100%</button>${tool('plus','Plus','Zoom in',15)}</div>
        ${tool('front','Focus','Reset to front view  ·  R',18)}
        <button id="key-camera" class="tool key camera-key" data-tip="Keyframe camera" aria-label="Keyframe camera">${icon('Camera',17)}${icon('Diamond',11)}</button>
      </div>
      <div id="live-ui"><div id="live-info"></div>${tool('exit-live','X','Exit live view  ·  Esc',20)}</div>
    </section>
    <section id="workbench" hidden>
      <div class="workbench-head"><strong>Object chamber</strong><span class="bench-hint">Drag glass · Scroll to zoom · Shift-drag to pan</span>
      <div class="flex"></div>${tool('fit-cell','Focus','Fit mirror opening',16)}<button id="fill" class="btn" aria-haspopup="menu">${icon('Grid2X2',14)}Fill${icon('ChevronDown',13)}</button>
      <button id="add-piece" class="btn" aria-haspopup="menu">${icon('Plus',15)}Add glass</button>
      <button id="done-editor" class="btn primary">${icon('Check',15)}Done</button></div>
      <div id="large-cell"></div>
      <div id="piece-tools">
        <button class="btn" id="piece-form" aria-haspopup="menu"><span></span>${icon('ChevronDown',13)}</button>
        <label class="pigment" data-tip="Glass color"><input id="piece-color" type="color" aria-label="Glass color" value="#ff9b37"></label>
        <button id="auto-color" data-tip="Use the animated palette">Auto</button>
        <div class="bar-divider"></div>
        <label>Width<input id="piece-width" aria-label="Glass width" type="range" min="1" max="160" step=".5"></label>
        <label>Height<input id="piece-height" aria-label="Glass height" type="range" min="1" max="160" step=".5"></label>
        <label>Angle<input id="piece-angle" aria-label="Glass angle" type="range" min="-180" max="180"></label>
        ${tool('duplicate-piece','Copy','Duplicate piece',16)}${tool('remove-piece','Trash2','Remove piece',16)}
      </div>
      <div id="no-piece" hidden>Choose a glass piece or add one to the chamber.</div>
    </section>
    <section id="timeline" aria-label="Loop timeline">
      <div class="transport">
        <div class="play-controls">${tool('back','SkipBack','Previous frame  ·  ←',16)}
          ${tool('play','Pause','Pause  ·  Space',17)}
          ${tool('forward','SkipForward','Next frame  ·  →',16)}
        </div>
        <div class="timecode"><button id="current" data-tip="Go to time" aria-label="Go to time">00:00.00</button><span>/</span><span>00:12.00</span></div>
        <div class="flex"></div>
        <button class="addkey" id="add-key" aria-haspopup="menu">${icon('DiamondPlus',17)}<span>Add keyframe</span></button>
        <div class="bar-divider"></div>
        ${tool('loop','Repeat','Loop playback',17)}
        <button id="speed" aria-label="Playback speed" aria-haspopup="menu"><span>1×</span>${icon('ChevronDown',14)}</button>
      </div>
      <div id="ruler" tabindex="0" role="slider" aria-label="Loop time" aria-valuemin="0" aria-valuemax="12" aria-valuenow="0">
        <div id="ticks">${Array.from({length:121},(_,i)=>`<i class="${i%10===0?'major':i%5===0?'medium':''}" style="left:${i/1.2}%">${i%10===0?`<b>${i/10}s</b>`:''}</i>`).join('')}</div>
        <div id="strip"><div id="played"></div></div><div id="markers"></div><div id="head"></div>
      </div>
    </section>
    <aside id="inspector" aria-label="Study controls">
      <div class="tabs">
        <button id="optics-tab" aria-pressed="true">Optics</button>
        <button id="motion-tab" aria-label="Motion & depth">Motion<span> & depth</span></button>
        <button id="composition-tab" aria-pressed="false">Composition</button>
        <div class="flex"></div>${tool('reset','RotateCcw','Restore saved study',16)}${tool('panel-close','X','Close controls',19)}
      </div>
      <button id="editing-frame" hidden data-tip="Choose a frame in Composition"></button>
      <div class="inspector-body">
        <div id="composition-pane" hidden></div>
        <div id="optics-pane">
          <section class="parameters">
            <div class="style-options mirrors">
              <button id="two">${mirrorIcon(false)}<span>Two mirrors</span></button>
              <button id="three">${mirrorIcon(true)}<span>Three mirrors</span></button>
            </div>
            ${row('symmetry')}
            <div id="triangle-settings" hidden><label for="triangle">Mirror angles</label>
              <button class="dropdown" id="triangle" aria-haspopup="menu"><span></span>${icon('ChevronDown',15)}</button></div>
            ${row('rotation')}
          </section>
          <section class="parameters source-settings">
            <div class="section-heading"><h2>Object chamber</h2><div class="flex"></div>
              ${tool('hold-pieces','LockOpen','Keep glass arrangement during reroll',15)}
              <button id="open-editor">${icon('Pencil',13)}Edit</button>
            </div>
            <div id="mini-cell"><div id="cell" aria-label="Glass pieces and mirror opening">
              <canvas id="source" aria-label="Drag glass pieces to rearrange the reflections"></canvas>
              <svg id="opening" preserveAspectRatio="none"><path id="mask" fill-rule="evenodd"/><path id="guides"/></svg>
              <div id="selected-piece" hidden></div>
            </div></div>
            ${row('size')}${row('refraction')}
            <div class="param" data-param="palette">
              <div class="param-line palette-heading"><label for="palette">Palette</label>
                <button id="customize-palette" data-tip="Start a custom palette from these colors">${icon('Pencil',13)}Customize</button>
                <button id="swap-palette" data-tip="Swap glass and wave colors" hidden>${icon('ArrowLeftRight',14)}Swap</button>
                ${actions('palette')}
              </div>
              <button id="palette" aria-label="Palette" aria-haspopup="menu"><span id="selected-palette"></span>${icon('ChevronDown',15)}</button>
              ${paletteFields()}
            </div>
          </section>
        </div>
        <div id="motion-pane" hidden>
          <section class="parameters">
            <h2>Light & motion</h2>
            <button class="dropdown" id="animation" aria-haspopup="menu"><span></span>${icon('ChevronDown',15)}</button>
            ${row('tumble')}${row('spacing')}${row('phase')}${row('glow')}
          </section>
          <section class="parameters">
            <h2>Depth style</h2>
            <button id="flat" class="flat-button">${icon('Aperture',18)}Optical view ${icon('Check',16)}</button>
            <div class="style-options">
              <button id="relief">${reliefIcon()}<span>Sculpted relief</span></button>
              <button id="shells">${shellIcon()}<span>Volumetric shells</span></button>
            </div>
            ${row('depth')}
            <p id="depth-hint"></p>
          </section>
        </div>
      </div>
      <section class="seed-section">
        <label class="seed" for="seed">Seed<input id="seed" type="text" aria-label="Variation seed" inputmode="numeric" maxlength="9" autocomplete="off" spellcheck="false"></label>
        <button class="btn" id="reroll" data-tip="Randomize unlocked controls">${icon('Shuffle',16)}Reroll</button>
      </section>
    </aside>
  </main>
  <div id="popover" role="menu" hidden></div>
  <dialog id="modal" aria-labelledby="modal-title"></dialog>
  <div id="tooltip" role="tooltip" hidden></div>
  <div id="toast" role="status" hidden></div>
  <input type="file" id="file-input" accept=".json,application/json" hidden>
  `
}
