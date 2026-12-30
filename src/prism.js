// The same ordered tokens drive the settings miniatures and the app.
// Accent, night canvas/paper, day canvas/paper, statement pair, complement, day ink.
export const presets = [
  ["glass","Liquid Glass","B7E6FF","0C1420","192534","E7EFF5","F9FCFF","142D45","343C63","9CE2D1","1A507B"],
  ["default","Astra Mint","A6E9C1","0B1110","192421","EAF2ED","FBFEFC","10372C","194C42","ACDCE4","12533F"],
  ["ocean","Ocean","94D7FF","061B27","102E3F","E2F1F7","F7FCFF","033351","065476","72DFCE","09547E"],
  ["purple","Amethyst","D0BEFF","191428","2C2240","F0EBF8","FDFBFF","34245C","54366D","FFBDDB","59398D"],
  ["sunset","Sunset","FFC28B","211613","38251F","F8EDE0","FFF9F0","51271B","80392C","F39C94","893B1C"],
  ["titanium","Titanium","D2DAE2","191E23","2C343B","E9EDF0","FBFCFD","22313C","3A464F","9DCDFB","334155"],
  ["rose","Rose Quartz","F4C0D3","21121B","3A202D","F8E9EF","FFFAFC","531E36","722849","FFD6A0","812951"],
  ["obsidian","Obsidian","F2F2F0","000000","141414","EEEEED","FFFFFF","0E0E0E","202020","BEBEBE","222222"],
  ["forest","Forest","C6E79E","101B0F","23351E","EDF2E0","FBFEF4","213C19","375331","F1D391","34551E"],
  ["midnight","Midnight","ADBCFF","090E22","1B2341","E9ECFA","FAFAFF","141C46","253875","B4A4F8","303D8C"]
]
const mix=(a,b,t)=>'#'+a.slice(1).match(/../g).map((c,i)=>Math.round(parseInt(c,16)*(1-t)+parseInt(b.slice(1+2*i,3+2*i),16)*t).toString(16).padStart(2,'0')).join('')
export function palette(id,tone,dark){
 const p=presets.find(x=>x[0]===id)||presets[1]
 const [t,b,c,l,w,start,end,alt,deep]=p.slice(2).map(x=>'#'+x)
 const custom=id==='custom'
 const blend=(base,n)=>mix(base,tone,n)
 const bg=custom?blend(dark?'#08090c':'#ffffff',dark?.085:.14):dark?b:l
 const card=custom?blend(dark?'#16191f':'#ffffff',dark?.14:.045):dark?c:w
 const hero=custom?blend('#111321',.19):start
 const tint=custom?blend('#ffffff',.44):t
 const primary=dark?tint:custom?blend('#050913',.32):deep
 return {bg,card,hero,end:custom?blend('#171924',.27):end,tint,primary,second:custom?blend('#ffffff',.24):alt,
  ink:dark?mix(card,'#ffffff',.96):mix(hero,'#070A12',.69),
  dim:dark?mix(card,'#ffffff',.76):mix(hero,'#474A52',.66),
  muted:mix(card,primary,dark?.08:.07),edge:mix(card,primary,.16)}
}
export function hsl(hex){
 const [r,g,b]=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255)
 const m=Math.max(r,g,b),n=Math.min(r,g,b),d=m-n,l=(m+n)/2
 const hue=d===0?0:m===r?((g-b)/d+6)%6:m===g?(b-r)/d+2:(r-g)/d+4
 return hue*60+' '+(d?100*d/(1-Math.abs(2*l-1)):0)+'% '+l*100+'%'
}
export function apply(p, dark, id, glass){
 const root=document.documentElement
 const {bg,card,ink,primary,tint,muted,dim,edge,second,hero,end}=p
 const tokens={background:bg,card,foreground:ink,'card-foreground':ink,popover:card,'popover-foreground':ink,
  primary,ring:primary,'primary-foreground':dark?bg:'#ffffff',muted,'muted-foreground':dim,accent:muted,'accent-foreground':ink,
  secondary:muted,'secondary-foreground':ink,input:mix(card,primary,.38),border:edge,tint,hero,'hero-end':end,
  'secondary-ink':dark?second:mix(second,'#112033',.68),
  'chart-1':primary,'chart-2':dark?second:mix(second,'#161D38',.6),'chart-3':dark?mix(tint,'#f7cb80',.6):mix(primary,'#AC5424',.63)}
 for (const [key, value] of Object.entries(tokens)) {
  const next = hsl(value)
  if (root.style.getPropertyValue('--'+key) !== next) root.style.setProperty('--'+key, next)
 }
 if (root.dataset.palette !== id) root.dataset.palette=id
 root.dataset.material=glass?'glass':'solid'
 root.style.backgroundColor=bg
 try { localStorage.setItem('prism-canvas-'+(dark?'dark':'light'),bg) } catch {}
 root.style.colorScheme=dark?'dark':'light'
 const bar = document.querySelector('meta[name="theme-color"]')
 if (bar && bar.content !== bg) bar.content = bg
}
