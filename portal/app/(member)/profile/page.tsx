import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadProgress } from "@/lib/progress";
import { summaryLine } from "@/lib/status";
import { formatDate } from "@/lib/time";
import { ProfileForm } from "./ProfileForm";
import { ClassEmailsForm } from "./ClassEmailsForm";
import { currentEmailProblem } from "@/lib/email-problems";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const member = await requireMember();
  const supabase = await createClient();
  const [{ progress }, { data: prefs }, problem] = await Promise.all([
    loadProgress(supabase, member),
    supabase.from("profiles").select("email_new_classes, email_replies, email_reminders").eq("id", member.id).single(),
    currentEmailProblem(member.id, member.email),
  ]);
  return (
    <div className="stack narrow">
      <h1>Profile</h1>
      <div className="card stack">
        <ProfileForm fullName={member.fullName} />
      </div>
      <div className="card stack" id="emails">
        {problem ? (
          <p className="error" role="status">
            {problem.kind === "bounced"
              ? `Emails to ${member.email} can't be delivered (the last one bounced on ${formatDate(problem.reported_at)}), so we turned the portal's emails off. If that address is wrong, ask an admin to change it.`
              : `You marked a portal email as spam on ${formatDate(problem.reported_at)}, so we turned the portal's emails off. Turn on any you'd like below.`}
          </p>
        ) : null}
        <ClassEmailsForm classes={prefs?.email_new_classes ?? true} replies={prefs?.email_replies ?? true} reminders={prefs?.email_reminders ?? true} blocked={problem?.kind === "bounced"} />
      </div>
      <dl className="card">
        <dt className="label">Email</dt>
        <dd style={{ margin: "0 0 0.75rem" }}>{member.email} <span className="small muted">(only admins see this)</span></dd>
        <dt className="label">Joined</dt>
        <dd style={{ margin: "0 0 0.75rem" }}>{formatDate(member.joinedAt)}</dd>
        <dt className="label">Progress</dt>
        <dd style={{ margin: 0 }}>{summaryLine(progress)}</dd>
      </dl>
    </div>
  );
}
