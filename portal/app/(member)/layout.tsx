import { Header } from "@/app/components/Header";
import { Nav } from "@/app/components/Nav";
import { Suspense } from "react";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { FlashError } from "@/app/components/FlashError";
import { SessionTimeout } from "@/app/components/SessionTimeout";

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  const firstName = member.fullName.split(/\s+/)[0] ?? member.fullName;
  const { count: unreadNotices } = await (await createClient())
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", member.id)
    .is("read_at", null);
  return (
    <>
      <Header>
        <Nav firstName={firstName} isAdmin={member.role === "admin"} unreadNotices={unreadNotices ?? 0} />
      </Header>
      <main id="main" className="wrap">
        <Suspense fallback={null}>
          <FlashError />
        </Suspense>
        {children}
      </main>
      <SessionTimeout />
    </>
  );
}
