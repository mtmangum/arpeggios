import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from '../src/App';

describe('App', () => {
  it('always renders the fretboard summary line, so switching positions cannot shift the layout', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('shape-summary');
    expect(html).toContain('Every position of this chord across the neck.');
    expect(html).toContain('Pick a fret range');
  });
});
