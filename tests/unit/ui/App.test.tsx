// SPDX-License-Identifier: GPL-3.0-or-later
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Budget } from '../../../src/core/types';
import { MAX_BUDGETS } from '../../../src/state/schema';
import { STORAGE_KEY } from '../../../src/state/storage';
import { createStore } from '../../../src/state/store';
import { App } from '../../../src/ui/App';
import { ErrorScreen } from '../../../src/ui/ErrorScreen';
import { budgetOf, memoryStorage, NOW, rent, savedWith } from '../helpers';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

function show(budgets: Budget[] = [], text?: string, storage?: ReturnType<typeof memoryStorage>) {
  const saved = text ?? JSON.stringify(savedWith(...budgets));
  const used = storage ?? memoryStorage({ [STORAGE_KEY]: saved });
  const store = createStore({ storage: used, now: () => NOW });
  render(<App store={store} />);
  return { store, storage: used };
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const type = (label: string | RegExp, value: string) =>
  fireEvent.input(screen.getByLabelText(label), { target: { value } });
const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const total = (name: 'income' | 'taxes' | 'spending' | 'saved' | 'left') =>
  screen.getByTestId(`total-${name}`).textContent;
const pay = rent({
  id: 'pay',
  name: 'Pay',
  kind: 'income',
  categoryId: 'paycheck',
  schedule: { type: 'every', unit: 'week', interval: 2, start: '2026-11-06', amount: 200000 },
});

describe('first visit', () => {
  it('creates a budget, then invites adding items', () => {
    show();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('budgetAF');
    click('Create budget');
    expect(screen.getByRole('heading', { name: 'My budget' })).toBeTruthy();
    expect(screen.getByText('Nov 1, 2026 to Oct 31, 2027')).toBeTruthy();
    expect(screen.getByText(/Add your take-home pay/)).toBeTruthy();
  });

  it('asks for a name', () => {
    show();
    type('Budget name', '  ');
    click('Create budget');
    expect(screen.getByText('Enter a name.')).toBeTruthy();
  });
});

describe('snapshot', () => {
  it('shows averages per month, week and year', () => {
    show([budgetOf([pay, rent()])]);
    expect([total('income'), total('spending'), total('left')]).toEqual([
      '$4,333',
      '$1,800',
      '$2,533',
    ]);
    fireEvent.click(screen.getByLabelText('Weekly'));
    expect([total('income'), total('spending'), total('left')]).toEqual(['$1,000', '$415', '$585']);
    fireEvent.click(screen.getByLabelText('Annual'));
    expect([total('income'), total('spending'), total('left')]).toEqual([
      '$52,000',
      '$21,600',
      '$30,400',
    ]);
  });

  it('says how much is missing when expenses are higher', () => {
    show([budgetOf([rent()])]);
    expect(screen.getByText('Short by')).toBeTruthy();
    expect(total('left')).toBe('$1,800');
  });
});

describe('items', () => {
  it('adds an expense in a new category', () => {
    show([budgetOf([])]);
    click('Add expense');
    choose('Category', 'new');
    type('New category name', 'Pets');
    type('Name (optional)', 'Vet plan');
    type('Amount ($)', '90');
    choose('How often', 'custom');
    type('Every', '2');
    choose('Weeks or months', 'month');
    type('Note (optional)', 'Both cats');
    click('Add');
    const row = within(screen.getByTestId('item-Vet plan'));
    expect(row.getByText('$90.00 every 2 months')).toBeTruthy();
    expect(row.getByText('Both cats')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Pets/ }).textContent).toContain('$45');
  });

  it('adds semi-monthly income with an end date', () => {
    show([budgetOf([])]);
    click('Add income');
    type('Name (optional)', 'Pay');
    type('Take-home amount ($)', '2500');
    choose('How often', 'semiMonthly');
    type('First day of the month', '5');
    type('Second day', '20');
    type('Last date (optional)', '2027-03-05');
    click('Add');
    expect(total('income')).toBe('$5,000');
    expect(screen.getByText(/on the 5th and 20th, until Mar 5, 2027/)).toBeTruthy();
  });

  it('explains mistakes and puts the cursor on the first one', () => {
    show([budgetOf([])]);
    click('Add expense');
    click('Add');
    const category = screen.getByLabelText('Category');
    expect(document.activeElement).toBe(category);
    expect(category.getAttribute('aria-describedby')).toBe('item-categoryId-error');
    expect(screen.getByText('Choose a category.')).toBeTruthy();
    expect(screen.getByText(/Enter an amount above zero/)).toBeTruthy();
  });

  it('needs only a category and an amount, and suggests the rest', () => {
    show([budgetOf([])]);
    click('Add expense');
    const often = screen.getByLabelText('How often') as HTMLSelectElement;
    const name = screen.getByLabelText('Name (optional)') as HTMLInputElement;
    expect(name.placeholder).toBe('');
    choose('Category', 'groceries');
    expect(often.value).toBe('week1');
    expect(name.placeholder).toBe('Groceries');
    choose('Category', 'housing');
    expect(often.value).toBe('month1');
    choose('Category', 'groceries');
    type('Amount ($)', '125');
    click('Add');
    expect(screen.getByText('$125.00 every week')).toBeTruthy();
    expect(screen.getByTestId('item-Groceries')).toBeTruthy();
  });

  it('never changes how often once you have set it', () => {
    show([budgetOf([rent()])]);
    const often = () => (screen.getByLabelText('How often') as HTMLSelectElement).value;
    click('Add expense');
    choose('How often', 'month3');
    choose('Category', 'groceries');
    expect(often()).toBe('month3');
    click('Close');
    click('Discard');
    click('Edit Rent');
    choose('Category', 'groceries');
    expect(often()).toBe('month1');
  });

  it('edits in place', () => {
    show([budgetOf([rent()])]);
    click('Edit Rent');
    expect((screen.getByLabelText('Amount ($)') as HTMLInputElement).value).toBe('1,800.00');
    type('Amount ($)', '1900');
    click('Save changes');
    expect(total('spending')).toBe('$1,900');
  });

  it('closes without saving', () => {
    show([budgetOf([rent()])]);
    click('Edit Rent');
    type('Amount ($)', '1900');
    click('Close');
    click('Discard');
    expect(total('spending')).toBe('$1,800');
    expect(screen.queryByLabelText('Amount ($)')).toBeNull();
  });

  it('pauses and resumes', () => {
    show([budgetOf([rent()])]);
    click('Pause Rent');
    expect(total('spending')).toBe('$0');
    expect(screen.getByText('Paused')).toBeTruthy();
    click('Resume Rent');
    expect(total('spending')).toBe('$1,800');
  });

  it('deletes with undo, moving focus to it', () => {
    show([budgetOf([rent()])]);
    click('Delete Rent');
    expect(screen.queryByTestId('item-Rent')).toBeNull();
    expect(document.activeElement).toBe(button('Undo'));
    click('Undo');
    expect(screen.getByTestId('item-Rent')).toBeTruthy();
    click('Delete Rent');
    click('Dismiss');
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('says why an item is not in the averages', () => {
    const from = (start: string) =>
      ({ type: 'every', unit: 'month', interval: 1, start, amount: 500 }) as const;
    show([
      budgetOf([
        rent({ id: 'a', schedule: { type: 'once', date: '2026-12-01', amount: 500 } }),
        rent({ id: 'b', schedule: from('2020-01-01'), end: '2026-11-07' }),
        rent({ id: 'c', schedule: from('2027-11-01') }),
      ]),
    ]);
    expect(screen.getByText('One time, not in averages')).toBeTruthy();
    expect(screen.getByText('Ended')).toBeTruthy();
    expect(screen.getByText("Starts after this budget's dates")).toBeTruthy();
    expect(total('spending')).toBe('$0');
  });

  it('puts the biggest category first', () => {
    show([
      budgetOf([
        rent({ id: 'a', name: 'Gym', categoryId: 'health', paused: true }),
        rent({ id: 'b', name: 'Doctor', categoryId: 'debt', paused: true }),
        rent(),
      ]),
    ]);
    const names = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent);
    expect(names[0]).toContain('Housing');
    expect(names[1]).toContain('Debt payments');
    expect(names[2]).toContain('Health');
  });
});

