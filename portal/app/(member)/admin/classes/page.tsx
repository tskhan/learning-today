import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate } from "@/lib/time";
import { emailClassMembers, setClassStatus } from "../actions";
import { SubmitButton } from "@/app/components/SubmitButton";

export const metadata: Metadata = { title: "Admin: classes" };

interface Row {
  id: number;
  number: number;
  class_date: string;
  title: string;
  status: "draft" | "published";
  notified_at: string | null;
}

export default async function AdminClassesPage() {
  // Checked here as well as in the admin layout: a layout isn't re-run on every page change.
  await requireAdmin();
  const supabase = await createClient();
  // Hand-ins are counted in the database (admin_class_handin_counts(), server only; a class with
  // no homework has no row): notes are
  // private, so members (admins included) can't count the rows themselves.
  const [{ data }, { data: countRows }] = await Promise.all([
    supabase.from("classes").select("id, number, class_date, title, status, notified_at").order("number", { ascending: false }).returns<Row[]>(),
    createAdminClient().rpc("admin_class_handin_counts"),
  ]);
  const classes = data ?? [];
  const handinCounts = new Map(((countRows ?? []) as Array<{ class_id: number; done: number }>).map((r) => [r.class_id, r.done]));
  return (
    <div className="stack">
      <div className="spread">
        <h1>Classes</h1>
        <Link className="btn" href="/admin/classes/new">New class</Link>
      </div>
      <p className="small muted">After each class, add its guide here: what was discussed, the material and any homework. Publish it when it&apos;s ready: members get an email the first time a class is published (unless they turned class emails off in their profile).</p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>#</th><th>Class</th><th>Status</th><th>Members emailed</th><th>Done / handed in</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {classes.map((c) => {
              const handins = handinCounts.get(c.id) ?? 0;
              return (
                <tr key={c.id}>
                  <td>{c.number}</td>
                  <td>
                    <strong>{c.title}</strong>
                    <br />
                    <span className="small muted">{formatDate(c.class_date)}</span>
                  </td>
                  <td>
                    {c.status === "published" ? <span className="badge badge-done">Published</span> : <span className="badge">Draft</span>}
                  </td>
                  <td>
                    {c.status !== "published" ? (
                      <span className="small muted">When published</span>
                    ) : c.notified_at ? (
                      <span className="small">{formatDate(c.notified_at)}</span>
                    ) : (
                      <form action={emailClassMembers}>
                        <input type="hidden" name="id" value={c.id} />
                        <span className="small muted">Not yet </span>
                        <SubmitButton className="link-button">Email members</SubmitButton>
                      </form>
                    )}
                  </td>
                  <td>{handinCounts.has(c.id) ? handins : <span className="muted">No homework</span>}</td>
                  <td>
                    <div className="row-actions">
                      <Link href={`/admin/classes/${c.id}`}>Edit</Link>
                      <form action={setClassStatus}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="status" value={c.status === "published" ? "draft" : "published"} />
                        <SubmitButton className="link-button">{c.status === "published" ? "Unpublish" : "Publish"}</SubmitButton>
                      </form>
                      <Link href={`/classes/${c.number}`}>View</Link>
                    </div>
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
