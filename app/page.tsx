import CreativeApp from "@/components/CreativeApp";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export default async function Home() {
  const runnerMode = process.env.RUNNER === "fal" ? "fal" : "mock";
  const initialUser = await getCurrentUser();
  return <CreativeApp runnerMode={runnerMode} initialUser={initialUser} />;
}
