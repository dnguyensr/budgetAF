// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * What gets saved, and the only way in: saved data (and later, imported files) must pass this
 * schema before the app uses it. The forms enforce the same limits, so the app can't save
 * something it would later refuse to load.
 */
import * as z from 'zod/mini';
import type { Category } from '../core/categories';
import { isIsoDate } from '../core/dates';
import { MAX_AMOUNT } from '../core/money';
import { resolveScope } from '../core/scope';
import type { Budget } from '../core/types';

/**
 * Raise this, and convert older data, with any change that the app already in use would refuse,
 * such as a new type. Tabs still running that app then know to leave the data alone.
 */
export const CURRENT_VERSION = 1;
export const MAX_NAME = 60;
export const MAX_NOTE = 300;
export const MAX_INTERVAL = 120;
export const MAX_BUDGETS = 50;
export const MAX_ITEMS = 500;
export const MAX_DEDUCTIONS = 30;
export const MAX_PAYMENTS = 24;
const MAX_TERM = 120;
export const MAX_CHANGES = 100;

const Id = z.string().check(z.regex(/^[a-z0-9-]{1,64}$/));
const DateText = z.string().check(z.refine(isIsoDate, 'not a date'));
const Amount = z.int().check(z.minimum(0), z.maximum(MAX_AMOUNT));
const Day = z.int().check(z.minimum(1), z.maximum(31));
const Name = z.string().check(
  z.minLength(1),
  z.maxLength(MAX_NAME),
  z.refine((s) => s === s.trim(), 'has extra spaces'),
);
const Kind = z.enum(['income', 'expense']);
const Changes = z.exactOptional(
  z.array(z.object({ from: DateText, amount: Amount })).check(z.maxLength(MAX_CHANGES)),
);

const uniqueIds = (list: { id: string }[]) => new Set(list.map((x) => x.id)).size === list.length;

const ScheduleSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('once'), date: DateText, amount: Amount }),
  z.object({
    type: z.literal('every'),
    unit: z.enum(['week', 'month']),
    interval: z.int().check(z.minimum(1), z.maximum(MAX_INTERVAL)),
    start: DateText,
    amount: Amount,
    changes: Changes,
  }),
  z.object({
    type: z.literal('semiMonthly'),
    days: z.tuple([Day, Day]),
    start: DateText,
    amount: Amount,
    changes: Changes,
  }),
  z
    .object({
      type: z.literal('payPlan'),
      termMonths: z.int().check(z.minimum(1), z.maximum(MAX_TERM)),
      start: DateText,
      amount: Amount,
      payments: z
        .array(
          z.object({
            months: z.int().check(z.minimum(-1), z.maximum(MAX_TERM)),
            day: z.exactOptional(Day),
            share: z.int().check(z.minimum(1), z.maximum(MAX_AMOUNT)),
          }),
        )
        .check(z.minLength(1), z.maxLength(MAX_PAYMENTS)),
      fee: Amount,
      feeOnFirst: z.boolean(),
      renews: z.boolean(),
      changes: Changes,
    })
    .check(
      z.refine(
        (plan) => plan.payments.every((p) => p.months <= plan.termMonths),
        'has a payment after its term',
      ),
    ),
]);

const PaycheckSchema = z.object({
  deductions: z
    .array(
      z.object({
        name: Name,
        type: z.enum([
          'tax',
          'retirement-pre',
          'retirement-post',
          'hsa',
          'insurance-pre',
          'insurance-post',
          'other-pre',
          'other-post',
        ]),
        amount: Amount,
      }),
    )
    .check(z.maxLength(MAX_DEDUCTIONS)),
  match: z.exactOptional(Amount),
});

const ItemSchema = z.object({
  id: Id,
  name: Name,
  kind: Kind,
  categoryId: Id,
  schedule: ScheduleSchema,
  end: z.exactOptional(DateText),
  paused: z.exactOptional(z.boolean()),
  note: z.exactOptional(z.string().check(z.maxLength(MAX_NOTE))),
  paycheck: z.exactOptional(PaycheckSchema),
});

const ScopeSchema = z
  .object({
    length: z.enum(['week', 'month', 'year', 'multiYear', 'custom']),
    start: DateText,
    years: z.exactOptional(z.int()),
    end: z.exactOptional(DateText),
    include: z.enum(['all', 'future', 'past']),
  })
  .check(
    z.refine((scope) => {
      try {
        resolveScope(scope, scope.start);
        return true;
      } catch {
        return false;
      }
    }, 'is not a usable period'),
  );

const BudgetSchema = z.object({
  id: Id,
  name: Name,
  scope: ScopeSchema,
  items: z
    .array(ItemSchema)
    .check(z.maxLength(MAX_ITEMS), z.refine(uniqueIds, 'has duplicate items')),
});

const CategorySchema = z.object({
  id: Id,
  name: Name,
  kind: Kind,
  saves: z.exactOptional(z.literal(true)),
});

export const SavedStateSchema = z.object({
  app: z.literal('budgetaf'),
  version: z.literal(CURRENT_VERSION),
  budgets: z
    .array(BudgetSchema)
    .check(z.maxLength(MAX_BUDGETS), z.refine(uniqueIds, 'has duplicate budgets')),
  activeBudgetId: z.nullable(Id),
  /** The user's own. Defaults aren't saved. */
  categories: z.array(CategorySchema).check(z.refine(uniqueIds, 'has duplicate categories')),
});

export type SavedState = z.infer<typeof SavedStateSchema>;

// Compile-time checks that what's saved and what the calculations use are the same shape.
type Assert<T extends true> = T;
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
export type _BudgetMatches = Assert<Same<z.infer<typeof BudgetSchema>, Budget>>;
export type _CategoryMatches = Assert<Same<z.infer<typeof CategorySchema>, Category>>;

export function emptyState(): SavedState {
  return {
    app: 'budgetaf',
    version: CURRENT_VERSION,
    budgets: [],
    activeBudgetId: null,
    categories: [],
  };
}

/** Reads saved text. Null if it isn't valid state of this version. */
export function parseSaved(text: string): SavedState | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const result = SavedStateSchema.safeParse(raw);
  return result.success ? result.data : null;
}
