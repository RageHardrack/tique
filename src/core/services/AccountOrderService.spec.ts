import { describe, expect, it } from 'vitest';

import { AccountOrderService } from './AccountOrderService';

interface OrderedAccount {
  id: string;
  name: string;
}

function account(id: string): OrderedAccount {
  return { id, name: `Cuenta ${id}` };
}

describe('AccountOrderService', () => {
  describe('moveUp', () => {
    it('moves an account one position up without mutating the input', () => {
      const ids = ['a', 'b', 'c'];
      const result = AccountOrderService.moveUp(ids, 'c');

      expect(result).toEqual(['a', 'c', 'b']);
      expect(ids).toEqual(['a', 'b', 'c']);
    });

    it('is a no-op for the first account and returns a new array', () => {
      const ids = ['a', 'b', 'c'];
      const result = AccountOrderService.moveUp(ids, 'a');

      expect(result).toEqual(['a', 'b', 'c']);
      expect(result).not.toBe(ids);
      expect(ids).toEqual(['a', 'b', 'c']);
    });

    it('is a no-op for an unknown id', () => {
      const ids = ['a', 'b'];

      expect(AccountOrderService.moveUp(ids, 'missing')).toEqual(['a', 'b']);
    });
  });

  describe('moveDown', () => {
    it('moves an account one position down without mutating the input', () => {
      const ids = ['a', 'b', 'c'];
      const result = AccountOrderService.moveDown(ids, 'a');

      expect(result).toEqual(['b', 'a', 'c']);
      expect(ids).toEqual(['a', 'b', 'c']);
    });

    it('is a no-op for the last account and returns a new array', () => {
      const ids = ['a', 'b', 'c'];
      const result = AccountOrderService.moveDown(ids, 'c');

      expect(result).toEqual(['a', 'b', 'c']);
      expect(result).not.toBe(ids);
    });

    it('is a no-op for an unknown id', () => {
      const ids = ['a', 'b'];

      expect(AccountOrderService.moveDown(ids, 'missing')).toEqual(['a', 'b']);
    });
  });

  describe('move', () => {
    it('moves between valid indexes in both directions', () => {
      expect(AccountOrderService.move(['a', 'b', 'c', 'd'], 0, 3)).toEqual([
        'b',
        'c',
        'd',
        'a',
      ]);
      expect(AccountOrderService.move(['a', 'b', 'c', 'd'], 3, 1)).toEqual([
        'a',
        'd',
        'b',
        'c',
      ]);
    });

    it('is a no-op for equal or out-of-range indexes', () => {
      const ids = ['a', 'b', 'c'];

      expect(AccountOrderService.move(ids, 1, 1)).toEqual(['a', 'b', 'c']);
      expect(AccountOrderService.move(ids, -1, 1)).toEqual(['a', 'b', 'c']);
      expect(AccountOrderService.move(ids, 0, 3)).toEqual(['a', 'b', 'c']);
      expect(AccountOrderService.move(ids, 3, 0)).toEqual(['a', 'b', 'c']);
      expect(AccountOrderService.move(ids, 0, 1.5)).toEqual(['a', 'b', 'c']);
      expect(AccountOrderService.move([], 0, 0)).toEqual([]);
      expect(ids).toEqual(['a', 'b', 'c']);
    });

    it('never mutates the input', () => {
      const ids = ['a', 'b', 'c'];
      const result = AccountOrderService.move(ids, 0, 2);

      expect(result).not.toBe(ids);
      expect(ids).toEqual(['a', 'b', 'c']);
    });
  });

  describe('apply', () => {
    const accounts = [account('a'), account('b'), account('c')];

    it('returns accounts in the given order without mutating the input', () => {
      const orderedIds = ['c', 'a', 'b'];
      const result = AccountOrderService.apply(accounts, orderedIds);

      expect(result.map((acc) => acc.id)).toEqual(['c', 'a', 'b']);
      expect(result).not.toBe(accounts);
      expect(accounts.map((acc) => acc.id)).toEqual(['a', 'b', 'c']);
      expect(orderedIds).toEqual(['c', 'a', 'b']);
    });

    it('ignores unknown and duplicate ids and keeps unmentioned accounts at the end', () => {
      const result = AccountOrderService.apply(accounts, [
        'c',
        'missing',
        'c',
      ]);

      expect(result.map((acc) => acc.id)).toEqual(['c', 'a', 'b']);
      expect(accounts.map((acc) => acc.id)).toEqual(['a', 'b', 'c']);
    });
  });
});
