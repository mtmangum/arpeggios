import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from '../src/App';

describe('App', () => {
  it('always renders the fretboard summary line, so switching positions cannot shift the layout', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('shape-summary');
    expect(html).toContain('Every position shown');
    expect(html).toContain('Play uses frets 1–4');
    expect(html).toContain('click a fret to start a box');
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

describe('footer', () => {
  it('links to the source repository, opening in a new tab', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain(
      '<a href="https://github.com/mtmangum/arpeggios" target="_blank" rel="noreferrer">Source on GitHub<span class="sr-only"> (opens in a new tab)</span></a>',
    );
  });
});
