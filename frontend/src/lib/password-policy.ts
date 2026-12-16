export const passwordRules=[
 {id:"length",label:"12–128 karakter",check:(value:string)=>[...value].length>=12&&[...value].length<=128,message:"Şifreniz en az 12 karakter olmalı ve 128 karakteri aşmamalı."},
 {id:"lower",label:"En az bir küçük harf",check:(value:string)=>/\p{Ll}/u.test(value),message:"Şifreniz en az bir küçük harf içermeli."},
 {id:"upper",label:"En az bir büyük harf",check:(value:string)=>/\p{Lu}/u.test(value),message:"Şifreniz en az bir büyük harf içermeli."},
 {id:"digit",label:"En az bir rakam",check:(value:string)=>/\p{Nd}/u.test(value),message:"Şifreniz en az bir rakam içermeli."},
 {id:"symbol",label:"En az bir özel karakter (örn. !, ?, .)",check:(value:string)=>/[\p{P}\p{S}]/u.test(value),message:"Şifreniz en az bir özel karakter içermeli. Örnek: !, ?, ."},
];
export function passwordIssue(value:string){return passwordRules.find(rule=>!rule.check(value))?.message??"";}
