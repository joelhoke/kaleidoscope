import test from 'node:test'
import assert from 'node:assert/strict'
import {initialLibrary, between, change, copy, duration, parseProject, project, randomize, sample, setKey, wrap} from '../src/study.ts'
import {boundary, D, rotate} from '../src/chamber.ts'
import {loadLibrary, saveLibrary} from '../src/storage.ts'
const fresh=()=>initialLibrary().entries[0].edit
test('all starting motions contain an editable glass wheel',()=>{
  const entries=initialLibrary().entries
  assert.equal(new Set(entries.map(x=>x.edit.motion)).size,3)
  for(const {edit} of entries){
    const input=project(edit,2)
    assert.deepEqual(parseProject(JSON.parse(JSON.stringify(input))).study,edit)
    assert(edit.pieces.length>10)
  }
})
test('a seed reproduces the glass and settings, and locks protect chosen values',()=>{
  const a=fresh(),b=fresh()
  randomize(a,18294)
  randomize(b,18294)
  assert.deepEqual(a,b)
  setKey(a,'rotation',3,30)
  a.locks=['symmetry','rotation'];a.holdPieces=true
  randomize(a,48)
  assert.deepEqual(a.pieces,b.pieces)
  assert.equal(a.values.symmetry,b.values.symmetry)
  assert.equal(sample(a,3).rotation,30)
  assert.notEqual(a.values.phase,b.values.phase)
})
test('interpolate around the loop without an endpoint duplicate',()=>{
  const a=fresh()
  setKey(a,'glow',0,20);setKey(a,'glow',6,80)
  change(a,'glow',12,20)
  assert.equal(a.tracks.glow?.length,2)
  assert.equal(sample(a,3).glow,50)
  assert.equal(sample(a,9).glow,50)
  assert.equal(sample(a,0).glow,sample(a,12).glow)
  assert(Math.abs(sample(a,-.001).glow-sample(a,.001).glow)<1e-6)
  const frames=Array.from({length:duration*30},(_,i)=>wrap(i/30))
  assert.equal(new Set(frames).size,360)
  assert.equal(frames.at(-1),359/30)
})
test('camera, palette, piece edits and animation survive JSON transfer',()=>{
  const a=fresh()
  a.pieces[2].color='#123456'
  for (const [t,v] of [[0,1],[6,2]]){
    setKey(a,'camera',t,{yaw:v*20,pitch:v*12,zoom:v})
    setKey(a,'palette',t,v)
  }
  const b=parseProject(JSON.parse(JSON.stringify(project(a,3))))
  assert.deepEqual(b.study,a)
  assert.equal(b.time,3)
  assert.equal(between(b.study.tracks.palette!,3).mix,.5)
  assert.deepEqual(sample(b.study,3).camera,{yaw:30,pitch:18,zoom:1.5})
  assert.deepEqual(sample(a,12),sample(a,0))
})
test('invalid files cannot replace the working study',()=>{
  const input=project(fresh(),2)
  const invalid=copy(input)
  invalid.study.pieces[0].color='red'
  for(const raw of [null,{},invalid,{...input,version:5},{...input,playhead:24},{...input,study:{...input.study,mirrors:4}}])assert.throws(()=>parseProject(raw))
})
test('three mirror openings have the specified interior angles',()=>{
  for(const [i,expected] of [[0,[60,60,60]],[1,[45,45,90]],[2,[30,60,90]]] as const){
    const points=boundary(10,true,i)
    const angles=points.map((a,k)=>{
      const b=points[(k+1)%3],c=points[(k+2)%3]
      return Math.round(Math.acos(((b.x-a.x)*(c.x-a.x)+(b.y-a.y)*(c.y-a.y))/(Math.hypot(b.x-a.x,b.y-a.y)*Math.hypot(c.x-a.x,c.y-a.y)))/D)
    }).sort((a,b)=>a-b)
    assert.deepEqual(angles,expected)
  }
  const pos=rotate(.6,.34,.72),back=rotate(pos.x,pos.y,-.72)
  assert(Math.abs(.6-back.x)+Math.abs(.34-back.y)<1e-6)
})
test('library compression round-trips independent wheels and edits',()=>{
  const data=new Map<string,string>()
  Object.defineProperty(globalThis,'localStorage',{value:{getItem:(k:string)=>data.get(k),setItem:(k:string,v:string)=>data.set(k,v)}})
  const lib=initialLibrary()
  lib.entries[0].edit.pieces[3].color='#123abc'
  saveLibrary(lib)
  const loaded=loadLibrary()
  assert.deepEqual(loaded,lib)
  loaded.entries[1].edit.pieces.length=0
  assert(loaded.entries[1].original.pieces.length>0)
})
