import { VendorLogo } from "@/common/components/VendorLogo"
import type { BackofficeAgentModel } from "../backoffice.models"
import { agentModelVendor } from "./agent-model-label"

/** The logo of a model's vendor, or nothing when the vendor is not known. */
export function AgentModelLogo({ model }: { model: Pick<BackofficeAgentModel, "model"> }) {
  const vendor = agentModelVendor(model)
  return vendor ? <VendorLogo vendor={vendor} className="size-4 text-foreground" /> : null
}
