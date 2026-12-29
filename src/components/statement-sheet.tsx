import type { ReactNode, Ref } from "react";

/**
 * The frame of every buyer PDF and the খতিয়ান print: the chalan's own `.receipt` sheet (same banner, width and font
 * sizes), so the two print alike.
 */
export function StatementSheet({
  ref,
  title,
  name,
  dates,
  contact,
  children,
}: {
  ref: Ref<HTMLDivElement>;
  title: string;
  name?: string;
  dates: string;
  contact?: { address: string; phone: string };
  children: ReactNode;
}) {
  return (
    <div ref={ref} className="receipt">
      <img className="receipt-banner" src="/chalan-banner.png" alt="" />
      <div className="receipt-body">
        <div className="receipt-title">{title}</div>
        {name && <div>নাম: {name}</div>}
        {contact?.address && <div>ঠিকানা: {contact.address}</div>}
        {contact?.phone && <div>মোবাইল: {contact.phone}</div>}
        <div>তারিখ: {dates}</div>
        {children}
      </div>
    </div>
  );
}
