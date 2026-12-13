import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { allRows } from "@/lib/all-rows";
import { formatDate } from "@/lib/time";
import { setMemberRole, setMemberStatus } from "../actions";
import { DeleteMemberForm, ResetLinkButton } from "./MemberTools";
import { SubmitButton } from "@/app/components/SubmitButton";

export const metadata: Metadata = { title: "Admin: members" };

export default async function MembersPage() {
  const me = await requireAdmin();
  const admin = createAdminClient();
  const emails = new Map<string, string>();
  const waiting = new Set<string>(); // joined, but the email isn't confirmed yet
  const loadUsers = async () => {
    for (let page = 1; page <= 20; page++) {
      const { data } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      for (const u of data?.users ?? []) {
        emails.set(u.id, u.email ?? "");
        if (!u.email_confirmed_at && u.app_metadata?.joined_with_code) waiting.add(u.id);
      }
      if (!data || data.users.length < 1000) break;
    }
  };
  // Reviews and ticks are counted in the database (admin_member_counts()), never fetched row by row,
  // and every list is read in pages: the Data API returns at most 1,000 rows at a time.
  type Profile = { id: string; full_name: string; role: "student" | "admin"; status: "active" | "removed"; joined_at: string };
  const [profiles, counts, problemRows] = await Promise.all([
    allRows<Profile>((from, to) => admin.from("profiles").select("id, full_name, role, status, joined_at").order("joined_at", { ascending: false }).order("id").range(from, to)),
    allRows<{ user_id: string; reviewed: number; done: number }>((from, to) => admin.rpc("admin_member_counts").order("user_id").range(from, to)),
    allRows<{ user_id: string; email: string; kind: "bounced" | "complained"; detail: string | null; reported_at: string }>((from, to) => admin.from("email_problems").select("user_id, email, kind, detail, reported_at").order("user_id").range(from, to)),
    loadUsers(),
  ]);
  // Bounces and spam complaints Resend reported (only for the address the member has now).
  const problems = new Map(problemRows.filter((e) => emails.get(e.user_id)?.toLowerCase() === e.email).map((e) => [e.user_id, e]));
  const reviews = new Map(counts.map((c) => [c.user_id, c.reviewed]));
  const done = new Map(counts.map((c) => [c.user_id, c.done]));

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
