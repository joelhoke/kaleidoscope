import {all,el,paletteOption} from './layout.ts'
import {type Palette} from './study.ts'

type Actions = {
  begin:()=>void, pause:()=>void, change:(colors:string[])=>void, message:(text:string)=>void
}

export function paletteEditor(actions:Actions) {
  const panel=el('#custom-palette')
  const fields=all('.color-field',panel).map(field=>({
    index:Number(field.dataset.stop),
    picker:el<HTMLInputElement>('input[type=color]',field),
    hex:el<HTMLInputElement>('input[type=text]',field)
  }))
  let current:Palette | undefined
  for(const {index,picker,hex} of fields){
    // A drag in the system picker can emit many updates. Undo the whole
    // gesture in one step while keeping every intermediate preview live.
    let editing=false
    function apply(value:string){
      if(!Array.isArray(current)||current[index]===value)return
      if(!editing){actions.begin();editing=true}
      const next=[...current]
      next[index]=value
      actions.change(next)
    }
    picker.onfocus=actions.pause
    picker.oninput=()=>apply(picker.value.slice(1))
    picker.onchange=()=>{apply(picker.value.slice(1));editing=false}
    picker.onblur=()=>{editing=false}
    const read=()=>hex.value.trim().replace(/^#/,'').toLowerCase()
    hex.onfocus=()=>{actions.pause();hex.select()}
    hex.oninput=()=>{
      const value=read()
      if(/^[0-9a-f]{6}$/.test(value))apply(value)
    }
    hex.onkeydown=e=>{
      if(e.key==='Escape')hex.value=picker.value
      if(e.key==='Enter'||e.key==='Escape')hex.blur()
    }
    hex.onblur=()=>{
      const value=read()
      if(/^[0-9a-f]{3}$/.test(value))apply(value.replace(/./g,'$&$&'))
      else if(!/^[0-9a-f]{6}$/.test(value))actions.message('Enter a 3- or 6-digit hex color.')
      hex.value=picker.value
      editing=false
    }
  }
  return (value:Palette)=>{
    if(value===current||Array.isArray(value)&&Array.isArray(current)&&value.join()===current.join())return
    current=value
    const custom=Array.isArray(value)
    panel.hidden=!custom
    el('#customize-palette').hidden=custom
    el('#swap-palette').hidden=!custom
    el('#selected-palette').innerHTML=paletteOption(value)
    if(custom)for(const {index,picker,hex} of fields){
      const css='#'+value[index].toLowerCase()
      if(picker.value!==css)picker.value=css
      if(hex!==document.activeElement)hex.value=css
    }
  }
}
