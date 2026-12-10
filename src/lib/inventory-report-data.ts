import { getDatabase } from "./db-storage";
import type { EstateDatabase, GodownStockMovement } from "@/types/storage";

export function inventoryMonth() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit",
  }).format(new Date());
}

type Stock = { id: string; name: string; source: string; unit: string };
type Movement = { date: string; order: string; kind: "opening" | "purchase" | "consumption" | "adjustment"; quantity: number; value: number };
type StockHistory = Stock & { movements: Movement[] };
const money = (value: number) => Number(value.toFixed(2));

export function getInventoryReport(month = inventoryMonth()) {
  const db = getDatabase();
  const start = month + "-01";
  const godown = db.godownItems ?? [];
  const godownIds = new Set(godown.map((item) => item.id));
  const groups = new Map<string, StockHistory>();
  const movementsByLot = new Map<string, GodownStockMovement[]>();
  for (const movement of db.godownMovements ?? []) {
    const lotMovements = movementsByLot.get(movement.godownItemId);
    if (lotMovements) lotMovements.push(movement);
    else movementsByLot.set(movement.godownItemId, [movement]);
  }

  for (const lot of godown) {
    // Purchase vouchers create separate lots. Pool matching SKUs or uncoded names within a category and unit.
    const key = JSON.stringify([lot.itemCode?.trim().toLowerCase() || lot.name.trim().toLowerCase(),
      lot.itemCode ? "" : lot.category.trim().toLowerCase(), lot.unit.trim().toLowerCase()]);
    const stock = groups.get(key) ?? { id: key, name: lot.name, unit: lot.unit, source: "Godown", movements: [] };
    groups.set(key, stock);
    const recorded = movementsByLot.get(lot.id) ?? [];
    const purchases = recorded.filter((movement) => movement.movementType === "INWARD_PURCHASE");
    const issues = recorded.filter((movement) => movement.movementType === "ISSUE_TO_MENU");
    for (const movement of [...purchases, ...issues]) {
      stock.movements.push({
        date: movement.date, order: movement.createdAt,
        kind: movement.movementType === "INWARD_PURCHASE" ? "purchase" : "consumption",
        quantity: movement.quantity, value: movement.totalCost,
      });
    }
    if (!purchases.length) {
      stock.movements.push({ date: lot.receivedDate, order: "", kind: "purchase",
        quantity: lot.totalReceivedQuantity, value: lot.totalReceivedQuantity * lot.ratePerUnit });
    }
    const received = purchases.length ? purchases.reduce((sum, movement) => sum + movement.quantity, 0) : lot.totalReceivedQuantity;
    const unlogged = received - lot.availableQuantity - issues.reduce((sum, movement) => sum + movement.quantity, 0);
    if (Math.abs(unlogged) > 1e-8) {
      // Legacy balances can already be reduced when a lot is entered.
      stock.movements.push({ date: lot.receivedDate, order: purchases[0]?.createdAt ?? "", kind: "consumption",
        quantity: unlogged, value: unlogged * lot.ratePerUnit });
    }
  }

  const snapshots = (items: EstateDatabase["feedInventory"], source: string): StockHistory[] => items.map((item) => ({
    id: item.id, name: item.name, source, unit: item.unit,
    movements: (["opening", "purchase", "consumption"] as const).map((kind, index) => {
      const quantity = [item.openingStock, item.purchasedQty, item.usedQty + item.wastageQty][index];
      return { date: item.lastUpdated.slice(0, 7) + "-01", order: String(index), kind, quantity, value: quantity * item.costPerUnit };
    }),
  }));

  const operationHistory = new Map<string, NonNullable<EstateDatabase['operationStockHistory']>>();
  for (const row of db.operationStockHistory ?? []) {
    const rows = operationHistory.get(row.item.id) ?? [];
    rows.push(row);
    operationHistory.set(row.item.id, rows);
  }
  for (const item of db.operationItems ?? []) {
    if (!operationHistory.has(item.id)) operationHistory.set(item.id, [{ item, date: item.createdAt.slice(0, 10) }]);
  }
  const operationalStock: StockHistory[] = [];
  for (const rows of operationHistory.values()) {
    const relevant = rows.filter(row => row.date.slice(0, 7) <= month);
    const latest = relevant.at(-1);
    if (!latest || (latest.removed && latest.date < start)) continue;
    const { id, name, unit } = latest.item;
    let previousQuantity = 0;
    let previousValue = 0;
    const movements = relevant.map(({ item, date, removed }, index): Movement => {
      const quantity = removed || (item.sourceGodownItemId && godownIds.has(item.sourceGodownItemId)) ? 0 : item.currentStock ?? 0;
      const value = quantity * (item.defaultRate ?? 0);
      const movement: Movement = { date, order: String(index).padStart(12, '0'), kind: index === 0 ? 'opening' : 'adjustment', quantity: quantity - previousQuantity, value: value - previousValue };
      previousQuantity = quantity;
      previousValue = value;
      return movement;
    });
    if (movements.every(movement => movement.quantity === 0 && movement.value === 0) && latest.item.sourceGodownItemId && godownIds.has(latest.item.sourceGodownItemId)) continue;
    operationalStock.push({ id, name, unit, source: 'Operation Items', movements });
  }

  const histories: StockHistory[] = [
    ...groups.values(),
    ...operationalStock,
    ...snapshots(db.feedInventory, "Feed"),
    ...snapshots(db.medicineInventory, "Medicine"),
    ...snapshots(db.vaccineInventory, "Vaccines"),
  ];

  return histories.flatMap(({ movements, ...stock }) => {
    const relevant = movements.filter((movement) => movement.date.slice(0, 7) <= month);
    if (!relevant.length) return [];
    relevant.sort((a, b) => a.date.localeCompare(b.date)
      || a.order.localeCompare(b.order)
      || Number(a.kind === "consumption") - Number(b.kind === "consumption"));
    let opening = 0, openingValue = 0, purchased = 0, purchaseValue = 0;
    let consumption = 0, consumptionValue = 0, recordedConsumptionValue = 0;
    let closing = 0, closingValue = 0;
    const issues = [];
    for (const movement of relevant) {
      const inMonth = movement.date >= start;
      const isIssue = movement.kind === "consumption";
      const average = closing > 0 ? closingValue / closing : 0;
      const value = money(isIssue ? movement.quantity * average : movement.value);
      closing += isIssue ? -movement.quantity : movement.quantity;
      closingValue = money(closingValue + (isIssue ? -value : value));
      if (Math.abs(closing) < 1e-8) closing = closingValue = 0;

      if (!inMonth) {
        opening = closing;
        openingValue = closingValue;
      } else if (movement.kind === "opening") {
        opening += movement.quantity;
        openingValue += value;
      } else if (isIssue) {
        consumption += movement.quantity;
        consumptionValue += value;
        recordedConsumptionValue += movement.value;
        if (movement.quantity !== 0) issues.push({
          date: movement.date, quantity: movement.quantity, averageRate: average,
          recordedValue: money(movement.value), value: money(value), difference: money(value - movement.value),
        });
      } else if (movement.kind === 'purchase') {
        purchased += movement.quantity;
        purchaseValue += value;
      }
    }
    return [{
      ...stock, opening, openingValue: money(openingValue), purchased, purchaseValue: money(purchaseValue),
      consumption, consumptionValue: money(consumptionValue), consumptionDifference: money(consumptionValue - recordedConsumptionValue),
      closing, closingValue: money(closingValue), averageRate: closing > 0 ? closingValue / closing : 0, issues,
    }];
  }).sort((a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source));
}
