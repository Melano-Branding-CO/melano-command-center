import { gatewayCredential } from "./ai-gateway.server";
import { aiConfiguration, assertAiConfiguration } from "./operational-guards";

export function getAiConfiguration() {
  return aiConfiguration(
    Boolean(gatewayCredential()),
  );
}

export function requireAiConfiguration() {
  assertAiConfiguration(getAiConfiguration().configured);
}
