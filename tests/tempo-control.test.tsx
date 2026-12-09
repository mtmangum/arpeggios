// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TempoControl, maxTempo, minTempo } from '../src/components/TempoControl';

afterEach(cleanup);

/** Holds the tempo like App does, and records every value the control reports. */
function setup(start = 100) {
  const reported: number[] = [];
  function Harness() {
    const [tempo, setTempo] = useState(start);
    return (
      <>
        <TempoControl
          tempo={tempo}
          onChange={(value) => {
            reported.push(value);
            setTempo(value);
          }}
        />
        <output data-testid="tempo">{tempo}</output>
      </>
    );
  }
  render(<Harness />);
  const input = screen.getByRole('spinbutton', { name: 'Tempo' }) as HTMLInputElement;
  const tempo = () => Number(screen.getByTestId('tempo').textContent);
  const type = (text: string) => fireEvent.change(input, { target: { value: text } });
  return { input, reported, tempo, type };
}

describe('TempoControl', () => {
  it('shows the tempo and is a number field with a numeric keypad', () => {
    const { input } = setup(120);
    expect(input.value).toBe('120');
    expect(input.getAttribute('inputmode')).toBe('numeric');
    expect(input.min).toBe(String(minTempo));
    expect(input.max).toBe(String(maxTempo));
  });

  it('lets a tempo be typed digit by digit without jumping to the limits on the way', () => {
    const { input, tempo, type, reported } = setup(100);
    type('1');
    expect(input.value).toBe('1'); // not snapped to 40
    expect(tempo()).toBe(100);
    type('12');
    expect(input.value).toBe('12');
    expect(tempo()).toBe(100);
    type('120');
    expect(input.value).toBe('120');
    expect(tempo()).toBe(120); // in range: it takes effect straight away
    expect(reported).toEqual([120]);
  });

  it('lets the field be cleared, and puts the old tempo back if nothing is typed', () => {
    const { input, tempo, type, reported } = setup(90);
    type('');
    expect(input.value).toBe('');
    fireEvent.blur(input);
    expect(input.value).toBe('90');
    expect(tempo()).toBe(90);
    expect(reported).toEqual([]);
  });

  it('settles a value outside the range, or a fraction, when you leave the field', () => {
    for (const [typed, settled] of [
      ['450', maxTempo],
      ['5', minTempo],
      ['99.6', 100],
      ['0', minTempo],
    ] as const) {
      cleanup();
      const { input, tempo, type, reported } = setup(150);
      type(typed);
      expect(tempo(), typed).toBe(150); // not applied while typing
      expect(reported, typed).toEqual([]);
      fireEvent.blur(input);
      expect(tempo(), typed).toBe(settled);
      expect(input.value, typed).toBe(String(settled));
    }
  });

  it('applies a live typed tempo only when it is in range', () => {
    const { tempo, type } = setup(100);
    type('45');
    expect(tempo()).toBe(45);
    type('450'); // typed on, now too big: the last good tempo stays until it is settled
    expect(tempo()).toBe(45);
  });

  it('settles on Enter and goes back on Escape', () => {
    const { input, tempo, type } = setup(100);
    type('500');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(tempo()).toBe(maxTempo);
    expect(input.value).toBe(String(maxTempo));
    type('60');
    expect(tempo()).toBe(60);
    type('7');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('60');
    expect(tempo()).toBe(60);
  });

  it('selects the number when focused, so typing replaces it', () => {
    const { input } = setup(100);
    const select = vi.spyOn(input, 'select');
    fireEvent.focus(input);
    expect(select).toHaveBeenCalled();
  });

  it('has Slower and Faster buttons that step by 5 and stop at the ends', () => {
    const { tempo, input } = setup(100);
    const slower = screen.getByRole('button', { name: /^Slower/ }) as HTMLButtonElement;
    const faster = screen.getByRole('button', { name: /^Faster/ }) as HTMLButtonElement;
    fireEvent.click(faster);
    expect(tempo()).toBe(105);
    fireEvent.click(slower);
    fireEvent.click(slower);
    expect(tempo()).toBe(95);
    expect(input.value).toBe('95');
    for (let i = 0; i < 40; i++) fireEvent.click(slower);
    expect(tempo()).toBe(minTempo);
    expect(slower.disabled).toBe(true);
    expect(faster.disabled).toBe(false);
    for (let i = 0; i < 60; i++) fireEvent.click(faster);
    expect(tempo()).toBe(maxTempo);
    expect(faster.disabled).toBe(true);
  });

  it('drops a half-typed value when a button is used', () => {
    const { input, tempo, type } = setup(100);
    type('1');
    fireEvent.click(screen.getByRole('button', { name: /^Faster/ }));
    expect(tempo()).toBe(105);
    expect(input.value).toBe('105');
  });
});
