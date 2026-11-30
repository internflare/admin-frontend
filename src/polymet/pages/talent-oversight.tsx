import { ResourcePage } from "@/polymet/components/resource-page";
import { resources } from "@/polymet/lib/admin-service";

/** Read-only portfolio & evidence directory and readiness & learning directory. */
export default function TalentOversightPage({ initialTab = "portfolio" }: { initialTab?: "portfolio" | "readiness" }) {
  if (initialTab === "readiness") {
    return <ResourcePage resource={resources.readiness} />;
  }
  return <ResourcePage resource={resources.portfolio} />;
}
