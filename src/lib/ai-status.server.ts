import { activeGateway } from "./ai-gateway.server";
import { aiConfiguration, assertAiConfiguration } from "./operational-guards";

export function getAiConfiguration() {
  return aiConfiguration(
    Boolean(activeGateway().key),
  );
}

export function requireAiConfiguration() {
  assertAiConfiguration(getAiConfiguration().configured);
}
