import { artworkSize, disclaimer, escapeMarkup, type Artwork, type RenderDocument } from './model';

function imageTag(image: Artwork, width: number, height: number, label: string) {
  const size = artworkSize(image, width, height);
  return `<img alt="${label}" src="data:image/png;base64,${image.base64}" width="${size.width}" height="${size.height}">`;
}

export function renderHtml(document: RenderDocument) {
  const { title, content, header, signature, footer, font, size } = document;
  let number = 0;
  const blocks = content.blocks.map((block) => {
    const text = escapeMarkup(block.text);
    if (block.kind === 'heading') return `<h2>${text}</h2>`;
    if (block.kind === 'clause') return `<p class="clause"><span>${++number}.</span> ${text}</p>`;
    return `<p>${text}</p>`;
  }).join('');
  const family = font === 'Arial' ? 'sans-serif' : font === 'Courier New' ? 'monospace' : 'serif';
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeMarkup(title)}</title>
<style>
@page { size: A4; margin: 17mm 19mm; }
* { box-sizing: border-box; }
body { color: #161616; background: #fff; font-family: '${font}', ${family}; font-size: ${size}pt; line-height: 1.42; margin: 0; overflow-wrap: anywhere; }
table { width: 100%; border-collapse: collapse; }
td { padding: 0; vertical-align: top; }
thead { display: table-header-group; } tfoot { display: table-footer-group; }
.letterhead { border-bottom: 1px solid #777; padding-bottom: 9pt; margin-bottom: 12pt; }
.letterhead strong { font-size: 1.3em; }
.details, .cause, p, h1, h2, footer { white-space: pre-wrap; }
.details, footer { font-size: .85em; }
h1 { font-size: 1.2em; } h1, .cause { text-align: center; }
h1, h2 { break-after: avoid; margin: 0 0 8pt; }
h2 { font-size: 1.08em; margin-top: 10pt; }
p, .cause { margin: 0 0 8pt; orphans: 2; widows: 2; }
.clause { padding-left: 22pt; text-indent: -22pt; }
.clause span { display: inline-block; text-indent: 0; min-width: 22pt; }
.signature { margin-top: 14pt; break-inside: avoid; }
footer { margin-top: 13pt; padding-top: 6pt; border-top: 1px solid #aaa; }
@media screen { body { padding: 20px; } }
</style></head><body>
<table role="presentation"><thead><tr><td>
${header.name || header.details || header.logo ? `<header class="letterhead">
${header.logo ? `<div style="text-align:${header.logoAlignment}">${imageTag(header.logo, 138, 75, 'Letterhead logo')}</div>` : ''}
<div style="text-align:${header.alignment}"><strong>${escapeMarkup(header.name)}</strong><div class="details">${escapeMarkup(header.details)}</div></div>
</header>` : ''}
</td></tr></thead>
<tfoot><tr><td><footer>${footer ? `${escapeMarkup(footer)}<br>` : ''}${escapeMarkup(disclaimer)}</footer></td></tr></tfoot>
<tbody><tr><td><main>
${content.courtTitle ? `<h1>${escapeMarkup(content.courtTitle)}</h1>` : ''}
${content.causeTitle ? `<div class="cause">${escapeMarkup(content.causeTitle)}</div>` : ''}
${blocks}
<div class="signature">${signature ? imageTag(signature, 145, 65, 'Advocate signature') : ''}
<p>${escapeMarkup(content.signature)}</p></div>
</main></td></tr></tbody></table></body></html>`;
}

export function exportPdf<T>(document: RenderDocument, print: (options: {
  html: string; width: number; height: number;
}) => Promise<T>): Promise<T> {
  return print({ html: renderHtml(document), width: 595, height: 842 });
}

