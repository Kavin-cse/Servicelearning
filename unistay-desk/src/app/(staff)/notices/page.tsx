import { requireStaff } from "@/lib/auth/session";
import { PageHeader, Panel, Field } from "@/components/ui";
import { ActionForm } from "@/components/forms";
import { saveNoticeAction, deleteNoticeAction } from "@/app/actions/notices";
import { PUBLIC_NOTICE_WARNING } from "@/types/domain";
import { loadAll } from "@/lib/rows";
import { getNavLabel } from "@/lib/navigation-config";
export default async function Notices() {
  const { client, profile } = await requireStaff();
  const [notices, authors] = await Promise.all([
    loadAll((a, b) =>
      client
        .from("notices")
        .select("*")
        .order("pinned", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id")
        .range(a, b),
    ),
    client.rpc("notice_authors"),
  ]);
  if (authors.error) throw new Error("Unable to load notice authors.");
  const names = new Map(authors.data.map((a) => [a.user_id, a.display_name]));
  return (
    <>
      <PageHeader
        title={getNavLabel("/notices", profile.role)}
        description="Staff notices stay private unless explicitly published with the privacy confirmation."
      />
      <Panel title="Post a notice">
        <ActionForm
          action={saveNoticeAction.bind(null, null)}
          submit="Post notice"
        >
          <Field label="Title" name="title">
            <input id="title" name="title" required maxLength={150} />
          </Field>
          <Field label="Message" name="body">
            <textarea
              id="body"
              name="body"
              required
              maxLength={10000}
              rows={5}
            />
          </Field>
          <label className="checkbox">
            <input name="pinned" type="checkbox" />
            Pin to top
          </label>
          <p className="message warning">{PUBLIC_NOTICE_WARNING}</p>
          <label className="checkbox">
            <input name="is_public" type="checkbox" />
            Show on the public page
          </label>
          <label className="checkbox">
            <input name="public_confirmed" type="checkbox" />I checked this
            notice contains no personal information.
          </label>
        </ActionForm>
      </Panel>
      {notices.map((n) => (
        <Panel
          key={n.id}
          title={(n.pinned ? "Pinned · " : "") + n.title}
          description={`${n.is_public ? "PUBLIC" : "STAFF ONLY"} · ${names.get(n.created_by) ?? "Staff"} · ${new Date(n.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST`}
        >
          <div className="plain-text">{n.body}</div>
          <details>
            <summary>Edit or remove</summary>
            <ActionForm
              action={saveNoticeAction.bind(null, n.id)}
              submit="Save notice"
            >
              <label>
                Title
                <input
                  name="title"
                  defaultValue={n.title}
                  maxLength={150}
                  required
                />
              </label>
              <label>
                Message
                <textarea
                  name="body"
                  defaultValue={n.body}
                  maxLength={10000}
                  required
                />
              </label>
              <label className="checkbox">
                <input
                  name="pinned"
                  type="checkbox"
                  defaultChecked={n.pinned}
                />
                Pinned
              </label>
              <p className="message warning">{PUBLIC_NOTICE_WARNING}</p>
              <label className="checkbox">
                <input
                  name="is_public"
                  type="checkbox"
                  defaultChecked={n.is_public}
                />
                Public
              </label>
              <label className="checkbox">
                <input name="public_confirmed" type="checkbox" />I checked for
                personal information.
              </label>
            </ActionForm>
            <ActionForm
              action={deleteNoticeAction}
              submit="Remove notice"
              danger
            >
              <input type="hidden" name="id" value={n.id} />
              <label className="checkbox">
                <input name="confirmed" type="checkbox" required />
                Remove this notice
              </label>
            </ActionForm>
          </details>
        </Panel>
      ))}
    </>
  );
}
