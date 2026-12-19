import { useParams } from "react-router-dom";
import { ResourceDetail } from "@/polymet/components/resource-detail";

export default function SubscriptionDetailPage() {
const { subscriptionId } = useParams();
return <ResourceDetail kind="subscriptions" id={subscriptionId ?? ""} />;
}
