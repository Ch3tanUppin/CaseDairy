import JSZip from 'jszip';

import { artworkSize, disclaimer, escapeMarkup as xml, type Artwork, type RenderDocument } from './model';

const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const packageRelationships = 'http://schemas.openxmlformats.org/package/2006/relationships';
const drawingNamespaces = 'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const namespaces = `xmlns:w="${word}" xmlns:r="${office}" ${drawingNamespaces}`;

function rels(entries: [string, string, string][]) {
  return `${declaration}<Relationships xmlns="${packageRelationships}">${entries.map(([id, type, target]) =>
    `<Relationship Id="${id}" Type="${office}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
}

function paragraph(text: string, style = '') {
  return `<w:p>${style ? `<w:pPr>${style}</w:pPr>` : ''}<w:r>${text.split(/\r\n?|\n/).map(
    (line) => `<w:t xml:space="preserve">${xml(line)}</w:t>`).join('<w:br/>')}</w:r></w:p>`;
}
const styleOf = (style: string) => `<w:pStyle w:val="${style}"/>`;
const center = '<w:jc w:val="center"/>';
const numbering = '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>';

function drawing(image: Artwork, id: number, relationship: string, name: string, align: string, maxWidth: number, maxHeight: number) {
  const { width, height } = artworkSize(image, maxWidth, maxHeight);
  const extent = `cx="${width * 9525}" cy="${height * 9525}"`;
  return `<w:p><w:pPr><w:jc w:val="${align}"/></w:pPr><w:r><w:drawing><wp:inline>
<wp:extent ${extent}/><wp:docPr id="${id}" name="${name}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>
<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>
<pic:nvPicPr><pic:cNvPr id="${id}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr>
<pic:blipFill><a:blip r:embed="${relationship}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${extent}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

export async function exportDocx(document: RenderDocument): Promise<Uint8Array> {
  const { content, header, signature, font, size, footer } = document;
  const zip = new JSZip();
  const contentTypes = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
  const parts = [
    ['document', 'document.main'], ['header1', 'header'], ['footer1', 'footer'],
    ['styles', 'styles'], ['numbering', 'numbering'],
  ];
  zip.file('[Content_Types].xml', `${declaration}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>
${parts.map(([path, type]) => `<Override PartName="/word/${path}.xml" ContentType="${contentTypes}.${type}+xml"/>`).join('')}
</Types>`);
  zip.file('_rels/.rels', rels([['rId1', 'officeDocument', 'word/document.xml']]));
  const documentRels: [string, string, string][] = [
    ['rIdHeader', 'header', 'header1.xml'], ['rIdFooter', 'footer', 'footer1.xml'],
    ['rIdStyles', 'styles', 'styles.xml'], ['rIdNumbering', 'numbering', 'numbering.xml'],
  ];
  if (header.logo) {
    zip.file('word/media/logo.png', header.logo.data);
    zip.file('word/_rels/header1.xml.rels', rels([['rIdLogo', 'image', 'media/logo.png']]));
  }
  if (signature) {
    zip.file('word/media/signature.png', signature.data);
    documentRels.push(['rIdSignature', 'image', 'media/signature.png']);
  }
  zip.file('word/_rels/document.xml.rels', rels(documentRels));
  const headingStyles = [
    ['CourtTitle', 'Court title', 1.2], ['Heading2', 'Heading 2', 1.08], ['Letterhead', 'Letterhead', 1.3],
  ] as const;
  zip.file('word/styles.xml', `${declaration}<w:styles xmlns:w="${word}">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${xml(font)}" w:hAnsi="${xml(font)}" w:cs="${xml(font)}" w:eastAsia="${xml(font)}"/>
<w:sz w:val="${size * 2}"/><w:szCs w:val="${size * 2}"/></w:rPr></w:rPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="130" w:line="276" w:lineRule="auto"/></w:pPr></w:style>
${headingStyles.map(([id, label, scale]) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${label}"/>
<w:basedOn w:val="Normal"/><w:pPr><w:keepNext/></w:pPr><w:rPr><w:b/><w:sz w:val="${Math.round(size * 2 * scale)}"/></w:rPr></w:style>`).join('')}
<w:style w:type="paragraph" w:styleId="Small"><w:name w:val="Small"/><w:basedOn w:val="Normal"/><w:rPr><w:sz w:val="${Math.round(size * 1.7)}"/></w:rPr></w:style>
</w:styles>`);
  zip.file('word/numbering.xml', `${declaration}<w:numbering xmlns:w="${word}">
<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/>
<w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/>
<w:pPr><w:tabs><w:tab w:val="num" w:pos="440"/></w:tabs><w:ind w:left="440" w:hanging="440"/></w:pPr>
</w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`);
  const align = `<w:jc w:val="${header.alignment}"/>`;
  zip.file('word/header1.xml', `${declaration}<w:hdr ${namespaces}>
${header.logo ? drawing(header.logo, 1, 'rIdLogo', 'Letterhead logo', header.logoAlignment, 138, 75) : ''}
${header.name ? paragraph(header.name, styleOf('Letterhead') + align) : ''}
${paragraph(header.details, styleOf('Small') + align)}
</w:hdr>`);
  zip.file('word/footer1.xml', `${declaration}<w:ftr xmlns:w="${word}">
${footer ? paragraph(footer, styleOf('Small')) : ''}${paragraph(disclaimer, styleOf('Small'))}</w:ftr>`);
  const body = [
    content.courtTitle && paragraph(content.courtTitle, styleOf('CourtTitle') + center),
    content.causeTitle && paragraph(content.causeTitle, center),
    ...content.blocks.map(({ kind, text }) => paragraph(text, kind === 'heading' ? styleOf('Heading2') : kind === 'clause' ? numbering : '')),
    signature && drawing(signature, 2, 'rIdSignature', 'Advocate signature', 'left', 145, 65),
    content.signature && paragraph(content.signature),
  ].filter(Boolean).join('');
  const topMargin = header.logo ? 2700 : header.name || header.details ? 2020 : 970;
  zip.file('word/document.xml', `${declaration}<w:document ${namespaces}><w:body>${body}
<w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/><w:footerReference w:type="default" r:id="rIdFooter"/>
<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${topMargin}" w:right="1077" w:bottom="1200" w:left="1077" w:header="480" w:footer="430" w:gutter="0"/>
</w:sectPr></w:body></w:document>`);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

