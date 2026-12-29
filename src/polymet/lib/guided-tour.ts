import { apiClient } from "@/polymet/lib/api-client";
import type { TourStep } from "@/polymet/components/guided-tour";

async function requestTour(method: "GET" | "POST"): Promise<boolean> {
  const options = { silentErrorToast: true };
  const result = method === "GET"
    ? await apiClient.get<{ completed: boolean }>("/auth/tour", options)
    : await apiClient.post<{ completed: boolean }>("/auth/tour", {}, options);
  if (typeof result?.completed !== "boolean" || (method === "POST" && !result.completed)) {
    throw new Error("Invalid tour response");
  }
  return result.completed;
}

export const loadTour = () => requestTour("GET");
export const saveTour = async () => { await requestTour("POST"); };

export const adminTour: TourStep[] = [
  { selector: '[data-tour="admin-navigation"]', title: "Administrator navigation", description: "Use this control to open or collapse navigation. The sidebar lists the areas available to your account." },
  { selector: '[aria-label="Open global search"]', title: "Search", description: "Open search to find available modules and backend directories." },
  { selector: '[data-tour="nav-plans"]', title: "Plans & entitlements", description: "Manage tier prices, limits, coupons and campaigns. Viewing needs plans.manage or finance.view; editing needs both plans.manage and finance.manage." },
  { selector: '[aria-label="Administrator account menu"]', title: "Your administrator account", description: "Use your account menu for session security, sign out, or to replay this tour." },
];
