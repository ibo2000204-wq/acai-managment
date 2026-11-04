export class BatchInputError extends Error {}

type Batch = { id: number; productCode: string; status: string; quantity: number };
type Line = { purchaseId?: number | null; productCode: string; quantity: number };

/** Existing allocations exclude the invoice being replaced. Validate combined lines. */
export function validateBatchAllocations(batches: Batch[], existing: Line[], requested: Line[]) {
  const used = new Map<number, number>();
  for (const line of existing) {
    if (line.purchaseId != null) used.set(line.purchaseId, (used.get(line.purchaseId) ?? 0) + line.quantity);
  }
  for (const line of requested) {
    if (line.purchaseId == null) continue;
    const batch = batches.find((row) => row.id === line.purchaseId);
    if (!batch || batch.status !== "Received" || batch.productCode !== line.productCode) {
      throw new BatchInputError("Choose a received purchase batch for the same product.");
    }
    used.set(batch.id, (used.get(batch.id) ?? 0) + line.quantity);
    if (Math.round(used.get(batch.id)! * 1000) > Math.round(batch.quantity * 1000)) {
      throw new BatchInputError("The selected purchase batch does not have enough unallocated stock. Split the sale across batches or choose another batch.");
    }
  }
}
