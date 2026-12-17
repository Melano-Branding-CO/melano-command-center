// Trusted backend only. No public endpoint. Run with a TypeScript loader (tsx).
import { supabaseAdmin } from "../src/integrations/supabase/client.server.ts";
import { deliverMelania } from "../src/lib/melania-delivery.server.ts";

const [id, flag, version] = process.argv.slice(2);
const org = process.env["MELANIA_N8N_ORG_ID"];
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
if (
  !org ||
  !uuid.test(org) ||
  !id ||
  !uuid.test(id) ||
  (flag !== undefined && (flag !== "--verified-undelivered" || !version || !uuid.test(version)))
)
  throw Error("Expected org in environment and RUN_ID [--verified-undelivered VERSION]");
const outcome = await deliverMelania(supabaseAdmin, org, id, version);
console.log(id, outcome);
if (outcome !== "confirmed") process.exitCode = 1;
