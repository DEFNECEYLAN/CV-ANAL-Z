export function personName(value:string):string {
 return value.normalize("NFC").replace(/i\u0307/gu,"i").replace(/İ\u0307/gu,"İ").trim().replace(/\s+/gu," ").replace(/\p{L}[\p{L}\p{M}]*/gu,word=>{
  if(word==="İK")return word;
  const lower=word.toLocaleLowerCase("tr-TR");return lower[0].toLocaleUpperCase("tr-TR")+lower.slice(1);
 });
}

// Only person fields are formatted. CV text, language names and job text stay intact.
export function displayNames<T>(value:T):T {
 if(Array.isArray(value))return value.map(item=>displayNames(item)) as T;
 if(value&&typeof value==="object"){
  const row=value as Record<string,unknown>;
  return Object.fromEntries(Object.entries(row).map(([key,item])=>[key,
   typeof item==="string"&&(["full_name","first_name","last_name","author_name","candidate_name","sender_name","organizer_name"].includes(key)||(key==="name"&&("email" in row||"role" in row)))?personName(item):displayNames(item)
  ])) as T;
 }
 return value;
}
