import ExcelJS from "exceljs";
import { excelText, type OwnerReport } from "@/lib/reports";
export async function buildWorkbook(report: OwnerReport) {
  const book = new ExcelJS.Workbook();
  book.creator = "UniStay Desk";
  book.created = new Date(report.as_of);
  const summary = book.addWorksheet("Summary");
  summary.columns = [
    { header: "Metric", key: "metric", width: 36 },
    { header: "Value", key: "value", width: 45 },
  ];
  for (const [metric, value] of Object.entries({
    PG: report.pg_name,
    Month: report.month,
    "Snapshot time": report.as_of,
    "Collected by payment date": report.collected,
    "Billed by period start": report.billed,
    "Pending against those dues": report.pending,
    "Current configured beds": report.beds,
    "Current occupied beds": report.occupied,
    "Current vacant beds": report.vacant,
    "Current occupancy %": report.occupancy,
  }))
    summary.addRow({
      metric,
      value: typeof value === "string" ? excelText(value) : value,
    });
  const add = (
    name: string,
    rows: Record<string, unknown>[],
    columns: string[],
  ) => {
    const sheet = book.addWorksheet(name);
    sheet.columns = columns.map((key) => ({
      header: key.replaceAll("_", " "),
      key,
      width: key === "resident" || key === "void_reason" ? 32 : 22,
    }));
    for (const row of rows) {
      sheet.addRow(
        Object.fromEntries(
          columns.map((key) => [
            key,
            typeof row[key] === "string"
              ? excelText(row[key] as string)
              : (row[key] ?? ""),
          ]),
        ),
      );
    }
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: Math.max(1, sheet.rowCount), column: columns.length },
    };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
  };
  add("Dues", report.dues, [
    "id",
    "tenancy_id",
    "resident",
    "period_start",
    "period_end",
    "due_date",
    "amount",
    "paid_amount",
    "pending_amount",
    "status",
  ]);
  add("Payments", report.payments, [
    "id",
    "receipt_number",
    "due_id",
    "resident",
    "amount",
    "payment_date",
    "mode",
    "upi_reference",
    "void_reason",
    "voided_at",
  ]);
  add("Collection trend", report.trend, ["month", "collected"]);
  for (const sheet of book.worksheets) {
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1D5948" },
    };
    sheet.eachRow((row) =>
      row.eachCell((cell) => {
        if (typeof cell.value === "number") cell.numFmt = "#,##0.00";
      }),
    );
  }
  return book.xlsx.writeBuffer();
}
