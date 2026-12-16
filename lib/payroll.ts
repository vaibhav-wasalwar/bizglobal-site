import { requireSql } from "./db";
import { daysInMonth, n } from "./biz";

export type PayRow = {
  id: number; name: string; role: string; monthly: number; present: number; half: number; leave: number; absent: number;
  paid_days: number; earned: number; advance: number; to_pay: number;
  paid: { id: number; amount: number; paid_on: string; bonus: number; deductions: number; mode: string } | null;
};

/**
 * Paid days = present + leave + half × 0.5. Absent and unmarked days are unpaid.
 * Each day is paid at the salary valid on that day (staff_salary_history), so a raise never changes earlier days.
 */
export async function payroll(bizId: number, month: string) {
  const sql = requireSql();
  const dim = daysInMonth(month);
  const last = `${month}-${dim}`;
  // Salary valid on a day: the newest row that had started by then, else the oldest row, else the staff member's own figure.
  const [rows, advances] = await Promise.all([
    sql`SELECT s.id, s.name, s.role,
          coalesce((SELECT h.monthly_salary FROM staff_salary_history h WHERE h.staff_id = s.id
                    ORDER BY h.effective_from <= ${last}::date DESC, abs(h.effective_from - ${last}::date) LIMIT 1), s.monthly_salary) AS monthly_salary,
          coalesce(sum(CASE WHEN a.status IN ('present', 'leave') THEN 1 WHEN a.status = 'half' THEN 0.5 ELSE 0 END
                    * coalesce((SELECT h.monthly_salary FROM staff_salary_history h WHERE h.staff_id = s.id
                                ORDER BY h.effective_from <= a.date DESC, abs(h.effective_from - a.date) LIMIT 1), s.monthly_salary)), 0) AS day_pay,
          count(*) FILTER (WHERE a.status = 'present') AS present, count(*) FILTER (WHERE a.status = 'half') AS half,
          count(*) FILTER (WHERE a.status = 'leave') AS leave, count(*) FILTER (WHERE a.status = 'absent') AS absent,
          (SELECT coalesce(sum(amount), 0) FROM salary_advances v WHERE v.staff_id = s.id AND v.month = ${month}) AS advance,
          p.id AS pay_id, p.amount AS pay_amount, to_char(p.paid_on, 'YYYY-MM-DD') AS paid_on, p.bonus, p.deductions, p.mode
        FROM staff s
        LEFT JOIN attendance a ON a.staff_id = s.id AND to_char(a.date, 'YYYY-MM') = ${month}
        LEFT JOIN salary_payments p ON p.staff_id = s.id AND p.month = ${month}
        WHERE s.business_id = ${bizId} AND (s.active OR p.id IS NOT NULL)
        GROUP BY s.id, p.id ORDER BY s.name`,
    sql`SELECT v.id, v.amount, v.note, v.created_at, s.name FROM salary_advances v JOIN staff s ON s.id = v.staff_id
        WHERE v.business_id = ${bizId} AND v.month = ${month} ORDER BY v.created_at DESC`,
  ]);
  const out: PayRow[] = rows.map((r) => {
    const paidDays = n(r.present) + n(r.leave) + 0.5 * n(r.half);
    const earned = Math.round(n(r.day_pay) / dim);
    const advance = n(r.advance);
    return {
      id: Number(r.id), name: String(r.name), role: String(r.role || ""), monthly: n(r.monthly_salary),
      present: n(r.present), half: n(r.half), leave: n(r.leave), absent: n(r.absent), paid_days: paidDays, earned, advance,
      to_pay: Math.max(0, earned - advance),
      paid: r.pay_id ? { id: Number(r.pay_id), amount: n(r.pay_amount), paid_on: String(r.paid_on), bonus: n(r.bonus), deductions: n(r.deductions), mode: String(r.mode) } : null,
    };
  });
  return { rows: out, advances, dim };
}
