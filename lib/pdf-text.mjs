export async function extractPdfText(pdfjs, bytes) {
  const loading = pdfjs.getDocument({ data: bytes, isEvalSupported: false, disableFontFace: true, verbosity: 0 });
  try {
    const doc = await loading.promise;
    const lines = [];
    for (let page = 1; page <= Math.min(doc.numPages, 10); page += 1) {
      const content = await (await doc.getPage(page)).getTextContent();
      lines.push(content.items.map((item) => item.str + (item.hasEOL ? '\n' : ' ')).join(''));
    }
    return lines.join('\n');
  } finally {
    await loading.destroy();
  }
}
