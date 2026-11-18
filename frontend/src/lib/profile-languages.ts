import type {LanguageLevel} from "./types";

export const languageLevels:{value:LanguageLevel;label:string}[]=[
  {value:"A1",label:"A1 · Başlangıç"},
  {value:"A2",label:"A2 · Temel"},
  {value:"B1",label:"B1 · Orta"},
  {value:"B2",label:"B2 · Orta üstü"},
  {value:"C1",label:"C1 · İleri"},
  {value:"C2",label:"C2 · Yetkin"},
  {value:"native",label:"Ana dil"},
];

export const languageLevelLabel=(level:LanguageLevel)=>languageLevels.find(item=>item.value===level)?.label??level;
