import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ChalanReceipt } from "@/components/chalan-receipt";

describe("printed chalan", () => {
  it("does not print the buyer (পাইকার) names", () => {
    const { container } = render(
      <ChalanReceipt
        date="2026-12-14"
        number={1}
        supplier="মন্টু"
        address="কালিহাট"
        phone=""
        commissionRate={4}
        items={[
          { buyer: "কমল", fish: "সিলভার", kg: 100, fraction: 0, rate: 150 },
          { buyer: "খলিল", fish: "রুই", kg: 92, fraction: 0.5, rate: 200 },
        ]}
      />,
    );
    const text = container.textContent ?? "";
    expect(text).not.toContain("কমল");
    expect(text).not.toContain("খলিল");
    expect([...container.querySelectorAll("th")].map((th) => th.textContent)).toEqual([
      "মাছের নাম",
      "ওজন",
      "দর",
      "টাকা",
    ]);
    expect(text).toContain("নাম: মন্টু");
    expect(text).toContain("সিলভার");
  });
});
