import { getLeadToClose } from "@/lib/google-sheets";
import { LeadToCloseDashboard } from "@/components/lead-to-close/LeadToCloseDashboard";

export const revalidate = 300;

export default async function LeadToClosePage() {
  const data = await getLeadToClose();
  return <LeadToCloseDashboard data={data} />;
}
