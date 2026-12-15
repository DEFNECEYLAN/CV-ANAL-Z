export const APP_TIME_ZONE="Europe/Istanbul";

export function parseDate(value:string){
  const normalized=value.includes("T")&&!/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)?`${value}Z`:value;
  return new Date(normalized);
}

export function formatDateTime(value:string,options:Intl.DateTimeFormatOptions={day:"2-digit",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit"}){
  const date=parseDate(value);
  return Number.isNaN(date.getTime())?"Tarih bilgisi yok":new Intl.DateTimeFormat("tr-TR",{...options,timeZone:APP_TIME_ZONE}).format(date);
}
