// Run with a local Vite server on http://127.0.0.1:5173. All browser state is disposable.
import {chromium} from 'playwright-core'
import {Input,BufferSource,ALL_FORMATS,EncodedPacketSink} from 'mediabunny'
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const url=process.env.TEST_URL||'http://127.0.0.1:5173/'
const out='test-results/'
fs.mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']})
const viewport={width:1430,height:1284} // stage is 1080 square at 1x
const errors=[]
const page=async()=>{
  const p=await browser.newPage({viewport,acceptDownloads:true})
  p.setDefaultTimeout(9000)
  p.on('pageerror',e=>errors.push(String(e)))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await p.goto(url)
  await p.waitForSelector('#play')
  return p
}
const click=(p,id)=>p.locator('#'+id).click()
const settle=p=>p.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)})
const fill=async(p,id,value)=>{await p.fill('#'+id,String(value));await p.press('#'+id,'Enter');await settle(p)}
const seek=async(p,t)=>{await click(p,'current');await fill(p,'name-input',t)}
const canvas=async p=>{await settle(p);return Buffer.from(await p.evaluate(()=>document.querySelector('#art').toDataURL().split(',')[1]),'base64')}
const selectPalette=async(p,name)=>{
 await click(p,'palette')
 await p.getByRole('menuitem',{name,exact:true}).click()
}
const hex=async(p,tone,value)=>{
 const field=p.getByLabel(tone+' hex')
 await field.fill(value);await field.press('Enter')
}
async function checkCustomPalette(p){
 await selectPalette(p,'Custom')
 const color=p.getByLabel('Glass base color')
 assert.equal(await color.inputValue(),'#ff750e')
 const original=await canvas(p)
 await color.fill('#24aa57')
 assert(!original.equals(await canvas(p)),'picker updates paused artwork')
 await click(p,'undo');assert(original.equals(await canvas(p)))
 await click(p,'redo');assert.equal(await color.inputValue(),'#24aa57')
 await hex(p,'Glass base','bad-hex');assert.equal(await color.inputValue(),'#24aa57')
 await hex(p,'Glass base','abc');assert.equal(await color.inputValue(),'#aabbcc')
 await hex(p,'Wave base','#ef129b')
 await click(p,'swap-palette');assert.equal(await color.inputValue(),'#ef129b')
 const edited=await canvas(p)
 await selectPalette(p,'Glacier');assert(await p.locator('#custom-palette').isHidden())
 await selectPalette(p,'Custom');assert(edited.equals(await canvas(p)),'custom colors retained across presets')
 await selectPalette(p,'Amber & Cyan')
 await click(p,'customize-palette')
 assert(original.equals(await canvas(p)),'customize copies the selected preset')
 for(const group of ['Glass','Wave']){
   await hex(p,group+' shadow','222')
   await hex(p,group+' base','888')
   await hex(p,group+' highlight','eee')
 }
 await click(p,'motion-tab')
 for(const mode of ['flat','relief','shells']){
   await click(p,mode);await settle(p)
   const {peak,cast}=await p.locator('#art').evaluate(art=>{
     const probe=document.createElement('canvas')
     probe.width=probe.height=128
     const ctx=probe.getContext('2d')
     ctx.drawImage(art,0,0,128,128)
     const pixels=ctx.getImageData(0,0,128,128).data
     let peak=0,cast=0
     for(let i=0;i<pixels.length;i+=4){
       peak=Math.max(peak,pixels[i])
       cast=Math.max(cast,Math.abs(pixels[i]-pixels[i+1]),Math.abs(pixels[i]-pixels[i+2]))
     }
     return {peak,cast}
   })
   assert(peak>80&&cast<=1,mode+' should preserve a neutral palette')
 }
 await click(p,'optics-tab')
 await click(p,'reset')
}
const selectFrame=(p,n)=>p.locator('[data-frame="'+(n-1)+'"]').click()
async function checkBackground(p){
 // Only sample the interior so a new border can't satisfy this check.
 const peachFraction=async(id,tolerance=0)=>{
   await settle(p)
   return p.locator('#'+id).evaluate((art,tolerance)=>{
     const box=document.createElement('canvas'),ctx=box.getContext('2d')
     box.width=box.height=128
     ctx.drawImage(art,art.width/4,art.height/4,art.width/2,art.height/2,0,0,128,128)
     const pixels=ctx.getImageData(0,0,128,128).data
     let count=0
     for(let i=0;i<pixels.length;i+=4){
       if(Math.max(255-pixels[i],Math.abs(197-pixels[i+1]),Math.abs(171-pixels[i+2]))<=tolerance)count++
     }
     return count/(128*128)
   },tolerance)
 }
 await click(p,'composition-tab')
 const original=await canvas(p)
 await fill(p,'background-hex','#FFC5AB')
 assert.equal(await p.inputValue('#frame-gap'),'0')
 const covered=await peachFraction('art',24)
 assert(covered>.1&&covered<.8,'peach shows between visible glass pieces at zero spacing')
 await click(p,'undo');assert(original.equals(await canvas(p)))
 await p.fill('#frame-background','#ffc5ab')
 assert.equal(await peachFraction('art',24),covered,'picker and hex input agree')
 await click(p,'optics-tab');await click(p,'open-editor')
 await click(p,'fill');await p.getByRole('menuitem',{name:'Clear chamber',exact:true}).click()
 assert.equal(await peachFraction('source'),1,'chamber uses the same background')
 await click(p,'done-editor');await click(p,'motion-tab')
 for(const mode of ['flat','relief','shells']){
   await click(p,mode)
   assert.equal(await peachFraction('art'),1,mode+' shows exact background RGB with no glass')
 }
 await click(p,'reset');await click(p,'optics-tab')
 console.log('Background between pieces at zero spacing, undo, chamber and all depth styles passed')
}
async function framePixels(p){
 await settle(p)
 return p.locator('#art').evaluate(art=>{
   const box=document.createElement('canvas')
   box.width=box.height=96
   const ctx=box.getContext('2d')
   return [0,1,2,3].map(i=>{
     ctx.drawImage(art,i%2*540,Math.floor(i/2)*540,540,540,0,0,96,96)
     return box.toDataURL()
   })
 })
}
async function checkComposition(p){
 await click(p,'composition-tab')
 for(const [layout,count] of [['side',2],['stacked',2],['triptych',3],['nine',9],['custom',6]]){
   await click(p,'layout-'+layout)
   assert.equal(await p.locator('[data-frame]').count(),count)
 }
 await fill(p,'grid-columns',6);await fill(p,'grid-rows',6)
 assert.equal(await p.locator('[data-frame]').count(),36)
 await selectFrame(p,36)
 await click(p,'layout-quad')
 await click(p,'sync-frames')
 const same=await framePixels(p)
 assert.equal(new Set(same).size,1,'synchronized tiles should match')
 await click(p,'stagger-frames')
 const staggered=await framePixels(p)
 assert.equal(new Set(staggered).size,4,'stagger distributes the phases')
 await p.locator('#art').click({position:{x:820,y:230}})
 assert.equal(await p.textContent('#frame-heading'),'Frame 2')
 assert.equal(await p.inputValue('#frame-phase'),'90')
 await fill(p,'frame-phase-value',37)
 const shifted=await framePixels(p)
 assert(![0,2,3].some(i=>shifted[i]!==staggered[i]))
 assert(shifted[1]!==staggered[1])
 await click(p,'link-frame')
 await click(p,'motion-tab')
 await click(p,'animation');await p.getByRole('menuitem',{name:'Pulse',exact:true}).click()
 assert.equal(await p.locator('[data-frame]').count(),4,'motion does not change layout')
 const solo=await framePixels(p)
 assert(![0,2,3].some(i=>solo[i]!==shifted[i]))
 assert(solo[1]!==shifted[1])
 await click(p,'undo');assert.deepEqual(await framePixels(p),shifted)
 await click(p,'redo');assert.deepEqual(await framePixels(p),solo)
 await click(p,'composition-tab');await click(p,'link-frame')
 assert.deepEqual(await framePixels(p),shifted,'relink restores the shared source')
 await click(p,'reset');await click(p,'optics-tab')
 console.log('Layouts, canvas hit testing, Sync, Stagger, offset, independent edits and relinking passed')
}
async function composeForExport(p){
 await click(p,'composition-tab')
 await click(p,'layout-quad')
 await fill(p,'frame-gap-value',5)
 await fill(p,'background-hex','#172963')
 await selectFrame(p,2);await click(p,'frame-source')
 await p.locator('.copy-source').filter({hasText:'Event Horizon'}).click()
 await fill(p,'frame-phase-value',62)
 await click(p,'motion-tab');await click(p,'key-glow')
 await seek(p,6);await click(p,'value-glow');await fill(p,'name-input',25)
 await seek(p,3);await click(p,'composition-tab');await selectFrame(p,1)
 await settle(p)
 const background=await p.locator('#art').evaluate(art=>{
   const box=document.createElement('canvas'),ctx=box.getContext('2d')
   ctx.drawImage(art,540,540,1,1,0,0,1,1)
   return Array.from(ctx.getImageData(0,0,1,1).data)
 })
 assert.deepEqual(background,[23,41,99,255],'background shows through the gaps')
}
const drag=async(p,id,dx,dy,x=.5,y=.5)=>{
 const b=await p.locator('#'+id).boundingBox(),sx=b.x+b.width*x,sy=b.y+b.height*y
 await p.mouse.move(sx,sy);await p.mouse.down();await p.mouse.move(sx+dx,sy+dy,{steps:10});await p.mouse.up();await settle(p)
}
async function download(p,name){
 const download=p.waitForEvent('download',{timeout:300000})
 const start=Date.now()
 await click(p,'begin-export')
 const timer=setInterval(async()=>{if(!p.isClosed())console.log(name,await p.locator('#modal').innerText().catch(()=>''))},20000)
 try{
   const result=await download
   await result.saveAs(out+name)
   console.log(result.suggestedFilename(),fs.statSync(out+name).size,'bytes',((Date.now()-start)/1000).toFixed(1)+'s')
 }finally{clearInterval(timer)}
}
async function checkVideo(file,fps=30,width=1080){
 const input=new Input({source:new BufferSource(fs.readFileSync(out+file)),formats:ALL_FORMATS})
 const v=await input.getPrimaryVideoTrack()
 const packets=new EncodedPacketSink(v)
 const times=[]
 for await(const pkt of packets.packets()) times.push(pkt.timestamp)
 times.sort((a,b)=>a-b)
 const duration=await input.computeDuration()
 console.log(file,'codec',await v.getCodec(),'frames',times.length,'timestamps',times[0],times.at(-1),'duration',duration)
 assert.equal(await v.getDisplayWidth(),width);assert.equal(await v.getDisplayHeight(),1080)
 assert.equal(times.length,12*fps)
 assert(Math.abs(duration-12)<.002)
 for(let i=0;i<times.length;i++)assert(Math.abs(times[i]-i/fps)<.0011)
 input.dispose()
}
async function compareLoop(p){
 // Use the native decoder in the same browser, inspect the MP4 at the middle
 // of individual frame intervals to avoid container rounding at boundaries.
 const video=fs.readFileSync(out+'loop.mp4')
 const port=new URL(url).origin+'/qa-video.mp4'
 await p.route(port,route=>route.fulfill({body:video,contentType:'video/mp4'}))
 const frames=[358,359,0,1,90,180,270]
 for(const i of frames)await p.route(new URL(url).origin+'/qa-'+i+'.png',route=>route.fulfill({path:out+'preview-'+i+'.png',contentType:'image/png'}))
 const result=await p.evaluate(async(frames)=>{
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1080
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  function pixels(source){
    ctx.drawImage(source,0,0)
    return ctx.getImageData(0,0,1080,1080).data
  }
  function mae(a,b){
    let error=0
    for(let i=0;i<a.length;i+=4)error+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])
    return error/(a.length*.75)
  }
  const video=document.createElement('video')
  video.muted=true;video.preload='auto'
  const blob=await (await fetch('/qa-video.mp4')).blob()
  await new Promise((ok,bad)=>{video.onloadeddata=ok;video.onerror=()=>bad(video.error);video.src=URL.createObjectURL(blob)})
  const sourceErrors=[],transitions=[]
  let previous
  for(const index of frames){
    const img=new Image();img.src='/qa-'+index+'.png';await img.decode()
    const preview=pixels(img)
    if(previous&&transitions.length<3)transitions.push(mae(previous,preview))
    previous=preview
    await new Promise((ok,bad)=>{video.onseeked=ok;video.onerror=bad;video.currentTime=(index+.5)/30})
    sourceErrors.push(mae(preview,pixels(video)))
  }
  return {sourceErrors,transitions}
 },frames)
 console.log('Decoded MP4 vs preview, mean absolute RGB error (0–255)',result.sourceErrors.map(n=>+n.toFixed(3)))
 console.log('Successive frame changes at 358, 359, 0, 1',result.transitions.map(n=>+n.toFixed(3)))
 assert(Math.max(...result.sourceErrors)<15,'decoded frame alignment')
 assert(result.transitions[1]<Math.max(result.transitions[0],result.transitions[2])*1.8,'loop seam')
}

