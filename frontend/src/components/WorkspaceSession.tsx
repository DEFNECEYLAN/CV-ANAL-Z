"use client";
import {createContext,useContext,type ReactNode} from "react";
import type {Session} from "@/lib/types";

const Context=createContext<Session|null>(null);
export function WorkspaceSession({session,children}:{session:Session;children:ReactNode}){return <Context.Provider value={session}>{children}</Context.Provider>;}
export function useWorkspaceSession(){
  const session=useContext(Context);
  if(!session)throw Error("Çalışma alanı oturumu henüz doğrulanmadı.");
  return session;
}
