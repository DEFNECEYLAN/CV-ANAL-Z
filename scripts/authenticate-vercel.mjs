import {appendFileSync} from "node:fs";

function required(name){const value=process.env[name];if(!value)throw Error(`Missing ${name}`);return value;}
const team=required("VERCEL_ORG_ID");
if(!team.startsWith("team_"))throw Error("A canonical Vercel team ID is required.");
const tokenUrl=new URL(required("ACTIONS_ID_TOKEN_REQUEST_URL"));
tokenUrl.searchParams.set("audience","https://github.com/DEFNECEYLAN");

async function jsonResponse(response,label){
  const body=await response.json();
  if(!response.ok){
    const description=body.error_description||body.message||body.error||"No details returned";
    throw Error(`${label}: HTTP ${response.status}: ${String(description).slice(0,500)}`);
  }
  return body;
}

const github=await jsonResponse(await fetch(tokenUrl,{
  headers:{Authorization:`bearer ${required("ACTIONS_ID_TOKEN_REQUEST_TOKEN")}`},
  signal:AbortSignal.timeout(30_000),
}),"GitHub OIDC request");
if(typeof github.value!=="string")throw Error("GitHub did not return an OIDC token.");
console.log(`::add-mask::${github.value}`);

const response=await fetch("https://api.vercel.com/login/oauth/token",{
  method:"POST",signal:AbortSignal.timeout(30_000),
  body:new URLSearchParams({
    grant_type:"urn:ietf:params:oauth:grant-type:token-exchange",
    client_id:"cl_HYyOPBNtFMfHhaUn9L4QPfTZz6TP47bp",
    subject_token_type:"urn:ietf:params:oauth:token-type:id_token",
    requested_token_type:"urn:ietf:params:oauth:token-type:access_token",
    team_id_or_slug:team,
    policy_id:required("VERCEL_OIDC_POLICY_ID"),
    subject_token:github.value,
  }),
});
if(!response.ok){
  // Report only public workload identifiers, never the JWT or its signature.
  const claims=JSON.parse(Buffer.from(github.value.split(".")[1],"base64url").toString());
  console.log("OIDC workload:",JSON.stringify(Object.fromEntries(
    ["iss","aud","repository","ref","workflow_ref","sub"].map(key=>[key,claims[key]]),
  )));
}
const exchanged=await jsonResponse(response,"Vercel OIDC exchange");
if(typeof exchanged.access_token!=="string"||/[\r\n]/.test(exchanged.access_token))throw Error("Vercel did not return a valid access token.");
console.log(`::add-mask::${exchanged.access_token}`);
appendFileSync(required("GITHUB_ENV"),`VERCEL_TOKEN=${exchanged.access_token}\nVERCEL_ORG_ID=${team}\n`);
console.log("Short-lived deployment identity configured.");