describe('several budgets', () => {
  it('creates, switches, renames, duplicates and deletes', () => {
    show([budgetOf([rent()])]);
    expect(screen.queryByLabelText('Budget')).toBeNull();
    click('New budget');
    type('Budget name', 'Trip');
    click('Create budget');
    expect(screen.getByRole('heading', { name: 'Trip' })).toBeTruthy();
    choose('Budget', 'home');
    expect(screen.getByRole('heading', { name: 'Home' })).toBeTruthy();
    click('Edit budget');
    type('Budget name', 'House');
    click('Save changes');
    click('Duplicate');
    expect(screen.getByRole('heading', { name: 'House (copy)' })).toBeTruthy();
    expect(total('spending')).toBe('$1,800');
    click('Delete budget');
    click('Keep it');
    expect(screen.getByRole('heading', { name: 'House (copy)' })).toBeTruthy();
    click('Delete budget');
    expect(screen.getByText(/removes the budget and its one item/)).toBeTruthy();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(screen.queryByRole('heading', { name: 'House (copy)' })).toBeNull();
  });

  it('stops offering new ones at the limit', () => {
    show(Array.from({ length: MAX_BUDGETS }, (_, i) => budgetOf([], { id: `b${i}` })));
    expect((button('New budget') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('import and export', () => {
  const file = (text: string) => new File([text], 'budget.json', { type: 'application/json' });
  const pick = (text: string) =>
    fireEvent.change(screen.getByLabelText('Choose a budget file or backup'), {
      target: { files: text ? [file(text)] : [] },
    });
  const backup = (...budgets: Budget[]) => JSON.stringify(savedWith(...budgets));

  it('imports on a first visit, after showing what is in the file', async () => {
    show();
    click(/Import it$/);
    expect(screen.queryByText('Start over')).toBeNull();
    pick(backup(budgetOf([rent()]), budgetOf([], { id: 'trip', name: 'Trip' })));
    expect(await screen.findByText('Home (1 item)')).toBeTruthy();
    expect(screen.getByText('Trip (0 items)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Replace all my budgets' })).toBeNull();
    click('Add to my budgets');
    expect(screen.getByRole('heading', { name: 'Home' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('explains a file it cannot use, and recovers when another is chosen', async () => {
    show([budgetOf([])]);
    click('Import and export');
    pick('{broken');
    expect(await screen.findByText(/or it's damaged/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add to my budgets' })).toBeNull();
    pick(backup(budgetOf([], { name: 'Good' })));
    expect(await screen.findByText('Good (0 items)')).toBeTruthy();
    expect(screen.queryByText(/damaged/)).toBeNull();
    pick('');
    await vi.waitFor(() => expect(screen.queryByText('Good (0 items)')).toBeNull());
  });

  it('replaces everything, with undo', async () => {
    show([budgetOf([rent()])]);
    click('Import and export');
    pick(backup(budgetOf([], { name: 'New' })));
    fireEvent.click(await screen.findByRole('button', { name: 'Replace all my budgets' }));
    expect(screen.getByRole('heading', { name: 'New' })).toBeTruthy();
    click('Undo');
    expect(screen.getByRole('heading', { name: 'Home' })).toBeTruthy();
  });

  it('offers only replacing when there is no room to add', async () => {
    show(Array.from({ length: MAX_BUDGETS }, (_, i) => budgetOf([], { id: `b${i}` })));
    click('Import and export');
    pick(backup(budgetOf([])));
    const add = await screen.findByRole('button', { name: 'Add to my budgets' });
    expect((add as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/over the limit of 50/)).toBeTruthy();
  });

  it('downloads each kind of file, and starts over only after asking', () => {
    vi.useFakeTimers();
    const names: string[] = [];
    const revoke = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: revoke });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    try {
      show([budgetOf([rent()])]);
      click('Import and export');
      click('Back up everything');
      click('Budget file');
      click('Averages (CSV)');
      click('Payments (CSV)');
      click('Start over…');
      click('Back up first');
      expect(names).toEqual([
        'budgetaf-backup-2026-11-08.json',
        'budgetaf-home-2026-11-08.json',
        'budgetaf-home-averages-2026-11-08.csv',
        'budgetaf-home-payments-2026-11-08.csv',
        'budgetaf-backup-2026-11-08.json',
      ]);
      vi.runAllTimers();
      expect(revoke).toHaveBeenCalledTimes(5);
      click('Erase everything');
      expect(screen.getByRole('heading', { name: 'Start a budget' })).toBeTruthy();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});

describe('notices', () => {
  it('says when saved data could not be read', () => {
    show([], '{broken');
    expect(screen.getByText(/couldn't be read/)).toBeTruthy();
  });

  it('says when the browser will not save', () => {
    show([], undefined, memoryStorage({}, { reads: true }));
    expect(screen.getByText(/isn't letting budgetAF save/)).toBeTruthy();
  });

  it('says when a change could not be saved', () => {
    const { storage } = show([budgetOf([rent()])]);
    storage.fail.writes = true;
    click('Pause Rent');
    expect(screen.getByRole('alert').textContent).toContain("couldn't be saved");
  });
});

describe('unsaved changes', () => {
  const question = () => screen.queryByRole('dialog', { name: 'Discard your changes?' });

  it('asks before closing, and keeps everything if you go on', () => {
    show([budgetOf([rent()])]);
    click('Edit Rent');
    type('Amount ($)', '1900');
    click('Close');
    expect(question()).toBeTruthy();
    click('Keep editing');
    expect(question()).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>('Amount ($)').value).toBe('1900');
    click('Save changes');
    expect(question()).toBeNull();
    expect(total('spending')).toBe('$1,900');
  });

  it('closes right away when nothing changed, or it was changed back', () => {
    show([budgetOf([rent()])]);
    click('Edit Rent');
    type('Name (optional)', 'Flat');
    type('Name (optional)', 'Rent');
    click('Close');
    expect(question()).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks on Escape, on reload, and when the browser closes the dialog anyway', () => {
    show([budgetOf([])]);
    const leave = () => !dispatchEvent(new Event('beforeunload', { cancelable: true }));
    click('New budget');
    const dialog = screen.getByRole('dialog', { name: 'New budget' });
    expect(fireEvent(dialog, new Event('cancel', { cancelable: true }))).toBe(true);
    expect(leave()).toBe(false);
    type('Budget name', 'Trip');
    expect(leave()).toBe(true);
    expect(fireEvent(dialog, new Event('cancel', { cancelable: true }))).toBe(false);
    click('Keep editing');
    dialog.removeAttribute('open');
    fireEvent(dialog, new Event('close'));
    expect(dialog.hasAttribute('open')).toBe(true);
    click('Discard');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(leave()).toBe(false);
  });

  it('answers the Escape key itself, once per press', () => {
    show([budgetOf([])]);
    const press = (dialog: HTMLElement | null, extra: object = {}) =>
      fireEvent.keyDown(dialog ?? document.body, { key: 'Escape', ...extra });
    click('New budget');
    const form = screen.getByRole('dialog');
    press(form, { key: 'a' });
    press(form, { isComposing: true });
    expect(screen.getByRole('dialog')).toBeTruthy();
    type('Budget name', 'Trip');
    press(form);
    press(question(), { repeat: true });
    expect(question()).toBeTruthy();
    press(question());
    expect(question()).toBeNull();
    type('Budget name', '');
    press(form);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closes a form when its budget is deleted in another tab', () => {
    const trip = budgetOf([], { id: 'trip', name: 'Trip' });
    const { store } = show([budgetOf([]), trip]);
    click('Add expense');
    type('Amount ($)', '5');
    act(() => store.adoptSaved(JSON.stringify(savedWith(trip))));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Trip' })).toBeTruthy();
  });
});

describe('keeping data safe', () => {
  function downloads() {
    const blobs: Blob[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: (blob: Blob) => `blob:${blobs.push(blob)}`,
        revokeObjectURL: () => {},
      }),
    );
    return blobs;
  }

  it('says when another version saved, and stops saving', () => {
    const { store } = show([budgetOf([rent()])]);
    act(() => store.adoptSaved(JSON.stringify({ ...savedWith(budgetOf([])), version: 2 })));
    expect(screen.getByRole('alert').textContent).toContain('stopped saving');
    // jsdom can't reload; that the page does is tested in the browser.
    click('Reload');
  });

  it('hands over data it could not read, right away and later', () => {
    const blobs = downloads();
    const { storage } = show([], '{broken');
    click('Download the old data');
    expect(blobs[0]?.size).toBe('{broken'.length);
    cleanup();
    show([], undefined, storage);
    expect(screen.queryByText(/couldn't be read, so/)).toBeNull();
    click(/Import it$/);
    click('Download the old data');
    expect(blobs).toHaveLength(2);
    cleanup();
    storage.data.set('budgetaf:unreadable:2020-01-01', '{older');
    show([], undefined, storage);
    click(/Import it$/);
    click('Download the old data (1 of 2)');
    expect(blobs[2]?.size).toBe('{older'.length);
  });

  it('reminds to back up', () => {
    const blobs = downloads();
    const data = { [STORAGE_KEY]: JSON.stringify(savedWith(budgetOf([rent()]))) };
    const since = { 'budgetaf:changed-since': '2026-10-01' };
    show([], undefined, memoryStorage({ ...data, ...since }));
    click('Remind me later');
    expect(screen.queryByText(/since your last backup/)).toBeNull();
    cleanup();
    show([], undefined, memoryStorage({ ...data, ...since }));
    click('Back up now');
    expect(blobs).toHaveLength(1);
    expect(screen.queryByText(/since your last backup/)).toBeNull();
  });

  it('offers a backup if the app itself fails', () => {
    const blobs = downloads();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = createStore({ storage: memoryStorage(), now: () => NOW });
    const Broken = () => {
      throw new Error('bug');
    };
    render(
      <ErrorScreen store={store}>
        <Broken />
      </ErrorScreen>,
    );
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    click('Back up everything');
    expect(blobs).toHaveLength(1);
    click('Reload');
  });
});

describe('dialogs', () => {
  it('use the native modal when the browser has it', () => {
    const proto = HTMLDialogElement.prototype;
    const original = { showModal: proto.showModal, close: proto.close };
    const showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    const close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });
    Object.assign(proto, { showModal, close });
    try {
      show([budgetOf([])]);
      click('New budget');
      expect(showModal).toHaveBeenCalledTimes(1);
      click('Close');
      expect(close).toHaveBeenCalledTimes(1);
    } finally {
      Object.assign(proto, original);
    }
  });

  it('still open and close without it', () => {
    const proto = HTMLDialogElement.prototype;
    const original = { showModal: proto.showModal, close: proto.close };
    Object.assign(proto, { showModal: undefined, close: undefined });
    try {
      show([budgetOf([])]);
      click('New budget');
      expect(screen.getByRole('dialog', { name: 'New budget' })).toBeTruthy();
      click('Close');
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally {
      Object.assign(proto, original);
    }
  });
});

describe('theme', () => {
  it('cycles the theme and remembers it', () => {
    show();
    const toggle = button(/^Theme: System/);
    fireEvent.click(toggle);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('budgetaf:theme')).toBe('light');
    fireEvent.click(toggle);
    expect(document.documentElement.dataset.theme).toBe('dark');
    fireEvent.click(toggle);
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem('budgetaf:theme')).toBeNull();
  });

  it('starts from the saved theme', () => {
    localStorage.setItem('budgetaf:theme', 'dark');
    show();
    expect(button(/^Theme: Dark/)).toBeTruthy();
  });

  it('still switches when storage is blocked', () => {
    const blocked = () => {
      throw new Error('SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
    show();
    click(/^Theme: System/);
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});

describe('savings', () => {
  it('counts as money kept, and an expense can be moved there', () => {
    show([budgetOf([pay, rent()])]);
    click('Add savings');
    choose('Category', 'new-saved');
    type('New category name', 'House fund');
    type('Amount ($)', '500');
    click('Add');
    expect([total('spending'), total('saved'), total('left')]).toEqual([
      '$1,800',
      '$500',
      '$2,033',
    ]);
    expect(screen.getByText(/You save 12% of your income/)).toBeTruthy();
    click('Edit Rent');
    choose('Category', 'investments');
    click('Save changes');
    expect([total('spending'), total('saved'), total('left')]).toEqual(['$0', '$2,300', '$2,033']);
  });
});

describe('paycheck details', () => {
  it('adds retirement and a match without changing what is left', () => {
    show([budgetOf([pay, rent()])]);
    click('Edit Pay');
    type(/Goes to retirement/, '300');
    type('Employer match ($)', '150');
    click('Save changes');
    expect(total('left')).toBe('$2,533');
    expect(total('income')).toBe('$5,308');
    expect(total('saved')).toBe('$975');
    expect(screen.getByText(/\$300.00 taken out before payday and \$150.00 employer/)).toBeTruthy();
    expect(screen.getByText(/You save 18% .*\(13% without the employer match\)/)).toBeTruthy();
  });

  it('takes a full paycheck, and switches to take-home pay and back', () => {
    show([budgetOf([])]);
    click('Add full paycheck');
    choose('How often', 'month1');
    type('Gross pay ($)', '4000');
    type('Medicare', 'x');
    click('Add');
    expect(document.activeElement).toBe(screen.getByLabelText('Medicare'));
    expect(screen.getByTestId('take-home').textContent).toBe('…');
    expect(screen.getByTestId('pay-tax').textContent).toBe('…');
    type('Medicare', '');
    type('Federal income tax', '600');
    type('Health insurance', '100');
    click('Add an after-tax deduction');
    type('Name of line 16', 'Parking');
    type('Amount of Parking ($)', '50');
    choose('Type of Parking', 'retirement-post');
    click('Add a tax');
    type('Name of line 17', 'City');
    type('Amount of City ($)', '9');
    expect(screen.getByTestId('pay-tax').textContent).toBe('−$609.00 15%');
    click('Remove City');
    expect(screen.getByTestId('take-home').textContent).toBe('$3,250.00');
    click('Enter only take-home pay instead');
    expect(document.activeElement).toBe(screen.getByLabelText('Take-home amount ($)'));
    expect(screen.getByText(/drops the full paycheck/)).toBeTruthy();
    click('Enter the full paycheck instead');
    expect(document.activeElement).toBe(screen.getByLabelText('Gross pay ($)'));
    click('Add');
    expect([total('income'), total('taxes'), total('spending'), total('saved')]).toEqual([
      '$4,000',
      '$600',
      '$100',
      '$50',
    ]);
    expect(total('left')).toBe('$3,250');
    click('Edit Paycheck');
    expect((screen.getByLabelText('Federal income tax') as HTMLInputElement).value).toBe('600.00');
    expect((screen.getByLabelText('Name of line 16') as HTMLInputElement).value).toBe('Parking');
  });
});

describe('charts', () => {
  const small = (n: number) =>
    rent({
      id: `s${n}`,
      name: `Small ${n}`,
      schedule: { type: 'every', unit: 'month', interval: 1, start: '2026-11-01', amount: 100 },
    });
  const slice = (name: string) => {
    const found = document.querySelector(`[data-slice="${name}"]`);
    if (!found) throw new Error(`No slice ${name}`);
    return found;
  };

  it('says so when there is nothing to draw, or no spending', () => {
    const { store } = show([budgetOf([])]);
    fireEvent.click(screen.getByLabelText('Charts'));
    expect(screen.getByText(/Nothing to draw yet/)).toBeTruthy();
    act(() => store.saveItem('home', pay));
    expect(screen.queryByRole('region', { name: 'Pie chart' })).toBeNull();
    expect(screen.getByRole('row', { name: /Left over Out \$4,333 100%/ })).toBeTruthy();
  });

  it('opens a category, edits an item there, and goes back', () => {
    show([budgetOf([pay, rent(), small(1), small(2)])]);
    fireEvent.click(screen.getByLabelText('Charts'));
    click(/Show Housing/);
    expect(document.activeElement).toBe(button('Back to all categories'));
    fireEvent.click(slice('2 smaller ones'));
    expect(document.activeElement).toBe(button(/Edit Small 1/));
    fireEvent.click(slice('Rent'));
    type('Amount ($)', '1000');
    click('Save changes');
    expect(button(/Edit Rent/).textContent).toContain('$1,000');
    click('Back to all categories');
    expect(document.activeElement).toBe(button(/Show Housing/));
    fireEvent.click(slice('Housing'));
    expect(button(/Edit Rent/)).toBeTruthy();
  });

  it('shows the numbers of the slice pointed at', () => {
    show([budgetOf([rent(), rent({ id: 'f', categoryId: 'groceries' })])]);
    fireEvent.click(screen.getByLabelText('Charts'));
    const center = () => document.querySelector('.pie-center')?.textContent;
    expect(center()).toBe('Per month$3,600');
    for (const [on, off] of [
      [() => fireEvent.mouseEnter(slice('Housing')), () => fireEvent.mouseLeave(slice('Housing'))],
      [
        () => fireEvent.mouseEnter(button(/Show Housing/)),
        () => fireEvent.mouseLeave(button(/Show Housing/)),
      ],
      [() => fireEvent.focus(button(/Show Housing/)), () => fireEvent.blur(button(/Show Housing/))],
    ] as const) {
      on();
      expect(center()).toBe('Housing$1,80050%');
      off();
      expect(center()).toBe('Per month$3,600');
    }
  });

  it('opens a category from the flow chart, and shows a shortfall', () => {
    show([budgetOf([rent()])]);
    fireEvent.click(screen.getByLabelText('Charts'));
    expect(screen.getByRole('row', { name: /Short by In \$1,800/ })).toBeTruthy();
    const band = (name: string) => document.querySelector(`[data-band="${name}"]`) as Element;
    fireEvent.click(band('Short by'));
    expect(button(/Show Housing/)).toBeTruthy();
    fireEvent.click(band('Housing'));
    expect(button(/Edit Rent/)).toBeTruthy();
  });
});

describe('actually due', () => {
  const due = () => fireEvent.click(screen.getByLabelText('Actually due'));
  const dates = () => screen.getByTestId('due-dates').textContent;

  it('counts real dates, and says when that differs from the average', () => {
    const trip = rent({
      id: 't',
      name: 'Flight',
      schedule: { type: 'once', date: '2026-12-20', amount: 40000 },
    });
    const old = rent({ id: 'o', name: 'Old', paused: true });
    show([budgetOf([pay, rent(), trip, old])]);
    due();
    expect(dates()).toBe('Nov 1, 2026 to Nov 30, 2026');
    expect([total('income'), total('spending'), total('left')]).toEqual([
      '$4,000',
      '$1,800',
      '$2,200',
    ]);
    expect(screen.getByText(/An average month leaves \$2,533/)).toBeTruthy();
    expect(screen.getByText('Due Nov 6, 2026; Nov 20, 2026')).toBeTruthy();
    expect(within(screen.getByTestId('item-Flight')).getByText('Nothing due')).toBeTruthy();
    expect(within(screen.getByTestId('item-Old')).getByText('Paused')).toBeTruthy();
    expect((button('Earlier') as HTMLButtonElement).disabled).toBe(true);
    click('Later');
    expect(dates()).toBe('Dec 1, 2026 to Dec 31, 2026');
    expect(total('spending')).toBe('$2,200');
    fireEvent.click(screen.getByLabelText('All dates'));
    expect(total('income')).toBe('$52,000');
    expect(screen.getByText(/and 23 more/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Average'));
    expect(total('left')).toBe('$2,533');
  });

  it('counts only from today on, or explains why nothing counts', () => {
    const scope = { length: 'month', start: '2026-11-01', include: 'future' } as const;
    show([budgetOf([pay, rent()], { scope })]);
    expect(screen.getByText(/Counting Nov 8, 2026 to Nov 30, 2026 \(from today on\)/)).toBeTruthy();
    due();
    expect([total('income'), total('spending')]).toEqual(['$2,000', '$0']);
    expect(screen.queryByText(/An average month/)).toBeNull();
    click('Edit budget');
    choose('Count', 'past');
    click('Save changes');
    expect(screen.getByText(/\(before today\)/)).toBeTruthy();
    expect([total('income'), total('spending')]).toEqual(['$2,000', '$1,800']);
    click('Edit budget');
    choose('Starts', 'next');
    click('Save changes');
    expect(screen.getByText(/Nothing counts right now/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Charts'));
    expect(screen.getByText('Nothing is due in these dates.')).toBeTruthy();
  });

  it('compares with an average that is short', () => {
    show([budgetOf([rent({ schedule: { ...rent().schedule, interval: 2 } as never })])]);
    due();
    expect(screen.getByText(/An average month is short by \$900/)).toBeTruthy();
  });
});

describe('budget dates', () => {
  it('creates a budget for several years, or for chosen dates', () => {
    show([budgetOf([])]);
    click('New budget');
    type('Budget name', 'Plan');
    choose('Covers', 'multiYear');
    choose('How many years', '3');
    click('Create budget');
    expect(screen.getByText('Nov 1, 2026 to Oct 31, 2029')).toBeTruthy();
    click('Edit budget');
    choose('Covers', 'custom');
    type('First date', '2026-12-01');
    type('Last date', '2026-11-01');
    click('Save changes');
    expect(document.activeElement).toBe(screen.getByLabelText('Last date'));
    type('Last date', '2026-12-01');
    click('Save changes');
    expect(screen.getByText('Dec 1, 2026')).toBeTruthy();
  });
});

it('changes an amount from a date', () => {
  show([budgetOf([rent()])]);
  click('Edit Rent');
  click('Add a change');
  click('Add a change');
  type('Date of change 1', '2026-11-01');
  type('Amount after change 1 ($)', '2000');
  click('Remove change 2');
  click('Save changes');
  expect(screen.getByText('Pick a date after the first date.')).toBeTruthy();
  type('Date of change 1', '2026-12-01');
  click('Save changes');
  expect(screen.getByText('$2,000.00 from Dec 1, 2026')).toBeTruthy();
  expect(total('spending')).toBe('$1,800');
  fireEvent.click(screen.getByLabelText('Actually due'));
  click('Later');
  expect(total('spending')).toBe('$2,000');
});

it('can count take-home pay only, in the totals and the charts', () => {
  const paycheck = {
    deductions: [
      { name: 'Federal income tax', type: 'tax' as const, amount: 50000 },
      { name: 'Health insurance', type: 'insurance-pre' as const, amount: 10000 },
    ],
    match: 10000,
  };
  show([budgetOf([{ ...pay, paycheck }, rent(), rent({ id: 's', categoryId: 'savings' })])]);
  fireEvent.click(screen.getByLabelText('Charts'));
  const include = 'Include paycheck deductions and employer match';
  expect(screen.getByRole('row', { name: /Take-home pay Reaches you \$4,333/ })).toBeTruthy();
  expect(button(/Show Taxes/)).toBeTruthy();
  const left = total('left');
  fireEvent.click(screen.getByLabelText(include));
  expect([total('income'), total('left')]).toEqual(['$4,333', left]);
  expect(screen.queryByTestId('total-taxes')).toBeNull();
  expect(screen.getByText(/of your take-home pay/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Show (Taxes|Insurance|Investments)/ })).toBeNull();
  expect(screen.queryByRole('row', { name: /Take-home pay/ })).toBeNull();
  fireEvent.click(screen.getByLabelText(include));
  expect(button(/Show Insurance/)).toBeTruthy();
});

describe('payment plans', () => {
  const payments = () =>
    [1, 2, 3, 4].map((n) => screen.queryByTestId(`payment-${n}`)?.textContent ?? null);

  it('insurance starts as a 6-month policy in 4 payments', () => {
    show([budgetOf([])]);
    click('Add expense');
    choose('Category', 'insurance');
    expect(payments()).toEqual(['…', '…', '…', '…']);
    type('Price for the whole term ($)', '500.01');
    expect(payments()).toEqual(['$125.01', '$125.00', '$125.00', '$125.00']);
    type('Fee per installment, if any ($)', '5');
    expect(payments()).toEqual(['$125.01', '$130.00', '$130.00', '$130.00']);
    fireEvent.click(screen.getByLabelText('The first payment has the fee too'));
    expect(screen.getByTestId('term-total').textContent).toBe('$520.01');
    fireEvent.click(screen.getByLabelText('Renews automatically'));
    click('Add');
    expect(
      screen.getByText('$500.01 for 6 months, in 4 payments, plus $20.00 in fees'),
    ).toBeTruthy();
    expect(total('spending')).toBe('$87');
  });

  it('takes amounts of your own, which must add up', () => {
    show([budgetOf([])]);
    click('Add expense');
    choose('Category', 'insurance');
    type('Price for the whole term ($)', '600');
    choose('The price covers', '12');
    choose('Paid in', 'custom');
    click('Remove payment 4');
    click('Add');
    expect(screen.getByText(/The payments add up to \$450.00, not \$600.00/)).toBeTruthy();
    click('Add a payment');
    click('Add');
    expect(document.activeElement).toBe(screen.getByLabelText('Date of payment 4'));
    type('Date of payment 4', '2027-06-08');
    type('Amount of payment 4 ($)', '150');
    click('Add');
    expect(screen.getByText('$600.00 every 12 months, in 4 payments')).toBeTruthy();
    expect(total('spending')).toBe('$50');
  });

  it('is only offered for expenses', () => {
    show([budgetOf([])]);
    click('Add income');
    expect(screen.queryByRole('option', { name: 'Payment plan…' })).toBeNull();
  });
});

it('deleting an empty budget asks too', () => {
  show([budgetOf([])]);
  click('Delete budget');
  expect(screen.getByText(/This removes the budget\. You can undo it/)).toBeTruthy();
});
