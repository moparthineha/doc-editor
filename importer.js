// Turns an uploaded .txt or .md file into the editor's HTML.
// All text is escaped first, so the only tags in the output are ones generated here.

const MAX_IMPORT_BYTES = 1024 * 1024; // 1 MB
const SUPPORTED = ['.txt', '.md'];

const escapeHtml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// **bold**, *italic* / _italic_ (applied after escaping)
const inline = (s) =>
  escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>')
    .replace(/(^|\W)_(?!\s)(.+?)_(?=\W|$)/g, '$1<i>$2</i>');

function markdownToHtml(md) {
  const out = [];
  let para = [];
  let list = null; // { tag: 'ul' | 'ol', items: [] }

  const flushPara = () => { if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`); para = []; };
  const flushList = () => { if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`); list = null; };

  for (const raw of md.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    let m;
    if (!line.trim()) { flushPara(); flushList(); continue; }
    if ((m = line.match(/^(#{1,3})\s+(.*)$/))) {
      flushPara(); flushList();
      const level = m[1].length;
      out.push(`<h${level}>${inline(m[2])}</h${level}>`);
    } else if ((m = line.match(/^\s*[-*+]\s+(.*)$/)) || (m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
      const tag = /^\s*\d/.test(line) ? 'ol' : 'ul';
      flushPara();
      if (list && list.tag !== tag) flushList();
      if (!list) list = { tag, items: [] };
      list.items.push(m[1]);
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara(); flushList();
  return out.join('');
}

function textToHtml(text) {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .filter((p) => p.trim())
    .map((p) => `<p>${p.split('\n').map(escapeHtml).join('<br>')}</p>`)
    .join('');
}

/** Validates an import and returns { title, html }, or throws an Error with a user-facing message. */
function importFile(filename, text) {
  if (typeof filename !== 'string' || typeof text !== 'string') throw new Error('filename and text are required');
  const ext = (filename.match(/\.[^.]+$/) || [''])[0].toLowerCase();
  if (!SUPPORTED.includes(ext)) throw new Error(`Unsupported file type "${ext || 'none'}". Supported: ${SUPPORTED.join(', ')}`);
  if (Buffer.byteLength(text, 'utf8') > MAX_IMPORT_BYTES) throw new Error('File is larger than 1 MB');
  if (!text.trim()) throw new Error('File is empty');

  const title = filename.replace(/\.[^.]+$/, '').trim().slice(0, 200) || 'Imported document';
  return { title, html: ext === '.md' ? markdownToHtml(text) : textToHtml(text) };
}

module.exports = { importFile, markdownToHtml, textToHtml, MAX_IMPORT_BYTES, SUPPORTED };
