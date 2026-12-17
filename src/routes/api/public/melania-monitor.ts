import { createFileRoute } from "@tanstack/react-router";

function cloudStaging(env: Record<string, string | undefined>) {
  return env.MELANIA_STAGE === "staging" && !env.VERCEL_ENV &&
    env.SUPABASE_URL === "https://mayzhkqkhmsrmdaqhsyx.supabase.co" &&
    env.VITE_SUPABASE_URL === env.SUPABASE_URL;
}
async function monitor(request: Request) {
  const env = process.env;
  const token = env.MELANIA_MONITOR_TOKEN;
  const org = env.MELANIA_N8N_ORG_ID;
  if ((env.VERCEL_ENV !== "preview" && !cloudStaging(env)) || !token || token.length < 40 ||
      request.headers.get("authorization") !== "Bearer " + token)
    return new Response(null, {status: 403});
  if (!org || env.SUPABASE_URL !== "https://mayzhkqkhmsrmdaqhsyx.supabase.co" ||
      !env.SUPABASE_SERVICE_ROLE_KEY) return new Response(null,{status:503});
  const {supabaseAdmin: db} = await import("@/integrations/supabase/client.server");
  const {data: agent,error} = await db.from("agents").select("id")
    .eq("organization_id",org).eq("code","MELANIA").single();
  if(error || !agent) return new Response(null,{status:503});
  const {data:runs,error:failure}=await db.from("agent_runs")
    .select("id,trace_id,status,meeting_id,started_at")
    .eq("organization_id",org).eq("agent_id",agent.id)
    .order("started_at",{ascending:false}).limit(100);
  if(failure) return new Response(null,{status:503});
  const list=runs||[];
  const traces=list.map(r=>r.trace_id).filter(Boolean) as string[];
  const {data:logs,error:a}=await db.from("activity_logs")
    .select("id,trace_id,action,detail,entity_id")
    .eq("organization_id",org).in("action",["melania.n8n.confirmed","melania.n8n.unconfirmed"])
    .in("trace_id",traces.length?traces:["00000000-0000-0000-0000-000000000000"]);
  const {data:receipts,error:b}=await db.from("melania_meeting_receipts")
    .select("run_id,trace_id,execution_id,http,state,meeting_id")
    .eq("organization_id",org).in("run_id",list.length?list.map(r=>r.id):["00000000-0000-0000-0000-000000000000"]);
  if(a||b)return new Response(null,{status:503});
  return Response.json({staging:true,rows:list.map(r=>{
    const log=logs?.find(x=>x.trace_id===r.trace_id && (x.detail as any)?.run_id===r.id &&
      x.entity_id===(r.meeting_id||agent.id));
    const detail=log?.detail as any;
    const receipt=receipts?.find(x=>x.run_id===r.id && x.trace_id===r.trace_id && x.meeting_id===r.meeting_id);
    const execution=String(detail?.execution_id||"");
    return {...r,log:log?.id||null,http:receipt?.http??detail?.http??null,
      execution:/^[0-9]{1,30}$/.test(execution)?execution:null,
      confirmed:!!r.trace_id && !!execution && log?.action==="melania.n8n.confirmed" &&
        detail?.confirmed===true && detail.http===200 && (!r.meeting_id ||
          (receipt?.state==="confirmed" && receipt.execution_id===execution && receipt.http===200))};
  })},{headers:{"Cache-Control":"private,no-store"}});
}
export const Route=createFileRoute("/api/public/melania-monitor")({
 server:{handlers:{GET:({request})=>monitor(request)}}
});
