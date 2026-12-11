import { apiBusiness } from "@/lib/biz";
import { csv } from "@/lib/csv";
import { MENU_COLUMNS, SAMPLE_ROWS, menuRows, xlsxBuffer } from "@/lib/menu-io";

/** Menu spreadsheet: ?template=1 gives a sample file, otherwise the current menu. ?format=xlsx|csv */
export async function GET(req: Request) {
  const ctx = await apiBusiness("qr_menu");
  if (!ctx) return new Response("Please sign in.", { status: 401 });
  const u = new URL(req.url);
  const template = u.searchParams.get("template") === "1";
  const rows = template ? [[...MENU_COLUMNS], ...SAMPLE_ROWS] : await menuRows(ctx.biz.id);
  const name = template ? "menu-template" : `menu-${new Date().toISOString().slice(0, 10)}`;
  if (u.searchParams.get("format") === "csv") return csv(`${name}.csv`, rows);
  const buf = await xlsxBuffer(rows);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}.xlsx"`,
    },
  });
}
