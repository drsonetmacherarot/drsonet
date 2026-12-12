import { forwardRef } from "react";
import { bn, chalanTotals, lineAmount, maunds, type ChalanItem } from "@/lib/chalan-schema";
// ব্যানারের ছবিটি public/chalan-banner.png এ রাখুন।
const bannerUrl = "/chalan-banner.png";

type Props = {
  date: string;
  number: number | null;
  supplier: string;
  address: string;
  phone: string;
  items: ChalanItem[];
  commissionRate: number;
  suit: number;
  taxOverride?: number | null;
  laborOverride?: number | null;
};

// Print-only receipt: fixed 1036 pt width, with height following the content.
export const ChalanReceipt = forwardRef<HTMLDivElement, Props>(function ChalanReceipt(p, ref) {
  const t = chalanTotals({
    items: p.items,
    commission_rate: p.commissionRate,
    suit: p.suit,
    tax_override: p.taxOverride ?? null,
    labor_override: p.laborOverride ?? null,
  });
  const [y, m, d] = p.date.split("-");
  return (
    <div className="receipt-stage" aria-hidden="true">
      <div ref={ref} className="receipt">
        <img className="receipt-banner" src={bannerUrl} alt="" />
        <div className="receipt-body">
          <div className="receipt-row">
            <span>নাম: {p.supplier}</span>
            <span>
              তারিখ: {bn(Number(d))}/{bn(Number(m))}/{y ? bn(Number(y)).replace(/,/g, "") : ""}
            </span>
          </div>
          <div className="receipt-row">
            <span>ঠিকানা: {p.address}</span>
            <span>{p.number === null ? "" : `চালান নং: ${bn(p.number)}`}</span>
          </div>
          <div>মোবাইল: {p.phone}</div>
          <table className="receipt-table">
            <thead>
              <tr>
                <th>নাম</th>
                <th>মাছের নাম</th>
                <th>ওজন</th>
                <th>দর</th>
                <th>টাকা</th>
              </tr>
            </thead>
            <tbody>
              {p.items.map((row, i) => (
                <tr key={i}>
                  <td>{row.buyer}</td>
                  <td>{row.fish}</td>
                  <td>{bn(row.kg + row.fraction)}</td>
                  <td>{bn(row.rate)}</td>
                  <td>{bn(lineAmount(row).total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="receipt-totals">
            <b>
              মোট ওজন: {bn(t.weight)} কেজি ({bn(maunds(t.weight))} মণ)
            </b>
            <b>দাগঃ {bn(p.items.length)}</b>
            <b className="receipt-line">মোট টাকা: {bn(t.gross)} টাকা</b>
            <span>সমিতি: {bn(t.association)} টাকা</span>
            <span>খাজনা: {bn(t.tax)} টাকা</span>
            <span>কুলি: {bn(t.labor)} টাকা</span>
            <span>আড়ৎ: {bn(t.commission)} টাকা</span>
            <span>সুট: {bn(t.suit)} টাকা</span>
            <b>মোট খরচ: {bn(t.expenses)} টাকা</b>
          </div>
          <div className="receipt-net">মোট পাকা দাম: {bn(t.net)} টাকা</div>
        </div>
      </div>
    </div>
  );
});
