import { redirect } from "next/navigation";

export default async function MasteryChapterRedirect({params}:{params:Promise<{domain:string;chapter:string}>}) {
  const {domain,chapter}=await params;
  redirect(`/architecture/mastery?track=${encodeURIComponent(domain)}&chapter=${encodeURIComponent(chapter)}`);
}
