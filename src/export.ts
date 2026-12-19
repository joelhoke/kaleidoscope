import {el,icon,all,escapeText} from './layout.ts'
import {Instrument} from './scene.ts'
import {duration,project,type Study} from './study.ts'
import type {VideoCodec} from 'mediabunny'

export const slug=(s:string)=>s.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-+|-+$/g,'')||'kaleidoscope'
export function download(blob:Blob,name:string){
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a')
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),120000)
}
type Format='mp4'|'webm'|'zip'|'json'
type RenderFormat=Exclude<Format,'json'>
type Options={format:RenderFormat,width:number,height:number,fps:number,codec?:VideoCodec}
type DialogContext={study:Study,time:number,dialog:(title:string,content:string,type?:string)=>void,
  modal:HTMLDialogElement,on:(id:string,fn:(e:MouseEvent)=>void)=>void,close:()=>void,busy:(v:boolean)=>void,message:(s:string)=>void}
export const videoQuality=(w:number,fps:number)=>Math.round((w===1080?17:25)*1e6*(fps/30)**.74)
export async function encoders(width:number,height:number,fps:number) {
  const {canEncodeVideo,Quality}=await import('mediabunny')
  const check=(codec:VideoCodec)=>canEncodeVideo(codec,{width,height,frameRate:fps,quality:new Quality({bitrate:videoQuality(width,fps)})}).catch(()=>false)
  const [avc,vp9,vp8]=await Promise.all([check('avc'),check('vp9'),check('vp8')])
  return {mp4:avc?'avc':null,webm:vp9?'vp9':vp8?'vp8':null} as Record<'mp4'|'webm',VideoCodec|null>
}
const png=(canvas:HTMLCanvasElement)=>new Promise<Blob>((resolve,reject)=>{
  canvas.toBlob(b=>b?resolve(b):reject(new Error('The browser could not encode a PNG frame.')),'image/png')
})
export async function renderLoop(study:Study,opts:Options,progress:(n:number,total:number)=>void,signal:AbortSignal){
  const {format,width,height,fps,codec}=opts
  const total=duration*fps
  const canvas=document.createElement('canvas')
  const renderer=new Instrument(canvas)
  renderer.size(width,height)
  let lastYield=performance.now()
  const render=async(i:number)=>{
    signal.throwIfAborted()
    if(performance.now()-lastYield>65){
      await new Promise<void>(r=>setTimeout(r,0))
      lastYield=performance.now()
    }
    renderer.draw(study,i/fps)
    if (renderer.renderer.getContext().isContextLost()) throw Error('WebGL lost its connection. Close other graphics apps and try again.')
  }
  try{
    if(format==='zip'){
      const {Zip,ZipPassThrough}=await import('fflate')
      const parts:Blob[]=[]
      let archiveError:Error|undefined,finished=false
      // Store already-compressed PNGs directly, sealing each part in a Blob so
      // the browser can spool large archives outside the JavaScript heap.
      const zip=new Zip((err,chunk,final)=>{
        if(err) archiveError=err
        else parts.push(new Blob([chunk as Uint8Array<ArrayBuffer>]))
        if(final)finished=true
      })
      try {
        for(let i=0;i<total;i++){
          await render(i)
          const blob=await png(canvas)
          const file=new ZipPassThrough('frame_'+String(i).padStart(4,'0')+'.png')
          zip.add(file)
          file.push(new Uint8Array(await blob.arrayBuffer()),true)
          if(archiveError)throw archiveError
          progress(i+1,total)
        }
        zip.end()
        if(archiveError||!finished) throw archiveError??Error('Could not finish the ZIP.')
        return new Blob(parts,{type:'application/zip'})
      }finally{zip.terminate()}
    }
    if(!codec) throw Error('No supported encoder for this format.')
    const {Output,Mp4OutputFormat,WebMOutputFormat,BufferTarget,CanvasSource,Quality}=await import('mediabunny')
    const target=new BufferTarget()
    const output=new Output({format:format==='mp4'?new Mp4OutputFormat():new WebMOutputFormat(),target})
    const video=new CanvasSource(canvas,{codec,quality:new Quality({bitrate:videoQuality(width,fps)}),keyFrameInterval:2})
    output.addVideoTrack(video,{frameRate:fps})
    await output.start()
    try {
      for(let i=0;i<total;i++){
        await render(i)
        await video.add(i/fps,1/fps)
        progress(i+1,total)
      }
      video.close();await output.finalize()
      return new Blob([target.buffer!],{type:'video/'+format})
    }catch(err){
      await output.cancel().catch(()=>{})
      throw err
    }
  }finally{renderer.dispose()}
}
export function exportDialog(context:DialogContext) {
  const {study,time,dialog,modal,on,close,busy,message}=context
  let kind:'video'|'zip'|'json'='video',format:Format='mp4',width=1080,fps=30
  const height=1080
  let supports:Awaited<ReturnType<typeof encoders>>={mp4:null,webm:null}
  let request=0,loading=false
  const dlg=()=>dialog('Export study',`<div class="export-title">${escapeText(study.name)} <span>·</span> 12-second loop</div>
  <div class="export-tabs"><button id="video-tab">${icon('Film',17)}Video</button><button id="zip-tab">${icon('Images',17)}PNG frames</button><button id="json-tab">${icon('FileJson',17)}Project</button></div>
  <div id="render-options">
    <span class="dialog-label">Frame size</span>
    <div class="choices size-choice">
      <button id="square">${icon('Square',21)}<span>Square<small>1080 × 1080</small></span></button>
      <button id="wide">${icon('RectangleHorizontal',24)}<span>Landscape<small>1920 × 1080</small></span></button>
    </div>
    <div class="format-fields"><div><span class="dialog-label">Frame rate</span><div class="choices"><button id="fps30">30 fps</button><button id="fps60">60 fps</button></div></div>
      <div id="video-options"><span class="dialog-label">Format</span><div class="choices"><button id="mp4">MP4</button><button id="webm">WebM</button></div></div>
    </div>
    <div class="export-info" id="export-info"></div>
  </div>
  <p id="json-info" hidden>Download a versioned JSON project with your seed, motion, visual settings, camera, and keyframes. Open it from the study library on another device.</p>
  <footer><button class="btn quiet" id="cancel-export">Cancel</button><button class="btn primary" id="begin-export">${icon('Download',16)}<span></span></button></footer>`,'export-dialog')
  dlg()
  const choose=(id:string,v:boolean)=>el('#'+id).setAttribute('aria-pressed',String(v))
  function update(){
    const video=kind==='video',json=kind==='json'
    for(const name of ['video','zip','json'])choose(name+'-tab',kind===name)
    el('#render-options').hidden=json;el('#json-info').hidden=!json
    el('#video-options').hidden=!video
    choose('square',width===1080);choose('wide',width===1920)
    choose('fps30',fps===30);choose('fps60',fps===60)
    for (const n of ['mp4','webm'] as const){
      choose(n,video&&format===n&&!!supports[n])
      el<HTMLButtonElement>('#'+n).disabled=loading||!supports[n]
    }
    const blocked=video&&(loading||!supports[format as 'mp4'|'webm'])
    el('#export-info').textContent=kind==='zip'?
      `${fps*duration} numbered PNGs in a ZIP. Allow extra time and disk space for lossless frames.`:
      loading?'Checking browser encoders…':blocked?'No compatible video encoder at this size. You can export PNG frames instead.':
      `${fps*duration} frames · ${format==='mp4'?'H.264':supports.webm?.toUpperCase()} · Rendered on this device`
    el<HTMLButtonElement>('#begin-export').disabled=blocked
    el('#begin-export span').textContent=json?'Download JSON':kind==='zip'?'Export ZIP':blocked?'Export video':'Export '+format.toUpperCase()
  }
  async function check(){
    const n=++request;loading=true;update()
    const result=await encoders(width,height,fps).catch(()=>({mp4:null,webm:null}))
    if(n!==request||!modal.open||!el('#render-options'))return
    supports=result;loading=false
    if(!supports[format as 'mp4'|'webm'])format=supports.mp4?'mp4':'webm'
    update()
  }
  for(const name of ['video','zip','json'] as const)on(name+'-tab',()=>{kind=name;update()})
  on('square',()=>{width=1080;check()});on('wide',()=>{width=1920;check()})
  on('fps30',()=>{fps=30;check()});on('fps60',()=>{fps=60;check()})
  on('mp4',()=>{format='mp4';update()});on('webm',()=>{format='webm';update()})
  on('cancel-export',close)
  on('begin-export',async()=>{
    const base=slug(study.name)
    if(kind==='json'){
      download(new Blob([JSON.stringify(project(study,time),null,2)],{type:'application/json'}),base+'.kaleidoscope.json')
      close();return
    }
    request++
    const output=kind==='zip'?'zip':format as 'mp4'|'webm'
    const codec=output==='zip'?undefined:supports[output]??undefined
    const controller=new AbortController()
    busy(true)
    dialog('Rendering '+(output==='zip'?'PNG frames':output.toUpperCase()),`<p>${escapeText(study.name)} · ${width} × ${height} · ${fps} fps</p>
      <progress value="0" max="${duration*fps}"></progress><div class="progress-caption"><span id="count">Preparing frames…</span><span id="percent">0%</span></div>
      <footer><button class="btn" id="stop">Cancel export</button></footer>`,'rendering')
    el('#close-modal').hidden=true
    on('stop',()=>{controller.abort();el('#stop').textContent='Stopping…'})
    try {
      const file=await renderLoop(study,{format:output,width,height,fps,codec},(n,total)=>{
        el<HTMLProgressElement>('progress').value=n
        el('#count').textContent='Frame '+n+' of '+total
        el('#percent').textContent=Math.floor(n/total*100)+'%'
      },controller.signal)
      controller.signal.throwIfAborted()
      download(file,base+'-'+width+'x'+height+'-'+fps+'fps.'+output)
      close();message('Export complete · '+duration*fps+' frames')
    }catch(e){
      if(controller.signal.aborted){close();message('Export canceled')}
      else{
        const reason=e instanceof Error?e.message:'Try a different format or frame rate.'
        dialog('Export failed',`<p>${escapeText(reason)}</p><footer><button class="btn primary" id="try-again">Export settings</button></footer>`)
        on('try-again',()=>exportDialog(context))
      }
    }finally{busy(false)}
  })
  check()
}
