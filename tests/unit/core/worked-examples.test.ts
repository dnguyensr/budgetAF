// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { occurrences } from '../../../src/core/occurrences';
import type { IsoDate, Item, Schedule } from '../../../src/core/types';
import examples from '../../fixtures/worked-examples.json';

interface Example {
  name: string;
  schedule: Schedule;
  end?: IsoDate;
  from: IsoDate;
  to: IsoDate;
  count: number;
  total: number;
  first: IsoDate | null;
  last: IsoDate | null;
}

// Expected values were worked out independently of the engine. Don't regenerate them from it.
describe('worked examples', () => {
  it.each(examples as Example[])('$name', ({ schedule, end, from, to, ...expected }) => {
    const item: Item = {
      id: 'x',
      name: 'x',
      kind: 'expense',
      categoryId: 'housing',
      schedule,
      ...(end && { end }),
    };
    const found = occurrences(item, { from, to });
    expect({
      count: found.length,
      total: found.reduce((sum, o) => sum + o.amount, 0),
      first: found[0]?.date ?? null,
      last: found.at(-1)?.date ?? null,
    }).toEqual({
      count: expected.count,
      total: expected.total,
      first: expected.first,
      last: expected.last,
    });
  });
});