async function verify(){
 const p=await page()
 await seek(p,0)
 const size=await p.locator('#art').evaluate(c=>[c.width,c.height])
 assert.deepEqual(size,[1080,1080])
 const first=await canvas(p)
 await checkCustomPalette(p)
 await checkBackground(p)
 await checkComposition(p)
 assert(first.equals(await canvas(p)),'reset restores built-in palette')
 await seek(p,12)
 assert(first.equals(await canvas(p)),'0 and 12 preview frames must match')
 await seek(p,2.33)
 const saved=await canvas(p)
 await click(p,'three');assert(!saved.equals(await canvas(p)))
 await click(p,'two');assert(saved.equals(await canvas(p)))
 await click(p,'open-editor')
 await click(p,'add-piece');await p.getByText('+ Prism').click()
 await drag(p,'source',32,-7,.55,.5)
 await click(p,'done-editor')
 assert(!saved.equals(await canvas(p)))
 await click(p,'reset');await seek(p,2.33)
 assert(saved.equals(await canvas(p)))
 await click(p,'motion-tab')
 await click(p,'relief')
 const relief=await canvas(p)
 await drag(p,'art',126,77)
 assert(!relief.equals(await canvas(p)))
 await click(p,'shells')
 const shells=await canvas(p)
 await click(p,'front');assert(!shells.equals(await canvas(p)))
 await click(p,'relief');assert(relief.equals(await canvas(p)))
 await click(p,'flat');assert(saved.equals(await canvas(p)))
 console.log('Mirror switch, chamber edit, relief, shells, front framing and exact wrap passed')
 await click(p,'optics-tab')
 await click(p,'lock-symmetry')
 await click(p,'hold-pieces')
 await fill(p,'seed',50712)
 assert.equal(await p.inputValue('#symmetry'),'12')
 await seek(p,0)
 await click(p,'customize-palette')
 await hex(p,'Glass base','1458b4')
 await click(p,'key-palette')
 await click(p,'key-rotation')
 await click(p,'motion-tab')
 await click(p,'relief')
 await click(p,'key-camera')
 await seek(p,6)
 await drag(p,'art',76,45)
 await click(p,'optics-tab')
 await hex(p,'Glass base','#e68012')
 await click(p,'value-rotation');await fill(p,'name-input',15)
 await seek(p,3)
 assert.equal(await p.getByLabel('Glass base color').inputValue(),'#7d6c63')
 await composeForExport(p)
 await click(p,'save-as');await fill(p,'name-input','QA reflection')
 assert.equal(await p.textContent('#title'),'QA reflection')
 const atThree=await canvas(p)
 await p.reload()
 await p.waitForSelector('#play')
 assert.equal(await p.textContent('#title'),'QA reflection')
 assert(atThree.equals(await canvas(p)),'reload pose')
 await click(p,'export');await click(p,'json-tab');await download(p,'study.json')
 const project=JSON.parse(fs.readFileSync(out+'study.json'))
 assert.equal(project.playhead,3)
 assert.equal(project.study.seed,50712)
 assert.equal(project.study.tracks.camera.length,2)
 assert.equal(project.study.tracks.rotation.length,2)
 assert.equal(project.study.tracks.rotation[1].value,15)
 assert.deepEqual(project.study.tracks.palette.map(k=>[k.time,k.value[1]]),[[0,'1458b4'],[6,'e68012']])
 assert.equal(project.study.style,'relief')
 const layout=project.study.composition
 assert.equal(project.version,2)
 assert.equal(layout.layout,'quad')
 assert.equal(layout.gap,5)
 assert.equal(layout.background,'#172963')
 assert.equal(layout.frames[1].phase,62)
 assert.equal(layout.frames[1].pattern.name,'Event Horizon')
 assert.deepEqual(layout.frames[1].pattern.tracks.glow.map(k=>[k.time,k.value]),[[3,68],[6,25]])
 assert(!layout.frames[0].pattern&&!layout.frames[2].pattern&&!layout.frames[3].pattern)
 await click(p,'live');await p.waitForFunction(()=>!!document.fullscreenElement)
 await p.keyboard.press('ArrowRight')
 assert.equal(await p.textContent('#title'),'Amber Bloom')
 await p.keyboard.press('3');assert.equal(await p.textContent('#title'),'Twin Pulse')
 await p.keyboard.press('ArrowLeft');assert.equal(await p.textContent('#title'),'Event Horizon')
 await p.keyboard.press('Escape')
 await p.waitForFunction(()=>!document.fullscreenElement&&!document.querySelector('#app').classList.contains('live'))
 await p.close()
 const q=await page()
 await click(q,'library')
 await q.setInputFiles('#file-input',out+'study.json')
 await q.waitForFunction(()=>document.querySelector('#title').textContent==='QA reflection')
 assert(atThree.equals(await canvas(q)),'new browser project transfer pose')
 assert.equal(await q.getByLabel('Glass base color').inputValue(),'#7d6c63')
 console.log('Custom palette, seed, locks, tracks, name, reload, fullscreen keyboard and transfer passed')
 const samples=[0,1,90,180,270,358,359]
 for(const frame of samples){
   await seek(q,frame/30)
   fs.writeFileSync(out+'preview-'+frame+'.png',await canvas(q))
 }
 await seek(q,12)
 assert(fs.readFileSync(out+'preview-0.png').equals(await canvas(q)))
 if(process.env.QUICK)return
 for(const fmt of (process.env.FORMATS||'mp4 zip webm').split(' ')){
   await click(q,'export')
   if(fmt==='zip'){await click(q,'zip-tab')}
   else{
     if(fmt==='webm'){await click(q,'wide');await click(q,'fps60')}
     await q.waitForSelector('#'+fmt+':enabled')
     await click(q,fmt)
   }
   const file='loop.'+fmt
   await download(q,file)
   if(fmt==='zip'){
     const list=execFileSync('unzip',['-Z1',out+file],{encoding:'utf8'}).trim().split('\n')
     assert.deepEqual(list,Array.from({length:360},(_,i)=>'frame_'+String(i).padStart(4,'0')+'.png'))
     for(const frame of samples){
       const img=execFileSync('unzip',['-p',out+file,list[frame]],{maxBuffer:10e6})
       assert.equal(img.readUInt32BE(16),1080);assert.equal(img.readUInt32BE(20),1080)
       const expected=fs.readFileSync(out+'preview-'+frame+'.png')
       assert(img.equals(expected),'PNG frame mismatch at '+frame)
     }
     console.log('360 numbered PNGs, byte-identical to live preview for frames',samples.join(', '))
   }else {
     await checkVideo(file,fmt==='webm'?60:30,fmt==='webm'?1920:1080)
     if(fmt==='mp4')await compareLoop(q)
   }
 }
}
try{if(process.env.CHECK_VIDEO)await compareLoop(await page());else await verify();assert.deepEqual(errors,[]);console.log('All requested checks passed')}
finally{if(errors.length)console.error(errors);await browser.close()}
