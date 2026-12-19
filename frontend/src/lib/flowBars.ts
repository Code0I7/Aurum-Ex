export function flowBars(point: { expense: string; settlement_inflow: string }) {
  const settlementInflow = Number(point.settlement_inflow ?? 0);
  return {
    settlementInflow,
    // The reported expense already subtracts incoming settlements.
    expense: Number(point.expense) + settlementInflow,
  };
}
