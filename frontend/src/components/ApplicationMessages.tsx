"use client";

import {useCallback,useEffect,useId,useRef,useState,type FormEvent} from "react";
import {api,ApiError} from "@/lib/api";
import type {ConversationMessage,MessagePage,Role} from "@/lib/types";
import {interviewDate} from "./Interviews";

function mergeMessages(first:ConversationMessage[],second:ConversationMessage[]){
  const map=new Map(first.map(item=>[item.id,item]));
  for(const item of second)map.set(item.id,item);
  return [...map.values()].sort((a,b)=>a.id-b.id);
}

export function ApplicationMessages({applicationId,role}:{applicationId:number;role:Role}){
  const inputId=useId();const [page,setPage]=useState<MessagePage|null>(null);
  const [draft,setDraft]=useState("");const [sending,setSending]=useState(false);
  const [loading,setLoading]=useState(false);const [error,setError]=useState("");
  const [sendError,setSendError]=useState("");const [notice,setNotice]=useState("");
  const [readError,setReadError]=useState("");const [readRetry,setReadRetry]=useState(0);
  const latest=useRef(0);const feed=useRef<MessagePage|null>(null);const alive=useRef(false);
  const fetchLock=useRef(false);const sendLock=useRef(false);
  const request=useRef({body:"",id:""});const list=useRef<HTMLOListElement>(null);
  const reading=useRef(new Set<number>());
  useEffect(()=>{feed.current=page;},[page]);

  const load=useCallback(async(mode:"initial"|"new"|"older",before?:number)=>{
    if(fetchLock.current)return;
    fetchLock.current=true;setLoading(true);setError("");
    try{
      const tracked=(feed.current?.items||[]).filter(item=>item.sender_role===role&&!item.read_by_recipient).slice(-50).map(item=>item.id);
      const result=await api.messages(applicationId,mode==="older"?{before}:mode==="new"?{after:latest.current,tracked}:{tracked});
      if(!alive.current)return;
      if(mode!=="older"&&result.items.length)latest.current=result.items[result.items.length-1].id;
      setPage(current=>{
        if(!current||mode==="initial")return result;
        const statuses=new Map(result.receipts.map(item=>[item.id,item]));
        const combined=mergeMessages(current.items,result.items).map(item=>({...item,...statuses.get(item.id)}));
        return {...current,can_send:result.can_send,items:combined,
          older_cursor:mode==="older"?result.older_cursor:current.older_cursor,
          newer_cursor:mode==="older"?current.newer_cursor:result.newer_cursor};
      });
    }catch(e){if(alive.current)setError(e instanceof Error?e.message:"Mesajlar yüklenemedi.");}
    finally{fetchLock.current=false;if(alive.current)setLoading(false);}
  },[applicationId,role]);

  useEffect(()=>{
    alive.current=true;void load("initial");
    const refresh=()=>{if(document.visibilityState==="visible")void load("new");};
    const timer=setInterval(refresh,15000);
    window.addEventListener("focus",refresh);
    return()=>{alive.current=false;clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[load]);

  useEffect(()=>{
    const elements=list.current?.querySelectorAll<HTMLElement>("[data-unread='true']");
    if(!elements?.length)return;
    const observer=new IntersectionObserver(entries=>{
      if(document.visibilityState!=="visible")return;
      const ids=entries.filter(entry=>entry.isIntersecting).map(entry=>Number((entry.target as HTMLElement).dataset.messageId)).filter(id=>!reading.current.has(id));
      if(!ids.length)return;
      ids.forEach(id=>reading.current.add(id));
      void api.readMessages(applicationId,ids.slice(0,50)).then(result=>{
        if(!alive.current)return;
        const read=new Set(result.read_ids);
        setPage(current=>current?{...current,items:current.items.map(item=>read.has(item.id)?{...item,read_by_me:true}:item)}:current);
        setReadError("");
      }).catch(()=>{if(alive.current)setReadError("Okunma bilgisi kaydedilemedi. Mesajlarınız korunuyor.");}).finally(()=>ids.forEach(id=>reading.current.delete(id)));
    },{threshold:0.1});
    elements.forEach(element=>observer.observe(element));
    return()=>observer.disconnect();
  },[page,applicationId,readRetry]);

  async function send(event:FormEvent){
    event.preventDefault();const body=draft.trim();if(!body||sendLock.current)return;
    sendLock.current=true;setSending(true);setSendError("");setNotice("");
    if(request.current.body!==body)request.current={body,id:crypto.randomUUID()};
    try{
      const message=await api.sendMessage(applicationId,{body,request_id:request.current.id});
      if(!alive.current)return;
      setPage(current=>current?{...current,items:mergeMessages(current.items,[message])}:current);
      setDraft("");request.current={body:"",id:""};setNotice("Mesajınız gönderildi.");
      void load("new");
    }catch(e){if(alive.current)setSendError(e instanceof ApiError&&e.status===422?"Mesaj 1–4000 karakter olmalı ve geçersiz kontrol karakterleri içermemeli.":e instanceof Error?e.message:"Mesaj gönderilemedi.");}
    finally{sendLock.current=false;if(alive.current)setSending(false);}
  }

  return <section id="mesajlar" className="application-messages" aria-label="Başvuru mesajları">
    <header className="message-heading"><div><p className="eyebrow">BAŞVURUYA ÖZEL İLETİŞİM</p><h2>{role==="candidate"?"İK ekibiyle mesajlaşın":"Adayla mesajlaşın"}</h2><p>Bu konuşma aday ve İK ekibi tarafından görülür. Tüm saatler Türkiye saatidir (UTC+3).</p></div><button type="button" className="review-more" disabled={loading} onClick={()=>void load(page?"new":"initial")}>{loading?"Kontrol ediliyor…":"Mesajları yenile"}</button></header>
    {error&&<p role="alert" className="review-error">{error}</p>}
    {!page&&!error&&<p role="status" className="message-empty">Mesajlar yükleniyor…</p>}
    {page&&<>{!page.can_send&&<p className="candidate-message">Bu başvuru bir aday hesabına bağlı değil. Mesajlaşma kullanılamıyor.</p>}
      {page.older_cursor&&<button type="button" className="message-history-more" disabled={loading} onClick={()=>void load("older",page.older_cursor!)}>Daha eski mesajları yükle</button>}
      {page.items.length===0&&<p className="message-empty">Bu başvuru için henüz mesaj yok. İlk mesajınızla konuşmayı başlatabilirsiniz.</p>}
      <ol className="message-thread" ref={list} aria-label="Konuşma geçmişi">{page.items.map(message=><li key={message.id} data-message-id={message.id} data-unread={!message.read_by_me&&message.sender_role!==role?"true":"false"} data-own={message.sender_role===role?"true":"false"}><article aria-label={`${message.sender_name} tarafından gönderilen mesaj`}><header><strong>{message.sender_name}</strong><span>{message.sender_role==="recruiter"?"İK ekibi":"Aday"}</span><time dateTime={message.created_at}>{interviewDate(message.created_at)}</time></header><p>{message.body}</p>{message.sender_role===role&&<span className="message-receipt">{message.read_by_recipient?"Okundu":"Gönderildi"}</span>}</article></li>)}</ol>
      {page.newer_cursor&&<button type="button" className="message-history-more" disabled={loading} onClick={()=>void load("new")}>Daha yeni mesajları yükle</button>}
      {readError&&<div className="message-read-error"><p role="status">{readError}</p><button type="button" onClick={()=>{reading.current.clear();setReadRetry(value=>value+1);}}>Okunma bilgisini yeniden dene</button></div>}
      {page.can_send&&<form className="message-composer" onSubmit={send} aria-label="Başvuruya mesaj gönder"><label htmlFor={inputId}>{role==="candidate"?"İK ekibine mesajınız":"Adaya mesajınız"}</label><textarea id={inputId} required minLength={1} maxLength={4000} rows={4} value={draft} disabled={sending} onChange={event=>{setDraft(event.target.value);setNotice("");}} aria-describedby={`${inputId}-help`}/><div className="message-composer-footer"><p id={`${inputId}-help`}>Gönderilen mesajlar değiştirilemez. <span>{draft.length} / 4000</span></p><button type="submit" className="portal-button small" disabled={sending||!draft.trim()}>{sending?"Gönderiliyor…":"Mesajı gönder"}<span aria-hidden>↗</span></button></div>{sendError&&<p role="alert" className="review-error">{sendError}</p>}<p role="status" className="review-success">{notice}</p></form>}
    </>}
  </section>;
}
