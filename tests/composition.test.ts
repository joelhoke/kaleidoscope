import test from 'node:test'
import assert from 'node:assert/strict'
import {composition,frameAt,framePattern,frameRects,layouts,phaseAt,resizeGrid,snapshot,type Layout} from '../src/composition.ts'
import {change,copy,initialLibrary,parseProject,project,sample,setKey} from '../src/study.ts'
import {loadLibrary,saveLibrary} from '../src/storage.ts'

test('legacy Twin Pulse migrates to an opposing pair and motion is independent of layout',()=>{
  for(const {edit} of initialLibrary().entries){
    const file={...project(edit,4.25),version:1,study:snapshot(edit)}
    const restored=parseProject(file)
    assert.deepEqual(restored.study,edit)
    assert.equal(restored.time,4.25)
    assert.equal(project(restored.study,0).version,2)
  }
  const twin=initialLibrary().entries[2].edit,c=twin.composition
  assert.equal(c.layout,'side')
  assert.deepEqual(c.frames.map((_,i)=>phaseAt(c,i)),[0,180])
  twin.motion='inward'
  assert.equal(c.frames.length,2)
  resizeGrid(c,'triptych')
  assert.deepEqual(c.frames.map((_,i)=>phaseAt(c,i)),[0,120,240])
  c.frames[1].phase=77
  resizeGrid(c,'custom',5,4)
  assert.equal(phaseAt(c,1),77)
  assert.equal(twin.motion,'inward')
})
test('all layouts tile odd-sized viewports, and gutters are outside the hit areas',()=>{
  for(const name of Object.keys(layouts) as Layout[]){
    const c=composition(name)
    if(name==='custom')resizeGrid(c,'custom',6,5)
    const rects=frameRects(c,1431,777)
    assert.equal(rects.length,c.columns*c.rows)
    assert.equal(rects.reduce((area,r)=>area+r.width*r.height,0),1431*777)
    for(const [i,r] of rects.entries()){
      assert.equal(frameAt(rects,r.x,r.y),i)
      assert.equal(frameAt(rects,r.x+r.width-1,r.y+r.height-1),i)
      if(i%c.columns)assert.equal(rects[i-1].x+rects[i-1].width,r.x)
      if(i>=c.columns)assert.equal(rects[i-c.columns].y+rects[i-c.columns].height,r.y)
    }
    c.gap=12
    const spaced=frameRects(c,1431,777)
    assert.equal(frameAt(spaced,0,0),-1)
    assert.equal(frameAt(spaced,1430,776),-1)
    for(const r of spaced)assert.equal(frameAt(spaced,r.x-1,r.y),-1)
  }
})
test('embedded sources own independent wheels, palette, camera and animation across transfers',()=>{
  const [a,b]=initialLibrary().entries
  const s=a.edit
  s.composition=composition('quad')
  s.composition.frames[1]={pattern:snapshot(b.edit),phase:33}
  assert.equal(framePattern(s,2),s)
  const solo=framePattern(s,1)
  solo.pieces[0].color='#552288'
  change(solo,'palette',0,['030211','ee0044','ffefef','000011','0084ff','bbeeff'])
  setKey(solo,'camera',0,{pitch:1,yaw:12,zoom:1})
  setKey(solo,'camera',6,{pitch:31,yaw:32,zoom:2})
  assert.equal(b.edit.pieces[0].color,'')
  assert.equal(s.tracks.camera,undefined)
  assert.deepEqual(sample(solo,3).camera,{pitch:16,yaw:22,zoom:1.5})
  const out=parseProject(JSON.parse(JSON.stringify(project(s,3))))
  assert.deepEqual(out.study,s)
  assert.equal('composition' in framePattern(out.study,1),false)
  assert.deepEqual(sample(framePattern(out.study,1),12),sample(solo,0))
})
test('invalid grids, nested compositions and malformed independent patterns are rejected',()=>{
  const input=project(initialLibrary().entries[0].edit,0)
  for(const value of [{layout:'missing'},{layout:'custom',rows:7},{columns:0},{columns:1.2},
    {background:'red'},{gap:21},{gap:-2},{frames:[]},{frames:[{phase:-1}]},{frames:[{phase:361}]},
    {frames:[{pattern:input.study}]},{frames:[{pattern:{}}]},{frames:[{pattern:null}]}]){
    const raw=copy(input)
    Object.assign(raw.study.composition,value)
    assert.throws(()=>parseProject(raw))
  }
  assert.throws(()=>parseProject({...input,study:snapshot(input.study)}))
})
test('browser storage deduplicates independent wheels and loads pre-composition libraries',()=>{
  const data=new Map<string,string>()
  Object.defineProperty(globalThis,'localStorage',{value:{getItem:(k:string)=>data.get(k),setItem:(k:string,v:string)=>data.set(k,v)}})
  const lib=initialLibrary()
  saveLibrary(lib)
  const key='kaleidoscope.library.3',legacy=JSON.parse(data.get(key)!)
  for(const e of legacy.entries){delete e.original.composition;delete e.edit.composition}
  data.set(key,JSON.stringify(legacy))
  assert.deepEqual(loadLibrary(),lib)
  const first=lib.entries[0]
  first.edit.composition=composition('nine')
  first.frame=7
  for(const frame of first.edit.composition.frames)frame.pattern=snapshot(lib.entries[1].edit)
  saveLibrary(lib)
  assert.equal(JSON.parse(data.get(key)!).wheels.length,3)
  const restored=loadLibrary()
  assert.deepEqual(restored,lib)
  const frames=restored.entries[0].edit.composition.frames
  frames[1].pattern!.pieces.length=0
  assert(frames[2].pattern!.pieces.length>0)
})
