// The same ordered tokens drive the settings miniatures and the app.
export const presets = [["glass","Liquid Glass","B9ECFF","0D162D","1C2A46","DCE9FA","F6FAFF","203B72","55338C","75EBD4","174581"],
["default","Astra Mint","A6E9C1","0B1110","192421","E3F1E9","F8FFFB","12392D","195044","A8D5EF","155338"],
["ocean","Ocean","8CC8F5","041D2C","0E3349","D8EFF8","F2FCFF","033B63","075072","60EBD8","075279"],
["purple","Amethyst","C5B3F5","1A102B","302248","EDE4FC","FDF9FF","352169","613777","F6BEDF","5A348C"],
["sunset","Sunset","F5BE82","241410","40251D","FAE9D9","FFFAF2","692D21","853B28","FF989A","81361D"],
["titanium","Titanium","D1D5DB","1A2027","303944","E3E8EF","F6F8FC","253849","414B5F","9DCDFB","334155"],
["rose","Rose Quartz","F1B7CF","260F1F","412033","FBE3EC","FFF7FB","611F41","822D50","FFD6A0","812951"],
["obsidian","Obsidian","F5F5F5","000000","171717","ECECEC","FFFFFF","101010","242424","BEBEBE","222222"],
["forest","Forest","C1E583","131E0B","25371B","E7F0D6","FAFFF2","243F12","3E551E","FAD298","3D5619"],
["midnight","Midnight","98AFFC","0A0C22","1F2348","E3E5FF","F7F7FF","181E58","293B84","A199FF","303F94"]]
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
  dim:dark?mix(card,'#ffffff',.72):mix(hero,'#494D56',.66),
  muted:mix(card,primary,dark?.09:.10),edge:mix(card,primary,.2)}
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
  secondary:muted,'secondary-foreground':ink,input:edge,border:edge,tint,hero,'hero-end':end,
  'chart-1':primary,'chart-2':dark?second:mix(second,'#161D38',.6),'chart-3':dark?mix(tint,'#f7cb80',.6):mix(primary,'#AC5424',.63)}
 for(const [key,value] of Object.entries(tokens)) root.style.setProperty('--'+key,hsl(value))
 root.dataset.palette=id
 root.dataset.material=glass?'glass':'solid'
 root.style.backgroundColor=bg
 try { localStorage.setItem('prism-canvas-'+(dark?'dark':'light'),bg) } catch {}
 root.style.colorScheme=dark?'dark':'light'
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',bg)
}
