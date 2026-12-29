import { useEffect,useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const getHashId = (hash) => {
  const rawId = hash.slice(1);

  try {
    return decodeURIComponent(rawId);
  } catch {
    return rawId;
  }
};

export default function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  const positions=useRef(new Map());
  useEffect(()=>{
    if(!['/','/family','/goals','/insights','/settings'].includes(pathname))return;
    const save=()=>positions.current.set(pathname,window.scrollY)
    window.addEventListener('scroll',save,{passive:true})
    return ()=>window.removeEventListener('scroll',save)
  },[pathname])

  useEffect(() => {
    if (!hash && positions.current.has(pathname)) {
      const top=positions.current.get(pathname)
      let frame,attempt=0
      function restore(){
        if(document.documentElement.scrollHeight-innerHeight>=top||attempt++>18){
          window.scrollTo({top,behavior:'instant'})
        }else frame=requestAnimationFrame(restore)
      }
      frame=requestAnimationFrame(restore)
      const stop=()=>cancelAnimationFrame(frame)
      window.addEventListener('pointerdown',stop,{once:true})
      return ()=>{stop();window.removeEventListener('pointerdown',stop)}
    }
    if (navigationType === "POP") return;

    if (hash) {
      const id = getHashId(hash);
      const timer = window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: document.documentElement.dataset.quiet==='true'?'instant':'smooth' });
      }, 50);
      return () => window.clearTimeout(timer);
    }

    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash, navigationType]);

  return null;
}
