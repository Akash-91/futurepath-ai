import { redirect } from "next/navigation";

export default async function MasteryDomainRedirect({params}:{params:Promise<{domain:string}>}) {
  const {domain}=await params;
  redirect(`/architecture/mastery?track=${encodeURIComponent(domain)}`);
}
