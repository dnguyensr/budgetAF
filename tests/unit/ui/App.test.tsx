// SPDX-License-Identifier: GPL-3.0-or-later
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../../src/ui/App';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe('app shell', () => {
  it('shows the name and links to the license notices', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('budgetAF');
    expect(screen.getByRole('link', { name: 'Third-party notices' }).getAttribute('href')).toBe(
      `${import.meta.env.BASE_URL}third-party-licenses.txt`,
    );
  });
});

describe('theme', () => {
  it('cycles the theme and remembers it', () => {
    render(<App />);
    const button = screen.getByRole('button', { name: /^Theme: System/ });
    fireEvent.click(button);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('budgetaf:theme')).toBe('light');
    fireEvent.click(button);
    expect(document.documentElement.dataset.theme).toBe('dark');
    fireEvent.click(button);
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem('budgetaf:theme')).toBeNull();
  });

  it('starts from the saved theme', () => {
    localStorage.setItem('budgetaf:theme', 'dark');
    render(<App />);
    expect(screen.getByRole('button', { name: /^Theme: Dark/ })).toBeTruthy();
  });

  it('still switches when storage is blocked', () => {
    const blocked = () => {
      throw new Error('SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^Theme: System/ }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
