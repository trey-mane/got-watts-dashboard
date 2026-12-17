import { getLeadToClose } from "@/lib/google-sheets";
import { LeadToCloseView } from "@/components/lead-to-close/LeadToCloseView";

export const revalidate = 300;

export default async function LeadToClosePage() {
  const data = await getLeadToClose();
  return <LeadToCloseView deals={data.deals} notes={data.notes} />;
}
