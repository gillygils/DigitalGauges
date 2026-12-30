"""Draws the Gilwerks logos as shapes, so they need no font, and puts them in the pages of ../home.
pip install fonttools brotli, then: python make.py <folder with big-shoulders-display-latin-800 and -900-normal.woff2>
A draft: the letters are Big Shoulders Display (SIL Open Font License), leaned 10 degrees."""
import re, sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

here = Path(__file__).parent
fonts = {w: TTFont(Path(sys.argv[1]) / f'big-shoulders-display-latin-{w}-normal.woff2') for w in (800, 900)}

def text(words, weight, size, y, width, stretch=False):
    """Words centered on 320 and exactly `width` wide, by stretching the letters or the space between them."""
    f = fonts[weight]; glyphs, names, k = f.getGlyphSet(), f.getBestCmap(), size / f['head'].unitsPerEm
    adv = [glyphs[names[ord(c)]].width * k for c in words]; natural = sum(adv)
    sx, gap = (width / natural, 0) if stretch else (1, (width - natural) / (len(words) - 1))
    x, pen = 320 - width / 2, SVGPathPen(glyphs, lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
    for c, a in zip(words, adv):
        glyphs[names[ord(c)]].draw(TransformPen(pen, (k * sx, 0, 0, -k, x, y))); x += a * sx + gap
    return pen.getCommands()

def logo(product, marks=False, by=True, hot=None):
    cut, red = '', ''
    if marks:
        for i in [*range(7), *range(16, 23)]:
            big = i in (0, 6, 16, 22); w, top = (8, 180) if big else (5, 200); x = 28 + i * 26.55 - w / 2
            d = f'M{x:.1f} {top}h{w}V232h-{w}Z'; cut += d; red += d if hot and i >= 16 else ''
    parts = [f'<path d="{text("GILWERKS", 900, 186, 153, 616, True)}"/>',
        # The product name and the marks are holes in the plate, so any background shows through.
        f'<path fill-rule="evenodd" d="M12 170H628V232H12Z{cut}{text(product, 800, 56, 220, 212 if marks else 330)}"/>']
    if red: parts.append(f'<path fill="{hot}" d="{red}"/>')
    if by: parts.append(f'<path d="{text("BY GILS CUSTOMS", 800, 34, 275, 320)}"/>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="8 14 672 {264 if by else 220}" fill="currentColor"><g transform="translate(42 0) skewX(-10)">{"".join(parts)}</g></svg>\n'

made = {'gauges': logo('GAUGES', marks=True), 'gauges-redline': logo('GAUGES', marks=True, hot='#e0200f'), 'gauges-small': logo('GAUGES'), 'gauges-tiny': logo('GAUGES', by=False)}
for name, svg in made.items(): (here / f'{name}.svg').write_text(svg)
for page in (here / '../home').glob('*.html'):
    s = page.read_text()
    for name, svg in made.items():
        s = re.sub(rf'(<!--{name}-->).*?(<!--/-->)', lambda m: m[1] + svg.strip().replace('<svg ', f'<svg class="{name}" aria-hidden="true" ', 1).replace(' xmlns="http://www.w3.org/2000/svg"', '') + m[2], s, flags=re.S)
    page.write_text(s)
