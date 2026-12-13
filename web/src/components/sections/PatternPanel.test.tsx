import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { SectionContent } from '@/lib/content';
import { useAppStore } from '@/store/useAppStore';
import { showcasePresets } from '@/lib/presets';
import PatternPanel from './PatternPanel';

// The Live Editor on /pattern. The preview reports why pasted code is not
// running (components/3d/LedMatrixTexture.ts); the panel shows it under the
// editor. The panel is mounted on every tab of the home view, but the editor
// and the flasher script only once the Pattern tab has been opened.

vi.mock('@monaco-editor/react', () => ({
  default: ({ height }: { height?: string | number }) => <textarea aria-label="Code" data-height={height} />,
}));
vi.mock('next/script', () => ({ default: ({ src }: { src: string }) => <span data-script={src} /> }));
vi.mock('@/lib/posthogEvents', () => ({ captureEvent: () => {} }));

const content: SectionContent = { title: 'Pattern', subtitle: '', content: '' };

function setDesktop(desktop: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    media: query,
    matches: desktop && query === '(min-width: 901px)',
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

beforeEach(() => {
  setDesktop(true);
});

afterEach(() => {
  vi.unstubAllGlobals();
  useAppStore.getState().setCustomJsError(null);
  useAppStore.setState({ knobValues: useAppStore.getInitialState().knobValues, activeKnobId: null });
});

describe('PatternPanel', () => {
  it('lets a phone play every preset without loading Monaco', () => {
    setDesktop(false);
    vi.stubGlobal('scrollTo', vi.fn());
    render(<PatternPanel content={content} isActive />);
    expect(screen.queryByRole('textbox')).toBeNull();
    const all = screen.getByRole('button', { name: `All ${showcasePresets.length}` });
    fireEvent.click(all);
    expect(screen.getAllByRole('button', { name: /^Preset \d+:/ })).toHaveLength(showcasePresets.length);
    fireEvent.click(screen.getByRole('button', { name: 'Preset 2: Wave Saw' }));
    expect(all).toHaveAttribute('aria-expanded', 'false');
    expect(all).toHaveFocus();
    expect(useAppStore.getState().customJsCode).toBe(showcasePresets[1].code);
    expect(screen.queryByRole('slider', { name: 'Color' })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();

    const edit = screen.getByRole('button', { name: 'Edit code' });
    fireEvent.click(edit);
    expect(edit).toHaveAttribute('aria-expanded', 'true');
    const editor = screen.getByRole('textbox', { name: 'Code' });
    fireEvent.click(edit);
    expect(edit).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(edit);
    expect(screen.getByRole('textbox', { name: 'Code' })).toBe(editor);
  });

  it('turns the same four knobs as the preview and resets them', () => {
    setDesktop(false);
    render(<PatternPanel content={content} isActive />);
    const tiles = screen.getByRole('slider', { name: 'Tiles' });
    fireEvent.keyDown(tiles, { key: 'End' });
    expect(useAppStore.getState().knobValues.c4).toBe(4.9);
    fireEvent.keyDown(tiles, { key: 'ArrowRight' });
    expect(useAppStore.getState().knobValues.c4).toBe(4.9);
    act(() => useAppStore.getState().setKnobValue('c2', 6));
    expect(screen.getByRole('slider', { name: 'Speed' })).toHaveAttribute('aria-valuenow', '6');
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(useAppStore.getState().knobValues).toEqual(useAppStore.getInitialState().knobValues);
  });

  it('tracks a drag past the edge of the dial and releases on cancel', () => {
    setDesktop(false);
    const { rerender } = render(<PatternPanel content={content} isActive />);
    const color = screen.getByRole('slider', { name: 'Color' });
    fireEvent.pointerDown(color, { pointerId: 2, clientY: 600, button: 0 });
    expect(useAppStore.getState().activeKnobId).toBe('c1');
    fireEvent.pointerMove(color, { pointerId: 2, clientY: 520 });
    expect(useAppStore.getState().knobValues.c1).toBe(0.5);
    fireEvent.pointerMove(color, { pointerId: 2, clientY: 400 });
    expect(useAppStore.getState().knobValues.c1).toBe(0.25);
    fireEvent.pointerCancel(color, { pointerId: 2 });
    expect(useAppStore.getState().activeKnobId).toBeNull();
    fireEvent.pointerDown(color, { pointerId: 3, clientY: 500, button: 0 });
    rerender(<PatternPanel content={content} isActive={false} />);
    expect(useAppStore.getState().activeKnobId).toBeNull();
  });

  it('shows why the code is not running under the editor, and clears it', () => {
    render(<PatternPanel content={content} isActive />);
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();

    act(() => useAppStore.getState().setCustomJsError('missing is not defined\nline 6: const v = missing * 2;'));
    expect(status).toHaveTextContent('missing is not defined line 6: const v = missing * 2;');

    act(() => useAppStore.getState().setCustomJsError(null));
    expect(status).toBeEmptyDOMElement();
  });

  it('leaves the editor and the flasher script out until the tab first opens, then keeps them', () => {
    const flasher = () => document.querySelector('[data-script*="esp-web-tools"]');
    const { rerender } = render(<PatternPanel content={content} isActive={false} />);
    expect(screen.queryByRole('textbox', { name: 'Code' })).toBeNull();
    expect(flasher()).toBeNull();

    rerender(<PatternPanel content={content} isActive />);
    expect(screen.getByRole('textbox', { name: 'Code' })).toBeInTheDocument();
    expect(flasher()).not.toBeNull();

    rerender(<PatternPanel content={content} isActive={false} />);
    expect(screen.getByRole('textbox', { name: 'Code' })).toBeInTheDocument();
    expect(flasher()).not.toBeNull();
  });

  // The height lives in CSS (.editorBox), where the phone rule can shrink it
  // to fit under the pinned 3D preview. A pixel height on the editor itself
  // would win over that rule.
  it('fills one box with the editor, the same box before and after the tab first opens', () => {
    const { container, rerender } = render(<PatternPanel content={content} isActive={false} />);
    const box = container.querySelector('.editorBox');
    expect(box).toBeEmptyDOMElement();

    rerender(<PatternPanel content={content} isActive />);
    const editor = screen.getByRole('textbox', { name: 'Code' });
    expect(editor.parentElement).toBe(box);
    expect(editor).toHaveAttribute('data-height', '100%');
  });

  it('copies a creation prompt with the code in the editor and the step one detent moves Knob 2', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const alert = vi.fn();
    vi.stubGlobal('alert', alert);
    try {
      render(<PatternPanel content={content} isActive />);
      act(() => useAppStore.getState().setCustomJsCode('export function draw(display) {}'));
      screen.getByRole('button', { name: 'Copy creation prompt' }).click();

      const prompt = writeText.mock.calls[0]?.[0] ?? '';
      expect(prompt).toContain('- Knob 2: 0.1 to 10.0, clamps at edges, step 0.206 per detent.');
      expect(prompt).toContain('```javascript\nexport function draw(display) {}\n```');
      await act(async () => {});
      expect(alert).toHaveBeenCalledTimes(1);
      expect(alert.mock.calls[0]?.[0]).toMatch(/^Creation prompt copied to clipboard!/);
    } finally {
      delete (navigator as { clipboard?: unknown }).clipboard;
    }
  });

  // The alert used to go up before the write had finished, so a browser that
  // refused it still said the prompt was copied.
  it('says Copy failed instead of copied when the browser refuses the write', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>(() =>
      Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError')),
    );
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const alert = vi.fn();
    vi.stubGlobal('alert', alert);
    try {
      render(<PatternPanel content={content} isActive />);
      screen.getByRole('button', { name: 'Copy creation prompt' }).click();
      await act(async () => {});

      expect(alert).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Copy failed' })).toBeInTheDocument();
    } finally {
      delete (navigator as { clipboard?: unknown }).clipboard;
    }
  });

  it('says Copy failed on a page with no clipboard at all, and comes back to its label', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const alert = vi.fn();
    vi.stubGlobal('alert', alert);
    try {
      render(<PatternPanel content={content} isActive />);
      screen.getByRole('button', { name: 'Copy creation prompt' }).click();
      await act(async () => {});

      expect(alert).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Copy failed' })).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(1400));
      expect(screen.getByRole('button', { name: 'Copy creation prompt' })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  // The build server bakes a .pfm on its own machine; nothing compiles in the
  // browser. Firmware is a PlatformIO build, which the firmware README puts
  // first.
  it('says where the build server compiles, and sends firmware builds to PlatformIO', () => {
    render(<PatternPanel content={content} isActive />);
    const link = screen.getByRole('link', { name: 'PlatformIO' });
    expect(link).toHaveAttribute(
      'href',
      'https://github.com/engmung/Patternflow/blob/main/firmware/README.md#build-with-platformio-recommended',
    );
    const note = link.closest('p');
    expect(note).toHaveTextContent('compiles your pattern into a module on its own machine');
    expect(note).not.toHaveTextContent('in the browser');
  });

  it('points the hero preview at Origin while the tab is still closed', () => {
    useAppStore.getState().setActivePatternId('patternFlowOriginal');
    useAppStore.getState().setCustomJsCode('');
    render(<PatternPanel content={content} isActive={false} />);
    expect(useAppStore.getState().activePatternId).toBe('custom');
    expect(useAppStore.getState().customJsCode).toBe(showcasePresets.find((p) => p.id === 'origin')?.code);
  });

  // On /pattern the hero's h1 is inert (RightPanel.tsx), so the panel's title
  // is the page's h1 and the two cards after the editor sit under it.
  it('titles the page with an h1 and the next steps with h2s', () => {
    render(<PatternPanel content={content} isActive />);
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Pattern']);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Pattern Lab ↗',
      'Community ↗',
    ]);
  });
});
