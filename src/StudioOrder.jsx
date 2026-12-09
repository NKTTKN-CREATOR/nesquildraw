import React,{useEffect,useRef,useState} from "react";
import {AnimatePresence,motion} from "motion/react";
import {services} from "./lib/catalog";
import {animate} from "animejs";

const steps=["Тип рисунка","Стиль рисунка","Описание идеи","Референсы","Бюджет","Контактные данные","Подтверждение"];
const styles=["Хочу обсудить","Реалистичный","Стилизованный","Минималистичный"];
const empty={service:"",style:styles[0],idea:"",budget:"",client:"",telegram:""};
function Choices({choices,value,select}) {
  return <div className="choices">{choices.map(([id,label])=><motion.button type="button" key={id} aria-pressed={id===value} whileTap={{scale:.98}} onClick={()=>select(id)}>{label}<span aria-hidden="true">{value===id?"●":"○"}</span></motion.button>)}</div>;
}

function upload(file,draft,onProgress) {
  const xhr=new XMLHttpRequest();
  const promise=new Promise((resolve,reject)=>{
    xhr.open("POST","/api/studio/images");
    xhr.setRequestHeader("x-draft-id",draft);
    xhr.setRequestHeader("content-type",file.type);
    xhr.responseType="json";
    xhr.timeout=90000;
    xhr.upload.onprogress=e=>{if(e.lengthComputable) onProgress(Math.round(e.loaded/e.total*99));};
    xhr.onload=()=>xhr.status===201?resolve(xhr.response.id):reject(Error(xhr.response?.error||"Файл не сохранён. Попробуйте снова."));
    xhr.onerror=xhr.ontimeout=xhr.onabort=()=>reject(Error("Загрузка прервана."));
    xhr.send(file);
  });
  return {promise,abort:()=>xhr.abort()};
}
export function StudioOrder(){
  const [form,setForm]=useState(empty),[step,setStep]=useState(0),[files,setFiles]=useState([]),[error,setError]=useState(""),[busy,setBusy]=useState(false),[link,setLink]=useState(""),[drag,setDrag]=useState(false);
  const draft=useRef(crypto.randomUUID()),items=useRef(new Map()),title=useRef(null),mark=useRef(null),previous=useRef(0);
  const sync=()=>setFiles([...items.current.values()].map(item=>({...item})));
  const set=(key,value)=>{setForm(f=>({...f,[key]:value}));setError("");};
  useEffect(()=>{
    const choose=e=>{if(!link&&!busy){set("service",e.currentTarget.dataset.service);setStep(0);}};
    const links=[...document.querySelectorAll("[data-service]")];
    links.forEach(l=>l.addEventListener("click",choose));
    return ()=>links.forEach(l=>l.removeEventListener("click",choose));
  },[link,busy]);
  useEffect(()=>()=>{for(const item of items.current.values()){item.abort();URL.revokeObjectURL(item.url);}items.current.clear();},[]);
  useEffect(()=>{
    if(previous.current!==step){previous.current=step;title.current?.focus({preventScroll:true});}
    if(!mark.current||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const a=animate(mark.current,{rotate:[-45,45],opacity:[.4,1],duration:450});return ()=>a.revert();
  },[step]);
  async function add(list){
    setError("");
    for(const file of list){
      if(items.current.size>=5){setError("Можно добавить до пяти изображений.");break;}
      if(!["image/jpeg","image/png","image/webp"].includes(file.type)||!file.size||file.size>1572864){setError("Выберите JPG, PNG или WEBP размером до 1,5 МБ.");continue;}
      const key=crypto.randomUUID(),item={key,name:file.name,url:URL.createObjectURL(file),progress:0};
      const task=upload(file,draft.current,n=>{item.progress=n;sync();});
      item.abort=task.abort;items.current.set(key,item);sync();
      task.promise.then(id=>{item.id=id;item.progress=100;sync();}).catch(err=>{if(items.current.has(key)){item.failed=true;setError(err.message);sync();}});
    }
  }
  async function remove(item){
    const stored=items.current.get(item.key);
    if(!stored||stored.removing)return;
    stored.removing=true;sync();
    try{
      if(item.id){
        const r=await fetch("/api/studio/images/"+item.id,{method:"DELETE",headers:{"x-draft-id":draft.current}});
        if(!r.ok)throw Error();
      }
      items.current.delete(item.key);item.abort();URL.revokeObjectURL(item.url);sync();setError("");
    }catch{stored.removing=false;sync();setError("Не удалось удалить файл. Повторите попытку.");}
  }
  const handle="@"+form.telegram.trim().replace(/^@/,"");
  const brief=["/brief","Услуга: "+form.service,"Стиль: "+form.style,"Бюджет: "+(form.budget||"—"),"Имя: "+form.client.trim(),"Telegram: "+handle,"Описание: "+form.idea.trim()].join("\n");
  async function next(e){
    e.preventDefault();if(busy)return;
    if((step===0&&!form.service)||(step===2&&!form.idea.trim())||(step===5&&!form.client.trim())){setError("Заполните этот шаг, чтобы продолжить.");return;}
    if(step===5&&!/^@?[A-Za-z0-9_]{3,32}$/.test(form.telegram)){setError("Введите контакт в формате @username.");return;}
    if(step===4&&form.budget&&!/^[0-9]{1,8}$/.test(form.budget)){setError("Укажите сумму целым числом.");return;}
    if(step===3&&[...items.current.values()].some(f=>!f.id||f.removing)){setError("Дождитесь загрузки или удалите файл с ошибкой.");return;}
    setError("");
    if(step<6){setStep(step+1);return;}
    setBusy(true);
    try{
      const response=await fetch("/api/studio/orders",{method:"POST",headers:{"content-type":"application/json","x-draft-id":draft.current},body:JSON.stringify({brief})});
      const data=await response.json();if(!response.ok)throw Error(data.error||"Не удалось сохранить бриф.");
      setLink(data.telegram);
    }catch(err){setError(err.message);}finally{setBusy(false);}
  }
  const field=(key,label,attrs={})=><label>{label}<input {...attrs} value={form[key]} onChange={e=>set(key,e.target.value)}/></label>;
  return <form onSubmit={e=>{const btn=e.nativeEvent.submitter;if(btn&&Number(btn.dataset.step)!==step){e.preventDefault();return;}next(e);}} aria-label="Заказ рисунка"><div className="progress-label"><span>Шаг {step+1} из 7 <b aria-hidden="true" ref={mark}>✧</b></span><div className="track"><motion.div animate={{scaleX:(step+1)/7}}/></div></div>
    <h3 ref={title} tabIndex="-1">{link?"Бриф сохранён":steps[step]}</h3>
    <AnimatePresence mode="wait" initial={false}><motion.div key={link?"ready":step} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-5}} transition={{duration:.18}}>
    {link?<><p>Откройте Telegram и нажмите «Старт». Бот передаст заказ художнику и пришлёт подтверждение. Ссылка действует сутки.</p><a className="button primary" href={link}>Подтвердить в Telegram</a></>:<>
    {step===0&&<Choices choices={services.map(s=>[s.id,s.name])} value={form.service} select={v=>set("service",v)}/>}
    {step===1&&<Choices choices={styles.map(s=>[s,s])} value={form.style} select={v=>set("style",v)}/>}
    {step===2&&<label>Сюжет, настроение и важные детали<textarea required rows="5" maxLength="1600" value={form.idea} onChange={e=>set("idea",e.target.value)}/></label>}
    {step===3&&<><label className={"drop"+(drag?" dragging":"")} onDragOver={e=>{e.preventDefault();setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);add(e.dataTransfer.files);}}>Выберите или перетащите изображения<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>{add(e.target.files);e.target.value="";}}/></label><p className="note">До 5 файлов JPG, PNG или WEBP, до 1,5 МБ каждый. Этот шаг можно пропустить.</p><div className="thumbs"><AnimatePresence>{files.map(f=><motion.div layout key={f.key} initial={{opacity:0,scale:.9}} animate={{opacity:1,scale:1}} exit={{opacity:0,scale:.9}}><img src={f.url} alt={f.name}/><span role="status">{f.removing?"Удаляем…":f.failed?"Ошибка":f.id?"Сохранено":f.progress+"%"}</span><button aria-label={"Удалить "+f.name} disabled={f.removing||(!f.failed&&!f.id)} type="button" onClick={()=>remove(f)}>×</button></motion.div>)}</AnimatePresence></div></>}
    {step===4&&field("budget","Сумма в рублях, если уже определились",{inputMode:"numeric",pattern:"[0-9]{1,8}",maxLength:8,placeholder:"Обсудить с художником"})}
    {step===5&&<>{field("client","Ваше имя",{required:true,maxLength:80,autoComplete:"given-name"})}{field("telegram","Контакт в Telegram",{required:true,pattern:"@?[A-Za-z0-9_]{3,32}",maxLength:33,placeholder:"@username",autoCapitalize:"off"})}</>}
    {step===6&&<dl className="receipt">{[["Услуга",services.find(s=>s.id===form.service)?.name],["Стиль",form.style],["Идея",form.idea],["Референсы",files.map(f=>f.name).join(", ")||"Без изображений"],["Бюджет",form.budget?form.budget+" ₽":"Обсудим"],["Контакт",form.client+" · "+handle]].map(([k,v])=><React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>}
    <div className="actions order-nav">{step>0&&<button type="button" className="button outline" disabled={busy} onClick={()=>{setError("");setStep(step-1);}}>Назад</button>}<motion.button whileTap={{scale:.97}} className="button primary" disabled={busy} data-step={step} type="submit">{busy?"Сохраняем…":step===6?"Сохранить заказ":"Продолжить"}</motion.button></div></>}
    </motion.div></AnimatePresence><p role="alert" className="form-error">{error}</p></form>;
}
