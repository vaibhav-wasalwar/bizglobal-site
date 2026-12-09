import { requireSql } from "./db";
import { n } from "./biz";
import { calc } from "./pos";

export const EXPENSE_CATS = ["Rent", "Stock & supplies", "Electricity", "Internet & phone", "Marketing", "Repairs", "Salary (other)", "Transport", "Taxes & fees", "Other"];
const r2 = (x: number) => Math.round(x * 100) / 100;

function prevMonths(month: string, count: number) {
  const [y, m] = month.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (count - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

export async function accountsSummary(bizId: number, month: string, inclusiveP: boolean | Promise<boolean>) {
  const sql = requireSql();
  const months = prevMonths(month, 6);
  const [inclusive, sales, visitSales, exp, sal, byCat, lines] = await Promise.all([
    inclusiveP,
    sql`SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS m, sum(total) AS total, sum(gst) AS gst, count(*) AS bills
        FROM bills WHERE business_id = ${bizId} AND status = 'paid' AND to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') = ANY(${months}) GROUP BY 1`,
    sql`SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS m, sum(amount) AS total
        FROM visits WHERE business_id = ${bizId} AND bill_id IS NULL AND to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') = ANY(${months}) GROUP BY 1`,
    sql`SELECT to_char(date, 'YYYY-MM') AS m, sum(amount) AS total, sum(gst_amount) AS gst
        FROM expenses WHERE business_id = ${bizId} AND to_char(date, 'YYYY-MM') = ANY(${months}) GROUP BY 1`,
    sql`SELECT month AS m, sum(amount) AS total FROM salary_payments WHERE business_id = ${bizId} AND month = ANY(${months}) GROUP BY 1`,
    sql`SELECT category, sum(amount) AS total FROM expenses WHERE business_id = ${bizId} AND to_char(date, 'YYYY-MM') = ${month} GROUP BY 1 ORDER BY 2 DESC`,
    sql`SELECT b.id, b.discount, i.price, i.qty, i.gst_rate FROM bills b JOIN bill_items i ON i.bill_id = b.id
        WHERE b.business_id = ${bizId} AND b.status = 'paid' AND to_char(b.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') = ${month}`,
  ]);
  const pick = (rows: Record<string, unknown>[], m: string, k = "total") => n(rows.find((r) => r.m === m)?.[k]);
  const trend = months.map((m) => {
    const s = pick(sales, m) + pick(visitSales, m);
    const gOut = pick(sales, m, "gst");
    const e = pick(exp, m), gIn = pick(exp, m, "gst"), sl = pick(sal, m);
    return { month: m, sales: r2(s), costs: r2(e + sl), profit: r2(s - gOut - (e - gIn) - sl) };
  });
  // GST by rate: run each bill's lines through the same maths as the POS.
  const byBill = new Map<number, { discount: number; lines: { name: string; price: number; qty: number; gst_rate: number }[] }>();
  for (const l of lines) {
    const id = Number(l.id);
    if (!byBill.has(id)) byBill.set(id, { discount: n(l.discount), lines: [] });
    byBill.get(id)!.lines.push({ name: "", price: n(l.price), qty: n(l.qty), gst_rate: n(l.gst_rate) });
  }
  const rates: Record<string, { taxable: number; tax: number }> = {};
  for (const b of byBill.values()) {
    for (const [r, v] of Object.entries(calc(b.lines, b.discount, inclusive).byRate)) {
      rates[r] = rates[r] || { taxable: 0, tax: 0 };
      rates[r].taxable += v.taxable; rates[r].tax += v.tax;
    }
  }
  const gstByRate = Object.entries(rates).map(([rate, v]) => ({ rate: Number(rate), taxable: r2(v.taxable), cgst: r2(v.tax / 2), sgst: r2(v.tax / 2), tax: r2(v.tax) })).sort((a, b) => a.rate - b.rate);
  const posSales = pick(sales, month), vSales = pick(visitSales, month);
  const gstCollected = pick(sales, month, "gst"), inputGst = pick(exp, month, "gst");
  const expenses = pick(exp, month), salaries = pick(sal, month);
  return {
    sales: r2(posSales + vSales), posSales: r2(posSales), visitSales: r2(vSales), bills: pick(sales, month, "bills"),
    gstCollected: r2(gstCollected), inputGst: r2(inputGst), gstPayable: r2(gstCollected - inputGst),
    expenses: r2(expenses), salaries: r2(salaries), profit: r2(posSales + vSales - gstCollected - (expenses - inputGst) - salaries),
    trend, byCat: byCat.map((c) => ({ category: String(c.category), total: n(c.total) })), gstByRate,
  };
}
