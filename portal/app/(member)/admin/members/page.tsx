import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate } from "@/lib/time";
import { setMemberRole, setMemberStatus } from "../actions";
import { DeleteMemberForm, ResetLinkButton } from "./MemberTools";
import { SubmitButton } from "@/app/components/SubmitButton";

export const metadata: Metadata = { title: "Admin: members" };

export default async function MembersPage() {
  const me = await requireAdmin();
  const admin = createAdminClient();
  const [profilesRes, reviewsRes, statusRes, problemsRes] = await Promise.all([
    admin.from("profiles").select("id, full_name, role, status, joined_at").order("joined_at", { ascending: false }),
    admin.from("class_reviews").select("user_id"),
    admin.from("homework_status").select("user_id"),
    admin.from("email_problems").select("user_id, email, kind, detail, reported_at"),
  ]);
  const emails = new Map<string, string>();
  const waiting = new Set<string>(); // joined, but the email isn't confirmed yet
  for (let page = 1; page <= 20; page++) {
    const { data } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    for (const u of data?.users ?? []) {
      emails.set(u.id, u.email ?? "");
      if (!u.email_confirmed_at && u.app_metadata?.joined_with_code) waiting.add(u.id);
    }
    if (!data || data.users.length < 1000) break;
  }
  const count = (rows: Array<{ user_id: string }> | null) => {
    const m = new Map<string, number>();
    for (const r of rows ?? []) m.set(r.user_id, (m.get(r.user_id) ?? 0) + 1);
    return m;
  };
  // Bounces and spam complaints Resend reported (only for the address the member has now).
  const problems = new Map((problemsRes.data ?? []).filter((e) => emails.get(e.user_id)?.toLowerCase() === e.email).map((e) => [e.user_id, e]));
  const reviews = count(reviewsRes.data);
  const done = count(statusRes.data);
  const profiles = profilesRes.data ?? [];

  return (
    <div className="stack">
      <h1>Members</h1>
      <p className="small muted">{profiles.filter((p) => p.status === "active").length} active members. Emails are visible to admins only. &ldquo;Email bounced&rdquo; means emails to that address can&apos;t be delivered, so the portal stopped emailing it; fix the address in Supabase (Authentication → Users) and ask the member to turn emails back on in Profile.</p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Member</th><th>Role</th><th>Status</th><th>Progress</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {profiles.map((p) => {
              const self = p.id === me.id;
              return (
                <tr key={p.id}>
                  <td>
                    <strong>{p.full_name}</strong> {self ? <span className="badge">You</span> : null}
                    <br />
                    <span className="small">{emails.get(p.id)}</span>
                    {problems.has(p.id) ? (() => {
                      const e = problems.get(p.id)!;
                      return (
                        <>
                          {" "}
                          <span className="badge badge-overdue" title={`${e.detail ?? ""} Reported ${formatDate(e.reported_at)}. Their portal emails are off.`.trim()}>
                            {e.kind === "bounced" ? "Email bounced" : "Marked as spam"}
                          </span>
                        </>
                      );
                    })() : null}
                    <br />
                    <span className="small muted">Joined {formatDate(p.joined_at)}</span>
                  </td>
                  <td>{p.role}</td>
                  <td>
                    {p.status === "active" ? (
                      <span className="badge badge-done">active</span>
                    ) : waiting.has(p.id) ? (
                      <span className="badge" title="Joined with the join code, but hasn't confirmed the email yet">Waiting for email</span>
                    ) : (
                      <span className="badge badge-overdue">removed</span>
                    )}
                  </td>
                  <td className="small">{reviews.get(p.id) ?? 0} classes reviewed<br />{done.get(p.id) ?? 0} homework done</td>
                  <td>
                    {self ? (
                      <span className="small muted">—</span>
                    ) : (
                      <div className="stack" style={{ gap: 0 }}>
                        <div className="row-actions">
                          <form action={setMemberStatus}>
                            <input type="hidden" name="user_id" value={p.id} />
                            <input type="hidden" name="status" value={p.status === "active" ? "removed" : "active"} />
                            <SubmitButton className={p.status === "active" ? "link-button danger" : "link-button"}>
                              {p.status === "active" ? "Remove" : "Restore"}
                            </SubmitButton>
                          </form>
                          <form action={setMemberRole}>
                            <input type="hidden" name="user_id" value={p.id} />
                            <input type="hidden" name="role" value={p.role === "admin" ? "student" : "admin"} />
                            <SubmitButton className="link-button">{p.role === "admin" ? "Make student" : "Make admin"}</SubmitButton>
                          </form>
                        </div>
                        <ResetLinkButton userId={p.id} />
                        <DeleteMemberForm userId={p.id} />
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
