import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { PageHeader, Panel, Empty, Badge } from "@/components/ui";
import { requireStaff } from "@/lib/auth/session";
import { safeSearch } from "@/lib/format";
import { getNavLabel } from "@/lib/navigation-config";
export const metadata = { title: "Residents" };
export default async function Residents({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const params = await searchParams;
  const q = (params.q ?? "").trim().slice(0, 100);
  const status = ["active", "on_notice", "moved_out"].includes(
    params.status ?? "",
  )
    ? params.status!
    : "";
  const rawPage = Number(params.page);
  const page =
    Number.isSafeInteger(rawPage) && rawPage > 0
      ? Math.min(rawPage, 100000)
      : 1;
  const { client, profile } = await requireStaff();
  let query = client
    .from("resident_directory")
    .select("*", { count: "exact" })
    .order("name")
    .order("id");
  if (q) query = query.ilike("name", `%${safeSearch(q)}%`);
  if (status) query = query.eq("status", status);
  const { data, count, error } = await query.range(
    (page - 1) * 25,
    page * 25 - 1,
  );
  if (error) throw new Error("Unable to load residents.");
  const url = (n: number) =>
    "/residents?" +
    new URLSearchParams({ q, status, page: String(n) }).toString();
  return (
    <>
      <PageHeader
        title={getNavLabel("/residents", profile.role)}
        description="Contact details, bed assignments and every resident’s stay."
        action={
          <Link href="/residents/new" className="button primary">
            <Plus size={17} />
            Add resident
          </Link>
        }
      />
      <Panel>
        <form className="filters" method="get">
          <div className="search-field">
            <Search size={17} />
            <input
              name="q"
              aria-label="Search residents by name"
              defaultValue={q}
              placeholder="Search by resident name"
              maxLength={100}
            />
          </div>
          <select
            aria-label="Resident status"
            name="status"
            defaultValue={status}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="on_notice">On notice</option>
            <option value="moved_out">Moved out</option>
          </select>
          <button className="button secondary">Apply filters</button>
          {(q || status) && (
            <Link href="/residents" className="text-button">
              Clear
            </Link>
          )}
        </form>
        {data.length ? (
          <>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Resident</th>
                    <th>Contact</th>
                    <th>Room / bed</th>
                    <th>ID proof</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">View</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link
                          className="strong-link"
                          href={`/residents/${r.id}`}
                        >
                          {r.name}
                        </Link>
                        <small>{r.college_or_workplace || "—"}</small>
                      </td>
                      <td>{r.phone}</td>
                      <td>
                        {r.room_id ? (
                          <>
                            {r.room_id}
                            <small>
                              Bed {r.bed_label} · Cupboard {r.cupboard_number}
                            </small>
                          </>
                        ) : (
                          "Not allocated"
                        )}
                      </td>
                      <td>
                        <span className="masked-id">•••• {r.id_last_four}</span>
                        <small>{r.id_type?.replaceAll("_", " ")}</small>
                      </td>
                      <td>
                        <Badge value={r.status} />
                      </td>
                      <td>
                        <Link href={`/residents/${r.id}`} className="text-link">
                          View →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination">
              <span>
                {count} resident{count === 1 ? "" : "s"} · Page {page}
              </span>
              <div>
                {page > 1 && (
                  <Link
                    className="button secondary small-button"
                    href={url(page - 1)}
                  >
                    Previous
                  </Link>
                )}
                {page * 25 < (count ?? 0) && (
                  <Link
                    className="button secondary small-button"
                    href={url(page + 1)}
                  >
                    Next
                  </Link>
                )}
              </div>
            </div>
          </>
        ) : (
          <Empty
            title={q || status ? "No matching residents" : "No residents yet"}
            description={
              q || status
                ? "Try another name or clear your filters."
                : "Start with contact details. You can allocate a bed after saving."
            }
          />
        )}
      </Panel>
    </>
  );
}
