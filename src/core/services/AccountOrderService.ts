/**
 * Pure account ordering rules (S7). Every method returns a new array and never
 * mutates the received list.
 */
export class AccountOrderService {
  static moveUp(ids: readonly string[], id: string): string[] {
    const index = ids.indexOf(id);
    if (index <= 0) return [...ids];
    return AccountOrderService.move(ids, index, index - 1);
  }

  static moveDown(ids: readonly string[], id: string): string[] {
    const index = ids.indexOf(id);
    if (index === -1 || index >= ids.length - 1) return [...ids];
    return AccountOrderService.move(ids, index, index + 1);
  }

  static move(
    ids: readonly string[],
    fromIndex: number,
    toIndex: number,
  ): string[] {
    const copy = [...ids];
    if (!AccountOrderService.isValidIndex(copy, fromIndex)) return copy;
    if (!AccountOrderService.isValidIndex(copy, toIndex)) return copy;
    if (fromIndex === toIndex) return copy;

    const [moved] = copy.splice(fromIndex, 1);
    copy.splice(toIndex, 0, moved);
    return copy;
  }

  /**
   * Orders `accounts` by `orderedIds`. Unknown or duplicate ids are ignored and
   * accounts missing from `orderedIds` keep their relative order at the end, so
   * no account is ever dropped from the list.
   */
  static apply<T extends { id: string }>(
    accounts: readonly T[],
    orderedIds: readonly string[],
  ): T[] {
    const byId = new Map<string, T>();
    for (const account of accounts) {
      byId.set(account.id, account);
    }

    const result: T[] = [];
    const seen = new Set<string>();
    for (const id of orderedIds) {
      if (seen.has(id)) continue;
      const account = byId.get(id);
      if (!account) continue;
      seen.add(id);
      result.push(account);
    }

    for (const account of accounts) {
      if (!seen.has(account.id)) {
        seen.add(account.id);
        result.push(account);
      }
    }

    return result;
  }

  private static isValidIndex(ids: readonly string[], index: number): boolean {
    return Number.isInteger(index) && index >= 0 && index < ids.length;
  }
}
