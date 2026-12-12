import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import MobileHeader from './MobileHeader';

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    prefetch,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; prefetch?: boolean; children: ReactNode }) => {
    void prefetch;
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  },
}));

const capture = vi.fn();
vi.mock('@/lib/posthogEvents', () => ({
  captureEvent: (...args: unknown[]) => capture(...args),
}));

beforeEach(() => {
  capture.mockClear();
  document.body.style.overflow = '';
});

describe('MobileHeader', () => {
  it('opens the menu drawer, lists the pages, and closes on Escape or Close', () => {
    render(<MobileHeader />);
    const open = screen.getByRole('button', { name: 'Open menu' });
    expect(open).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(open);
    const dialog = screen.getByRole('dialog', { name: 'Site menu' });
    expect(dialog.parentElement).toBe(document.body);
    expect(document.body.style.overflow).toBe('hidden');

    const nav = within(dialog).getByRole('navigation', { name: 'Mobile menu' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/guide',
      '/community',
      '/journal',
      'https://shop.patternflow.work',
      'https://github.com/engmung/Patternflow',
      'https://discord.gg/Vr9QtsxeTk',
      'https://www.instagram.com/patternflow.work/',
      '/contact',
    ]);

    fireEvent.click(dialog);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');

    fireEvent.click(open);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(open);
    fireEvent.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('tracks clicks on the Shop link inside the menu', () => {
    render(<MobileHeader />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const shop = screen.getByRole('link', { name: /Shop/ });
    expect(shop.getAttribute('target')).toBe('_blank');
    expect(shop.getAttribute('rel')).toBe('noopener');
    fireEvent.click(shop);
    expect(capture).toHaveBeenCalledWith('shop_clicked', { surface: 'mobile_menu', destination: 'shop' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
