"use client";
import {useSyncExternalStore} from "react";
import {recruiterReturnPath} from "@/lib/workspace-navigation";

const subscribe=()=>()=>{};
const serverPath=()=>"/ik";
export function useRecruiterReturnPath(){return useSyncExternalStore(subscribe,recruiterReturnPath,serverPath);}
