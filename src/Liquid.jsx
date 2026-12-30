import StatementMark from './components/StatementMark'
import {useAuth} from './lib/AuthContext'
import {useState,useEffect,useLayoutEffect,useRef,useId,createContext,useContext} from 'react'
import {flushSync} from 'react-dom'
import {MotionConfig} from 'framer-motion'
import {useTheme} from 'next-themes'
import {useAppTheme} from './lib/ThemeContext'
import {useNavigate} from 'react-router-dom'
import {formatCurrency,shiftMonthKey} from './lib/format'
import {ChevronDown,Check,Eye,EyeOff,Landmark,Banknote,ArrowUpRight,Wallet,Users,Settings2} from 'lucide-react'

import {presets as palettes, palette, apply} from './prism'
const Context=createContext(null)
const modes=['Balanced','Ultra','Battery Saver','Reduced Motion']
const store=(k,v)=>{try{localStorage.setItem(k,v)}catch{}}
const read=k=>{try{return localStorage.getItem(k)}catch{return null}}
const root=document.documentElement
export const quiet=()=>root.dataset.quiet==='true'||matchMedia('(prefers-reduced-motion:reduce)').matches
export function Liquid({children}){
 const {user}=useAuth()
 const scope=user?.id ? 'prism.'+user.id+'.' : 'prism.guest.'
 return <PaletteScope key={scope} scope={scope}>{children}</PaletteScope>
}
function PaletteScope({children,scope}){
 const {theme,setTheme,themes}=useAppTheme()
 const {resolvedTheme}=useTheme()
 const [local,change]=useState(()=>read(scope+'liquid-palette'))
 const [tone,color]=useState(()=>/^#[a-f0-9]{6}$/i.test(read(scope+'liquid-custom'))?read(scope+'liquid-custom'):'#96E4CB')
 const [finish,material]=useState(()=>read(scope+'prism-material')||'auto')
 const transition=useRef(null),revision=useRef(0)
 const [mode,setMode]=useState(()=>modes.includes(read('liquid-mode'))?read('liquid-mode'):modes[0])
 const [reduce,setReduce]=useState(()=>matchMedia('(prefers-reduced-motion:reduce)').matches)
 useEffect(()=>{const m=matchMedia('(prefers-reduced-motion:reduce)'),f=()=>setReduce(m.matches);m.addListener(f);return()=>m.removeListener(f)},[])
 const [saved,notify]=useState('')
 useEffect(()=>{
   let timer
   const show=e=>{clearTimeout(timer);notify(e.detail);timer=setTimeout(()=>notify(''),2200)}
   window.addEventListener('liquid-saved',show)
   return ()=>{clearTimeout(timer);window.removeEventListener('liquid-saved',show)}
 },[])
 const fallback=theme
 const active=local==='custom'||palettes.some(x=>x[0]===local)?local:fallback
 const minimal=reduce||mode==='Reduced Motion'||mode==='Battery Saver'
 const dark=resolvedTheme!=='light'
 const glass=finish==='glass'||(finish==='auto'&&active==='glass')
 function setFinish(v){material(v);store(scope+'prism-material',v)}
 useLayoutEffect(()=>{
  apply(palette(active,tone,dark),dark,active,glass)
  root.dataset.quality=mode
  root.dataset.quiet=String(minimal)
 },[tone,dark,mode,minimal,active,glass])
 useLayoutEffect(()=>{
  if (minimal) transition.current?.skipTransition?.()
 },[minimal])
 useLayoutEffect(()=>{
  return () => {
   revision.current++
   transition.current?.skipTransition?.()
  }
 },[])
 function choose(id,e,value){
  const version=++revision.current
  transition.current?.skipTransition?.()
  const commit=()=>{
   if(version!==revision.current)return
   if(id==='glass'&&active!=='glass')setFinish('auto')
   if(value){color(value);store(scope+'liquid-custom',value)}
   const localOnly=themes.some(t=>t.id===id)?'':id
   change(localOnly);store(scope+'liquid-palette',localOnly)
   if(themes.some(t=>t.id===id))setTheme(id)
  }
  if(mode!=='Ultra'||!document.startViewTransition||minimal||!e||document.hidden||matchMedia('(update:slow)').matches){commit();return}
  const b=e.currentTarget.getBoundingClientRect()
  root.style.setProperty('--origin',(b.x+b.width/2)+'px '+(b.y+b.height/2)+'px')
  transition.current=document.startViewTransition(()=>flushSync(commit))
  const running=transition.current
  running.ready.catch(()=>{})
  running.finished.finally(()=>{if(transition.current===running)transition.current=null}).catch(()=>{})
 }
 return <Context.Provider value={{active,tone,choose,mode,setMode,reduce,dark,glass,setFinish}}><MotionConfig reducedMotion={minimal?'always':'user'}>{children}{saved&&<div role="status" className="saved"><Check size={17}/>{saved}</div>}</MotionConfig></Context.Provider>
}
export function Picker(){
 const {active,tone,choose,dark,glass,setFinish}=useContext(Context)
 const [draft,setDraft]=useState(tone)
 useEffect(()=>setDraft(tone),[tone])
 const current=palettes.find(p=>p[0]===active)?.[1]||'Custom'
 return <div className="prism-picker">
 <div className="prism-heading"><b>Color theme</b><span role="status">{current}</span></div>
 <div className="prism-grid">{palettes.map(([id,name])=>{
  const p=palette(id,tone,dark)
  return <button key={id} aria-pressed={active===id} type="button" onClick={e=>choose(id,e)}
   style={{'--sample':p.bg,'--paper':p.card,'--tone':p.primary,'--a':p.hero,'--b':p.end,'--line':p.tint}}>
   <span className="mini" aria-hidden="true"><i><StatementMark/></i><i/><i/></span>
   <span>{name}{active===id&&<Check size={15}/>}</span>
  </button>
 })}</div>
 <div className="prism-heading"><b>Navigation</b><button type="button" role="switch" aria-checked={glass} aria-label="Glass navigation" onClick={()=>setFinish(glass?'solid':'glass')}>{glass?'Glass':'Solid'}<i/></button></div>
 <button type="button" className="resume-tone" aria-label="Use saved custom color" aria-pressed={active==='custom'} onClick={e=>choose('custom',e,tone)}><i style={{backgroundColor:tone}}/>My color<span>{tone.toUpperCase()}</span>{active==='custom'&&<Check size={16}/>}</button>
 <label className="custom-color">Custom accent <input type="color" value={tone} onChange={e=>choose('custom',null,e.target.value)}/>{active==='custom'&&<Check size={16}/>}</label><label className="custom-color">Hex color<input aria-label="Hex color" className="hex" value={draft} maxLength={7} onBlur={()=>setDraft(tone)} onChange={e=>{const v=e.target.value;setDraft(v);if(/^#?[0-9a-f]{6}$/i.test(v))choose('custom',null,v.startsWith('#')?v:'#'+v)}}/></label><p className="text-xs text-muted-foreground">Colors adapt to the appearance mode for contrast. Saved on this device.</p></div>
}
export function Quality(){
 const {mode,setMode,reduce}=useContext(Context)
 return <div className="quality">{modes.map((m,i)=><button key={m} aria-pressed={m===mode} onClick={()=>{store('liquid-mode',m);setMode(m)}}><div>{m}<small>{['Light glass and short transitions','Extra depth on touch and hover','Solid surfaces and minimal motion','No decorative movement'][i]}</small></div>{mode===m&&<Check size={18}/>}</button>)}{reduce&&<p>System reduced motion is active.</p>}</div>
}
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const money=new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})
export function Spending({label,total,symbol,share,delta,sparkValues:v,month}){
 const [index,set]=useState(5),[more,expand]=useState(false)
 const id=useId().replaceAll(':','')
 const pointer=useRef(null)
 const max=Math.max(1,...v)
 const pts=v.map((value,i)=>[12+55*i,90-74*value/max])
 const names=v.map((_,i)=>{const k=shiftMonthKey(month,i-5);return months[Number(k.slice(5))-1]+' '+k.slice(0,4)})
 const line=pts.map(([x,y],i)=>i?'C'+(x-29)+' '+pts[i-1][1]+' '+(x-26)+' '+y+' '+x+' '+y:'M'+x+' '+y).join(' ')
 function inspect(e) {
  const track=pointer.current
  if (!track || track.id!==e.pointerId) return
  const x=(e.clientX-track.left)*299/track.width
  const next=Math.max(0,Math.min(5,Math.round((x-12)/55)))
  if (track.last!==next) {track.last=next;set(next)}
 }
 const amount=formatCurrency(v[index],symbol)
 const [units, fraction]=money.format(index===5?total:v[index]).split('.')
 return <section className="spending-pocket mint-hero">
  <StatementMark/>
  <div className="readout"><span>{index===5?label:names[index]+' spend'}</span><button aria-label="Spending details" aria-expanded={more} onClick={()=>expand(!more)}><ChevronDown size={18}/></button></div>
  <strong className="amount-xl"><span>{symbol}</span>{units}<span>.{fraction}</span></strong>
  <div className="comparative">{index===5?(delta==null?'No spend last month':Math.abs(delta).toFixed(0)+'% '+(delta>0?'more':delta<0?'less':'change')+' than last month'):<button onClick={()=>set(5)}>Back to {names[5]}</button>}<span>{index===5&&share}</span></div>
  <div className="trace" role="slider" aria-label="Inspect six months of spending" aria-valuemin={0} aria-valuemax={5} aria-valuenow={index} aria-valuetext={names[index]+' '+amount} tabIndex={0}
    onPointerDown={e=>{
      if(!e.isPrimary || e.button!==0)return
      const {width,left}=e.currentTarget.getBoundingClientRect()
      pointer.current={width,left,id:e.pointerId}
      e.currentTarget.setPointerCapture(e.pointerId)
      inspect(e)
    }} onPointerMove={inspect} onLostPointerCapture={()=>{pointer.current=null}}
    onKeyDown={e=>{const i={ArrowLeft:index-1,ArrowDown:index-1,ArrowRight:index+1,ArrowUp:index+1,Home:0,End:5}[e.key];if(i!=null){e.preventDefault();set(Math.max(0,Math.min(5,i)))}}}>
   <svg viewBox="0 0 299 106" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".26"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs>
    {[16,53,90].map(y=><path key={y} d={'M12 '+y+'h275'} stroke="currentColor" opacity=".18" strokeDasharray="2 4"/>)}
    <path d={line+' V102 H12Z'} fill={'url(#'+id+')'}/>
    <path className="stroke" d={line} pathLength="1" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/>
    <circle className="probe" cx={pts[index][0]} cy={pts[index][1]} r="10" fill="currentColor" opacity=".16"/>
    <path d={'M'+pts[index][0]+' 9V94'} stroke="currentColor" opacity=".48" strokeDasharray="3 3"/>
    {pts.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i===index?5:2} stroke="currentColor" strokeWidth="2" fill={i===index?'hsl(var(--hero))':'currentColor'}/>)}
   </svg>
   <div>{names.map((x,i)=><span key={x} data-active={i===index}>{x.slice(0,3)}</span>)}</div>
  </div>
  {more&&<ol className="fold">{names.map((x,i)=><li key={x}>{x}<b>{formatCurrency(v[i],symbol)}</b></li>)}</ol>}
 </section>
}
export function Accounts({group,symbol}){
 const [mask,hide]=useState(false),[open,pick]=useState('')
 const nav=useNavigate()
 return <section className="accounts"><header><span>Balances</span><button onClick={()=>hide(!mask)} aria-label={mask?'Show balances':'Hide balances'}>{mask?<EyeOff size={17}/>:<Eye size={17}/>}</button></header>
 <div>{[['Bank',group?.bank_balance,Landmark],['Cash',group?.cash_balance,Banknote]].map(([name,value,Icon])=><button key={name} aria-expanded={name===open} onClick={()=>pick(open===name?'':name)}><Icon size={18}/><span>{name}</span><b key={String(value)}>{mask?'••••':symbol+money.format(value||0)}</b></button>)}</div>
 {open&&<div className="fold accountInfo"><span>{open} · Shared family balance</span><button onClick={()=>nav('/family')}>Family <ArrowUpRight size={16}/></button></div>}</section>
}
export function Reservoir({pct}){
 const id=useId().replaceAll(':','')
 const level=Math.max(0,Math.min(100,pct))
 return <svg className="reservoir" viewBox="0 0 60 60" aria-hidden="true">
 <defs><clipPath id={id}><circle cx="30" cy="30" r="24"/></clipPath></defs>
 <circle cx="30" cy="30" r="28" fill="none" stroke="currentColor" opacity=".2" strokeWidth="3"/>
 <circle className="ringProgress" cx="30" cy="30" r="28" fill="none" stroke="currentColor" pathLength="100" strokeDasharray="100" strokeDashoffset={100-level} transform="rotate(-90 30 30)" strokeLinecap="round" strokeWidth="3"/>
 <g clipPath={'url(#'+id+')'}><path className="water" style={{transform:'translateY('+(54-.48*level)+'px)'}} d="M0 0 Q15 -5 30 0T60 0 V60H0Z" fill="currentColor" opacity={level===0?0:.38}/></g>
 <path d="M20 31l7 7 14-16" stroke="currentColor" strokeWidth="3" fill="none" opacity={level>=100?1:0}/>
 </svg>
}
export function Activity({expenses,members,symbol}){
 const [who,set]=useState('')
 const list=expenses.filter(e=>!who||e.created_by_id===who)
 return <section className="activity"><h2>Recent family spending</h2>
 <div><button aria-pressed={!who} onClick={()=>set('')}>All</button>{members.map(m=><button key={m.user_id} aria-pressed={who===m.user_id} onClick={()=>set(m.user_id)}>{m.user_name}</button>)}</div>
 <ol>{list.slice(0,6).map(e=><li key={e.id}><div>{e.note||e.category_name}<small>{members.find(m=>m.user_id===e.created_by_id)?.user_name||'Member'} · {e.date}</small></div><b>{formatCurrency(e.amount,symbol)}</b></li>)}</ol>{!list.length&&<p>No recorded expenses</p>}</section>
}
