import { expect, it } from "vitest";
import { requestApi } from "./helpers/api";

const endpoint = "/api/expenses/petty-cash";

it("retains legacy cash and tracks voucher payments by method", async () => {
  const date = "2026-11-26";
  const legacy = await requestApi(endpoint, "POST", { date, amount: 200 });
  expect(legacy.status).toBe(201);

  const base = { action: "voucher", date, description: "Estate supplies", party: "Estate supplier" };
  const entries = [
    { kind: "TOP_UP", voucherNo: "PC-01", paymentMethod: "Bank Payment", amount: 300 },
    { kind: "PAYMENT", voucherNo: "PC-02", paymentMethod: "Cash", amount: 100 },
    { kind: "PAYMENT", voucherNo: "PC-03", paymentMethod: "Bank Payment", amount: 70 },
    { kind: "PAYMENT", voucherNo: "PC-04", paymentMethod: "Petty Cash", amount: 50 },
  ];
  for (const entry of entries) {
    const response = await requestApi(endpoint, "POST", { ...base, ...entry });
    expect(response.status).toBe(201);
  }

  const duplicate = await requestApi(endpoint, "POST", { ...base, ...entries[1], voucherNo: "pc-02" });
  expect(duplicate.status).toBe(400);
  const invalid = await requestApi(endpoint, "POST", { ...base, ...entries[1], voucherNo: "PC-05", paymentMethod: "UPI" });
  expect(invalid.status).toBe(400);

  expect((await requestApi(endpoint, "POST", { action: "recalculate" })).status).toBe(200);
  const response = await requestApi(endpoint);
  expect(response.status).toBe(200);
  const { data } = await response.json();
  expect(data.status.currentBalance).toBe(350);
  expect(data.vouchers).toHaveLength(5);
  expect(data.vouchers).toEqual(expect.arrayContaining([
    ...entries.map((entry) => expect.objectContaining({ ...entry, date, party: base.party })),
    expect.objectContaining({ kind: "TOP_UP", date, amount: 200 }),
  ]));
});
