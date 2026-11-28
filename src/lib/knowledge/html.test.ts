import { describe, expect, it } from 'vitest';
import { htmlToText } from './html';

describe('htmlToText', () => {
  it('returns the page title and readable body text', () => {
    const page = htmlToText(
      '<html><head><title>Salon Lepota</title></head><body><h1>Dobro došli</h1><p>Radimo svakog dana.</p></body></html>',
    );
    expect(page.title).toBe('Salon Lepota');
    expect(page.text).toContain('# Dobro došli');
    expect(page.text).toContain('Radimo svakog dana.');
  });

  it('drops scripts, styles, navigation and footers', () => {
    const page = htmlToText(
      '<body><nav>Početna Kontakt</nav><script>var tajna = 1;</script><style>p{color:red}</style><main><p>Cena je 500 RSD.</p></main><footer>Sva prava zadržana</footer></body>',
    );
    expect(page.text).toBe('Cena je 500 RSD.');
  });

  it('keeps list items and table rows on separate lines', () => {
    const page = htmlToText(
      '<ul><li>Šišanje</li><li>Farbanje</li></ul><table><tr><td>Feniranje</td><td>800 RSD</td></tr></table>',
    );
    expect(page.text).toContain('- Šišanje\n- Farbanje');
    expect(page.text).toContain('Feniranje | 800 RSD');
  });

  it('decodes HTML entities', () => {
    expect(htmlToText('<p>Alfa &amp; Omega &ndash; tim</p>').text).toBe('Alfa & Omega – tim');
  });
});
