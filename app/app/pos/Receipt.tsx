"use client";

export type ReceiptData = {
  bill: { bill_no: number; created_at: string; table_name: string; customer_name: string; phone: string; subtotal: string; discount: string; gst: string; total: string; payment_mode: string; status: string };
  items: { name: string; price: string; qty: string }[];
  order_ids?: number[];
  business: { name: string; address: string; city: string; phone: string; gstin: string; gst_inclusive: boolean };
};
const rs = (x: unknown) => `₹${Number(x).toFixed(2)}`;

export default function Receipt({ data, onClose }: { data: ReceiptData; onClose: () => void }) {
  const { bill, items, business: b } = data;
  const orders = (data.order_ids?.length ?? 0) > 1 ? `Orders ${data.order_ids!.map((i) => `#${i}`).join(", ")}` : "";
  const text = [
    `*${b.name}*`, `Bill #${bill.bill_no} · ${new Date(bill.created_at).toLocaleString("en-IN")}`, orders, "",
    ...items.map((i) => `${i.name} × ${Number(i.qty)} = ${rs(Number(i.price) * Number(i.qty))}`), "",
    Number(bill.discount) > 0 ? `Discount: −${rs(bill.discount)}` : "", `GST: ${rs(bill.gst)}`, `*Total: ${rs(bill.total)}*`, "", "Thank you for visiting!",
  ].filter((l, n, a) => l !== "" || a[n - 1] !== "").join("\n");
  const wa = bill.phone ? `https://wa.me/${bill.phone}?text=${encodeURIComponent(text)}` : "";
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="receipt print-area">
          <div style={{ textAlign: "center" }}>
            <b style={{ fontSize: 15 }}>{b.name}</b>
            {b.address && <div>{b.address}</div>}
            {b.city && <div>{b.city}</div>}
            {b.phone && <div>Ph {b.phone}</div>}
            {b.gstin && <div>GSTIN {b.gstin}</div>}
          </div>
          <hr />
          <div>Bill #{bill.bill_no} · {new Date(bill.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}</div>
          {orders && <div>{orders}</div>}
          {bill.table_name && <div>Table {bill.table_name}</div>}
          {bill.customer_name && <div>{bill.customer_name}</div>}
          {bill.status === "cancelled" && <div><b>CANCELLED</b></div>}
          <hr />
          {items.map((i, n) => (
            <div key={n} className="rl"><span>{i.name} × {Number(i.qty)}</span><span>{rs(Number(i.price) * Number(i.qty))}</span></div>
          ))}
          <hr />
          <div className="rl"><span>Subtotal</span><span>{rs(bill.subtotal)}</span></div>
          {Number(bill.discount) > 0 && <div className="rl"><span>Discount</span><span>−{rs(bill.discount)}</span></div>}
          <div className="rl"><span>{b.gst_inclusive ? "GST (included)" : "GST"}</span><span>{rs(bill.gst)}</span></div>
          <div className="rl"><b>Total</b><b>{rs(bill.total)}</b></div>
          <div>Paid by {bill.payment_mode.toUpperCase()}</div>
          <hr />
          <div style={{ textAlign: "center" }}>Thank you, visit again!</div>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
          <button className="app-btn pri" onClick={() => window.print()}>Print</button>
          {wa && <a className="app-btn" href={wa} target="_blank" rel="noopener">Send on WhatsApp</a>}
          <button className="app-btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
