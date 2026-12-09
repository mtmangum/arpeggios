import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from '../src/App';

describe('App', () => {
  it('always renders the fretboard summary line, so switching positions cannot shift the layout', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('shape-summary');
    expect(html).toContain('Every position of this chord.');
    expect(html).toContain('Pick a fret range or click the neck');
  });
});

describe('brand', () => {
  it('shows the Arpeggio Atlas mark: four notes on four strings, not the borrowed natural sign', () => {
    const html = renderToStaticMarkup(<App />);
    const logo = html.slice(html.indexOf('class="brand-logo"'), html.indexOf('</svg>'));
    expect(logo.match(/<circle/g)).toHaveLength(4);
    expect(logo.match(/<line/g)).toHaveLength(4);
    expect(html).not.toContain('♮');
  });
});
