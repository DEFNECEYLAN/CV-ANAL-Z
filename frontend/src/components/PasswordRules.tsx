import {passwordRules} from "@/lib/password-policy";
import "./password-rules.css";

export function PasswordRules({value,id}:{value:string;id:string}){
 const passed=passwordRules.filter(rule=>rule.check(value)).length;
 return <div id={id} className="password-rules" aria-label="Şifre kuralları"><p>Şifre koşulları</p><ul>{passwordRules.map(rule=><li key={rule.id} data-met={rule.check(value)}><span aria-hidden="true">{rule.check(value)?"✓":"○"}</span><span>{rule.label}<span className="sr-only"> · {rule.check(value)?"Sağlandı":"Henüz sağlanmadı"}</span></span></li>)}</ul><p role="status" aria-live="polite">{passed} / {passwordRules.length} koşul sağlandı.</p></div>;
}
