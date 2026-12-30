// SPDX-License-Identifier: GPL-3.0-or-later
/** Saves text as a file on this device. Nothing is sent anywhere. */
export function downloadText(name: string, text: string): void {
  const type = name.endsWith('.csv') ? 'text/csv' : 'application/json';
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Not right away: some browsers haven't started reading it yet.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
