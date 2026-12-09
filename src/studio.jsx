import React,{useEffect,useRef,useState,useSyncExternalStore} from "react";
import {createRoot} from "react-dom/client";
import {motion,AnimatePresence,MotionConfig,useScroll,useTransform,useMotionValueEvent} from "motion/react";
import {createTimeline,animate,stagger} from "animejs";
import {installRibbon} from "./ink-ribbon";
import {installPrintSwitcher} from "./print-switcher";
import {StudioOrder} from "./StudioOrder";

const preference=matchMedia("(prefers-reduced-motion: reduce)");
function subscribeMotion(callback){
  preference.addEventListener("change",callback);
  window.addEventListener("studio-motion",callback);
  return ()=>{preference.removeEventListener("change",callback);window.removeEventListener("studio-motion",callback);};
}
function useStudioReduced(){
  return useSyncExternalStore(subscribeMotion,()=>preference.matches&&!document.documentElement.classList.contains("studio-motion-on"));
}
const ease=[.22,1,.36,1];
const transition={duration:.54,ease};
const gallery=document.querySelector("#gallery-grid");
const pieces=[...gallery.children].map(card=>({src:card.dataset.artwork,thumb:card.querySelector("img").getAttribute("src"),alt:card.querySelector("img").alt,title:card.querySelector(".artwork-title").textContent,width:Number(card.querySelector("img").getAttribute("width")),height:Number(card.querySelector("img").getAttribute("height"))}));
function Artwork({piece,index,open}){
  const reduced=useStudioReduced();
  return <motion.button type="button" className="exhibit" aria-haspopup="dialog" onClick={()=>open(index)} whileTap={{scale:.99}} initial={false} whileInView={{opacity:1}} viewport={{once:true}}>
    <motion.span className="exhibit-image" initial={reduced?false:{clipPath:"inset(0 0 46% 0)"}} whileInView={{clipPath:"inset(0 0 0% 0)"}} viewport={{once:true}} transition={transition}><motion.img layoutId={"piece-"+index} src={piece.thumb} alt={piece.alt} loading="lazy" decoding="async" width={piece.width} height={piece.height}/></motion.span>
    <span className="exhibit-caption"><span>{piece.title}</span><span aria-hidden="true">＋</span></span></motion.button>;
}
function Gallery(){
  const reduced=useStudioReduced();
  const section=useRef(document.querySelector("#gallery"));
  const {scrollYProgress}=useScroll({target:section,offset:["start start","end end"]});
  useMotionValueEvent(scrollYProgress,"change",value=>{
    section.current.style.setProperty("--exhibit-progress",value.toFixed(4));
  });
  useEffect(()=>{
    section.current.classList.toggle("cinema",!reduced);
    section.current.style.setProperty("--exhibit-progress",scrollYProgress.get().toFixed(4));
    return ()=>section.current.classList.remove("cinema");
  },[reduced,scrollYProgress]);
  const fromHash=()=>{const n=pieces.findIndex(p=>"#art-"+p.src.split("/").pop().split(".")[0]===location.hash);return n<0?null:n;};
  const [active,select]=useState(fromHash),dlg=useRef(null),trigger=useRef(null),pushed=useRef(false);
  const url=i=>"#art-"+pieces[i].src.split("/").pop().split(".")[0];
  const open=i=>{trigger.current=document.activeElement;pushed.current=true;history.pushState(null,"",url(i));select(i);};
  const shift=d=>{const i=(active+d+pieces.length)%pieces.length;history.replaceState(null,"",url(i));select(i);};
  const close=()=>{select(null);if(pushed.current){pushed.current=false;history.back();}else{history.replaceState(null,"","#gallery");select(null);}};
  useEffect(()=>{const read=()=>select(fromHash());addEventListener("hashchange",read);return ()=>removeEventListener("hashchange",read);},[]);
  const shown=active!==null;
  useEffect(()=>{if(shown && dlg.current && !dlg.current.open)dlg.current.showModal();},[shown]);
  return <>{pieces.map((piece,i)=><Artwork key={piece.src} piece={piece} index={i} open={open}/>)}<AnimatePresence onExitComplete={()=>trigger.current?.focus({preventScroll:true})}>{shown&&<motion.dialog ref={dlg} id="art-viewer" aria-label="Просмотр работы" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onCancel={e=>{e.preventDefault();close();}} onKeyDown={e=>{if(e.key==="ArrowLeft")shift(-1);if(e.key==="ArrowRight")shift(1);}}>
  <button className="close" type="button" aria-label="Закрыть просмотр" onClick={close}>×</button><motion.figure key={active} initial={{opacity:0}} animate={{opacity:1}} transition={transition}><motion.img layoutId={"piece-"+active} src={pieces[active].src} alt={pieces[active].alt}/><figcaption>{pieces[active].title}</figcaption></motion.figure><div className="lightbox-controls"><button type="button" aria-label="Предыдущая работа" onClick={()=>shift(-1)}>←</button><button type="button" aria-label="Следующая работа" onClick={()=>shift(1)}>→</button></div></motion.dialog>}</AnimatePresence></>;
}
function Choreography(){
  useEffect(()=>installPrintSwitcher(pieces),[]);
  const reduced=useStudioReduced(),{scrollY}=useScroll();
  useEffect(()=>installRibbon(document.querySelector(".hero"),reduced),[reduced]);
  const depth=useTransform(scrollY,[0,1000],[1,1.12]);
  useMotionValueEvent(depth,"change",v=>{if(!reduced && innerWidth>760)document.querySelector(".art-crop").style.setProperty("--depth",v);});
  useEffect(()=>{
    const words=[...document.querySelectorAll("h1 span")],letters=[];
    for(const word of words){
      const str=word.textContent;word.setAttribute("aria-label",str);
      word.replaceChildren(...Array.from(str,ch=>{const el=document.createElement("b");el.setAttribute("aria-hidden","true");el.textContent=ch===" "?"\u00a0":ch;letters.push(el);return el;}));
    }
    const scene=createTimeline({autoplay:false,defaults:{ease:"outQuart"}})
      .add(".header-inner",{opacity:[0,1],y:[-10,0],duration:620},0)
      .add(".orbit path[pathLength]",{strokeDasharray:["0 1","1 0"],duration:1700},80)
      .add(".art-crop",{clipPath:["inset(5% 0 90% 0)","inset(0% 0 0% 0)"],duration:1550},180)
      .add(letters,{opacity:[0,1],y:[".46em","0em"],delay:stagger(75),duration:1050},100);
    const replay=document.querySelector("#replay-scene");
    const buttonLabel=replay.querySelector(".replay-label");
    buttonLabel.textContent=reduced?"Включить анимации":"Повторить вступление";
    const play=()=>{scene.restart();window.dispatchEvent(new Event("studio-entrance"));};
    const stop=document.querySelector(".motion-stop");
    stop.hidden=!preference.matches||reduced;
    const setMotion=on=>{
      document.documentElement.classList.toggle("studio-motion-on",on);
      try { sessionStorage.setItem("studio-motion",on?"on":"off"); } catch {}
      window.dispatchEvent(new Event("studio-motion"));
    };
    const pause=()=>setMotion(false);
    stop.addEventListener("click",pause);
    const click=()=>{
      if(reduced)setMotion(true);else play();
    };
    replay.addEventListener("click",click);
    if(reduced){
      scene.complete();
      return ()=>{stop.removeEventListener("click",pause);replay.removeEventListener("click",click);scene.revert();for(const w of words)w.textContent=w.getAttribute("aria-label");};
    }
    const whenVisible=()=>{if(!document.hidden){play();document.removeEventListener("visibilitychange",whenVisible);}};
    if(document.hidden)document.addEventListener("visibilitychange",whenVisible);else play();
    const headings=new Map();
    const sections=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting)continue;
        const el=entry.target;
        const anim=animate(el,{clipPath:["inset(0 0 85% 0)","inset(0 0 0% 0)"],y:[26,0],duration:930,ease:"outQuart"});
        headings.set(el,anim);sections.unobserve(el);
      }
    },{threshold:.18});
    document.querySelectorAll("main section h2").forEach(el=>sections.observe(el));
    const ring=document.querySelector(".orbit g");
    const observer=new IntersectionObserver(([entry])=>{ring.style.animationPlayState=entry.isIntersecting?"running":"paused";});
    observer.observe(document.querySelector(".hero"));
    return ()=>{sections.disconnect();headings.forEach(anim=>anim.revert());stop.removeEventListener("click",pause);replay.removeEventListener("click",click);document.removeEventListener("visibilitychange",whenVisible);observer.disconnect();ring.style.removeProperty("animation-play-state");scene.revert();for(const w of words)w.textContent=w.getAttribute("aria-label");};
  },[reduced]);return null;
}
function MotionSettings({children}){const reduced=useStudioReduced();return <MotionConfig reducedMotion={reduced?"always":"never"} transition={transition}>{children}</MotionConfig>;}
function mount(el,child){createRoot(el).render(<MotionSettings>{child}</MotionSettings>);}
mount(gallery,<Gallery/>);mount(document.querySelector("#studio-order"),<><Choreography/><StudioOrder/></>);



