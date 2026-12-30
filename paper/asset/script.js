// Builds the paper: its LaTeX and HTML fragments (content/), contents list and
// references. The appendix's calculators are appendix.js's.

// The sheet's headings as the app's sidebar list, nested and numbered as they are (the
// numbers in the page are CSS counters), with the section being read marked.
function buildTableOfContents() {
  const nav = document.querySelector('.toc');
  const links = new Map(); // heading -> its link
  const lists = [nav.appendChild(document.createElement('ul'))]; // the open list at each depth
  const count = [0, 0, 0];
  let appendices = 0;

  document.querySelectorAll('.sheet :is(h2, h3, h4)[id]').forEach((heading) => {
    const depth = Number(heading.tagName[1]) - 2;
    let number = '';
    if (heading.classList.contains('appendix-heading')) number = `Appendix ${String.fromCharCode(65 + appendices++)}. `;
    else if (heading.id !== 'abstract') {
      count[depth]++;
      count.fill(0, depth + 1);
      number = `${count.slice(0, depth + 1).join('.')}. `;
    }
    if (!lists[depth]) lists[depth] = lists[depth - 1].lastElementChild.appendChild(document.createElement('ul'));
    lists.length = depth + 1;

    const link = document.createElement('a');
    link.className = 'side-nav-page';
    link.href = `#${heading.id}`;
    link.textContent = number + heading.textContent;
    lists[depth].appendChild(document.createElement('li')).appendChild(link);
    links.set(heading, link);
  });

  const markCurrent = () => {
    const current = [...links.keys()].findLast((heading) => heading.getBoundingClientRect().top < innerHeight / 3);
    links.forEach((link, heading) => {
      // Keeps it in view in the sidebar, without moving the page.
      if (heading === current && !link.classList.contains('active')) nav.scrollTop = link.offsetTop - nav.clientHeight / 2;
      link.classList.toggle('active', heading === current);
    });
  };
  addEventListener('scroll', () => requestAnimationFrame(markCurrent), { passive: true });
  markCurrent();
}

// The bottom bar's 📑: opens the list above the bar, at the section being read. With a
// sidebar (wide screens) the list is there, so it shows or hides that instead.
function setupContentsButton() {
  const sidebar = document.getElementById('side-nav');
  const button = document.getElementById('contents-btn');
  const wide = window.matchMedia(SIDE_NAV_WIDE_QUERY);
  button.addEventListener('click', (event) => {
    if (!wide.matches) return;
    event.stopImmediatePropagation();
    document.getElementById('side-nav-toggle').click();
  });
  const setOpen = setupPopup(button, sidebar, () => sidebar.classList.contains('open'), (open) => {
    sidebar.classList.toggle('open', open);
    const list = sidebar.querySelector('.toc');
    const current = list.querySelector('a.active');
    if (open && current) list.scrollTop = current.offsetTop - list.clientHeight / 2;
  });
  sidebar.addEventListener('click', (event) => { if (event.target.closest('a')) setOpen(false); });
}

function renderMarkdownInline(text) {
  return text.replace(/\[([^\]\[]*)\]\(([^)]*)\)/g, (match, label, url) => `<a href="${url}">${label}</a>`);
}

// GitHub-style heading slug: lowercase, spaces to hyphens, strip anything
// that isn't a letter/digit/hyphen. Every heading in this document has
// unique text, so slugs never collide — which is what lets ids be computed
// from the heading text instead of hand-typed in README.md. Add a new
// subsection there and it gets a correct, unique id for free.
function slugifyHeading(text) {
  return text.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-');
}

// Minimal BibTeX reader for the fenced ```bibtex block in README.md's
// References section — that block is the source of truth (a real .bib file
// a reader can paste straight into LaTeX), and the IEEE-formatted citations
// on the page are rendered from it, never hand-typed. Scoped to the fields
// the 13 entries here actually use; not a general BibTeX parser.
function parseBibtex(text) {
  const entries = [];
  const entryRegex = /@(\w+)\s*\{\s*([^,]+),([\s\S]*?)\n\}/g;
  let entryMatch;
  while ((entryMatch = entryRegex.exec(text))) {
    const [, type, key, body] = entryMatch;
    const fields = {};
    // A second pair of braces keeps an organization's name whole in BibTeX.
    const fieldRegex = /(\w+)\s*=\s*\{\{?([^{}]*)\}/g;
    let fieldMatch;
    while ((fieldMatch = fieldRegex.exec(body))) {
      fields[fieldMatch[1]] = fieldMatch[2].replace(/\\&/g, '&').replace(/--/g, '–').trim();
    }
    entries.push({ type: type.toLowerCase(), key, fields });
  }
  return entries;
}

// BibTeX's " and "-separated author list, in IEEE style: "A and B" for two,
// "A, B, and C" up to six, "A et al." beyond. An organization's own name can
// contain one "and" (e.g. "Sciences, Engineering, and Medicine") and is unchanged.
function formatAuthorList(author) {
  const names = author.split(' and ');
  if (names.length > 6) return `${names[0]} <i>et al.</i>`;
  if (names.length <= 2) return author;
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

// Renders one parsed BibTeX entry as an IEEE-style reference string, for the
// entry types this bibliography contains: article, inproceedings, book, techreport and misc (a web page).
function formatIeeeReference(entry, number) {
  const f = entry.fields;
  const author = f.author ? formatAuthorList(f.author) : f.institution;
  const link = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
  const date = [f.month, f.year].filter(Boolean).join(' ');
  const doi = f.doi ? `, doi: ${link(`https://doi.org/${f.doi}`, f.doi)}` : '';
  const online = f.url && !f.doi ? ` [Online]. Available: ${link(f.url, f.url)}` : '';
  const cite = (text) => `[${number}] ${author}, ${text}`;

  if (entry.type === 'article') {
    const where = [f.note, f.volume && `vol. ${f.volume}`, f.number && `no. ${f.number}`, f.pages && `pp. ${f.pages}`];
    return cite(`“${f.title},” ${[`<i>${f.journal}</i>`, ...where, date, f.articleno && `Art. no. ${f.articleno}`].filter(Boolean).join(', ')}${doi}.`);
  }

  if (entry.type === 'inproceedings') {
    return cite(`“${f.title},” in <i>${f.booktitle}</i>, ${f.address}, ${date}, pp. ${f.pages}${doi}.`);
  }

  if (entry.type === 'book') {
    const edition = f.edition ? `, ${f.edition} ed` : '';
    const publisher = f.publisher ? `: ${f.publisher}` : '';
    const pages = f.pages ? `, ${/\D/.test(f.pages) ? 'pp.' : 'p.'} ${f.pages}` : '';
    return cite(`<i>${f.title}</i>${edition}. ${f.address}${publisher}, ${date}${pages}${doi}.${online}`);
  }

  if (entry.type === 'techreport') {
    const report = [f.type, f.number].filter(Boolean).join(' ');
    return cite(`“${f.title},” ${[f.author && f.institution, f.address, report, date, f.pages && `${/\D/.test(f.pages) ? 'pp.' : 'p.'} ${f.pages}`].filter(Boolean).join(', ')}${doi}.${online}`);
  }

  return `[${number}] ${author}. “${f.title}.” ${f.howpublished}. Accessed: ${f.urldate}. [Online]. Available: ${link(f.url, f.url)}`;
}

// Index of the '{' at openIndex's own matching '}', accounting for further
// {}-nesting in between (e.g. a subscript inside a \frac numerator).
function findMatchingBrace(text, openIndex) {
  let depth = 0;
  for (let j = openIndex; j < text.length; j += 1) {
    if (text[j] === '{') depth += 1;
    else if (text[j] === '}') {
      depth -= 1;
      if (depth === 0) return j;
    }
  }
  return text.length - 1;
}

// Minimal LaTeX-flavored math renderer for equation lines: x_{sub} becomes a
// real <sub>, x^{sup} a real <sup>, and \frac{a}{b} a stacked fraction — not
// a general LaTeX engine, just the handful of constructs the equations in
// README.md actually use. \frac is extracted with explicit brace-matching
// rather than a single regex, since its numerator or denominator can itself
// contain a {}-delimited subscript or superscript (e.g. \frac{m_{d}}{...}) —
// a plain [^{}]* group would stop at that inner brace. The _{...}/^{...}
// pass then runs once over the whole result, reaching those nested ones too.
function renderEquationMath(text) {
  let result = '';
  let i = 0;
  while (i < text.length) {
    if (text.startsWith('\\frac{', i)) {
      const numOpen = i + 5;
      const numClose = findMatchingBrace(text, numOpen);
      if (text[numClose + 1] === '{') {
        const denOpen = numClose + 1;
        const denClose = findMatchingBrace(text, denOpen);
        const num = text.slice(numOpen + 1, numClose);
        const den = text.slice(denOpen + 1, denClose);
        result += `<span class="eqn-frac"><span class="eqn-frac-num">${num}</span><span class="eqn-frac-den">${den}</span></span>`;
        i = denClose + 1;
        continue;
      }
    }
    result += text[i];
    i += 1;
  }
  result = result.replace(/_\{([^{}]*)\}/g, (match, sub) => `<sub>${sub}</sub>`);
  result = result.replace(/\^\{([^{}]*)\}/g, (match, sup) => `<sup>${sup}</sup>`);
  return result;
}

// Escapes real LaTeX prose needs but plain web text doesn't: \% \_ \& read
// back as % _ &, and a ~ (LaTeX's non-breaking space) as a plain space.
// Subscript/superscript underscores inside equations are never escaped
// (that's what makes them math-mode operators, not literal characters), so
// this never touches those.
function stripLatexEscapes(text) {
  return text.replace(/\\%/g, '%').replace(/\\_/g, '_').replace(/\\&/g, '&').replace(/~/g, ' ');
}

// Equation-only LaTeX spacing/sizing macros that have no visual equivalent
// this renderer needs — stripped to their plain-text content before the
// \frac/sub/sup pass in renderEquationMath.
function stripEquationMacros(text) {
  return text
    .replace(/\\bar\{m\}/g, 'm̄')
    .replace(/\\quad/g, ' ')
    .replace(/\\text\{([^{}]*)\}/g, '$1')
    .replace(/\\left([[(])/g, '$1')
    .replace(/\\right([\])])/g, '$1')
    .replace(/\\!/g, '')
    .replace(/\\min/g, 'min')
    .replace(/\\max/g, 'max')
    .replace(/\\ln/g, 'ln')
    .replace(/\\log/g, 'log');
}

// Numbers every equation across ALL fetched .tex fragments by combined
// document order, and records that number against its \label{eqn_x} — a
// permanent key, independent of which file or position it's in, that
// \eqref{eqn_x} anywhere in the document (even a different fragment)
// resolves against. Built once by the caller, before any fragment renders,
// same reason citationNumberByKey is built once from the whole references.bib
// rather than per-fragment.
function buildEquationNumberByLabel(texSources) {
  const equationNumberByLabel = {};
  let equationTotal = 0;
  texSources.forEach((texSource) => {
    const lines = texSource.split('\n');
    lines.forEach((rawLine, i) => {
      if (/^\s*\\begin\{equation\}/.test(rawLine)) {
        equationTotal += 1;
        const labelMatch = (lines[i + 1] || '').match(/^\s*\\label\{([\w-]+)\}/);
        if (labelMatch) equationNumberByLabel[labelMatch[1]] = equationTotal;
      }
    });
  });
  return equationNumberByLabel;
}

// Same for figures and tables, each kind numbered on its own in page order, so
// \ref{fig_x} or \ref{tab_x} in any fragment prints the number its caption shows.
let figureNumberByLabel = {};

function buildFigureNumberByLabel(texSources) {
  const byLabel = {};
  ['figure', 'table'].forEach((kind) => {
    let total = 0;
    texSources.forEach((texSource) => {
      texSource.split(`\\begin{${kind}}`).slice(1).forEach((block) => {
        total += 1;
        const label = block.split(`\\end{${kind}}`)[0].match(/\\label\{([\w-]+)\}/);
        if (label) byLabel[label[1]] = total;
      });
    });
  });
  return byLabel;
}

// A small LaTeX-to-HTML converter for "4 Human Metabolic System Model.tex"
// and the other content/*.tex fragments, scoped to exactly the constructs
// they use: \section/\subsection/\subsubsection (id auto-derived via
// slugifyHeading, never typed), blank-line-separated paragraphs, and
// \begin{equation}\label{x}...\end{equation} blocks (consecutive ones
// grouped into one scrollable eqn-scroll, same as the equation-run grouping
// the sheet already used under Markdown). Citation numbers come from
// citationNumberByKey, and equation numbers from equationNumberByLabel —
// both built once by the caller across every fragment, so cross-fragment
// \cite and \eqref resolve the same as within-fragment ones.
function renderReadmeLatex(texSource, citationNumberByKey, equationNumberByLabel) {
  const lines = texSource.split('\n');

  function resolveRefs(text) {
    return stripLatexEscapes(text.replace(/\\bar\{m\}/g, 'm̄'))
      .replace(/\{,\}/g, ',')
      .replace(/\\emph\{([^{}]*)\}/g, '<em>$1</em>')
      .replace(/\$([^$]+)\$/g, (match, math) => renderEquationMath(math))
      .replace(/\\eqref\{([\w-]+)\}/g, (match, label) => {
        const num = equationNumberByLabel[label];
        return num ? `<a href="#${label}">(${num})</a>` : match;
      })
      .replace(/\\ref\{([\w-]+)\}/g, (match, label) => {
        const num = figureNumberByLabel[label];
        return num ? `<a href="#${label}">${num}</a>` : match;
      })
      .replace(/\\cite\{([\w-]+)\}/g, (match, key) => {
        const num = citationNumberByKey[key];
        return num ? `<a href="#${key}">[${num}]</a>` : match;
      });
  }

  const htmlParts = [];
  let paragraphLines = [];
  let equationCount = 0;

  function flushParagraph() {
    if (paragraphLines.length === 0) return;
    const text = renderMarkdownInline(resolveRefs(paragraphLines.join(' ').trim()));
    if (text) htmlParts.push(`<p>${text}</p>`);
    paragraphLines = [];
  }

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();

    if (line === '' || line.startsWith('%') || /^\\(maketitle|title\{|date\{|bibliographystyle\{|bibliography\{|input\{)/.test(line)) {
      flushParagraph();
      continue;
    }

    // Equation run: one or more consecutive \begin{equation} blocks (no
    // prose between them), grouped into one scrollable container, same as
    // a multi-line equation block used to be.
    if (/^\\begin\{equation\}/.test(line)) {
      flushParagraph();
      const rows = [];
      while (i < lines.length && /^\\begin\{equation\}/.test(lines[i].trim())) {
        equationCount += 1;
        let label = null;
        const bodyLines = [];
        i += 1;
        while (i < lines.length && !/^\\end\{equation\}/.test(lines[i].trim())) {
          const t = lines[i].trim();
          const labelMatch = t.match(/^\\label\{([\w-]+)\}$/);
          if (labelMatch) label = labelMatch[1];
          else if (t !== '') bodyLines.push(t);
          i += 1;
        }
        const num = (label && equationNumberByLabel[label]) || equationCount;
        const id = label || `eqn-${num}`;
        const body = stripEquationMacros(stripLatexEscapes(bodyLines.join(' ')));
        rows.push(`<div class="eqn-row" id="${id}"><span class="eqn-body">${renderEquationMath(body)}</span><a class="eqn-num" href="#${id}">(${num})</a></div>`);
        i += 1; // past this block's \end{equation}
        while (i < lines.length && lines[i].trim() === '') i += 1; // skip blanks before checking for the next \begin{equation}
      }
      i -= 1;
      htmlParts.push(`<div class="formula-expression"><div class="eqn-scroll">${rows.join('')}</div></div>`);
      continue;
    }

    // Figure block (raw TikZ, not parseable here): skipped verbatim and
    // replaced by a placeholder the caller substitutes with hand-authored
    // HTML for the same figure (an SVG rendition), keeping it exactly where
    // \begin{figure} puts it in the .tex source rather than guessed by heading.
    // An \includegraphics figure renders here as an image with its caption.
    if (/^\\begin\{figure\}/.test(line)) {
      flushParagraph();
      const block = [];
      while (i < lines.length && !/^\\end\{figure\}/.test(lines[i].trim())) block.push(lines[i++].trim());
      const text = block.join('\n');
      const image = text.match(/\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}/);
      if (!image) {
        htmlParts.push('<!--FIGURE-->');
        continue;
      }
      const label = (text.match(/\\label\{([\w-]+)\}/) || [])[1];
      const caption = (text.match(/^\\caption(?:\[[^\]]*\])?\{(.*)\}$/m) || [])[1] || '';
      const num = label ? figureNumberByLabel[label] : '';
      const short = (text.match(/^\\caption\[([^\]]*)\]/m) || [])[1] || '';
      htmlParts.push(`<figure class="mtc-figure"${label ? ` id="${label}"` : ''}><img class="case-figure" src="${image[1]}" alt="${stripLatexEscapes(short).replace(/"/g, '&quot;')}" loading="lazy"><figcaption>Fig. ${num}. ${renderMarkdownInline(resolveRefs(caption))}</figcaption></figure>`);
      continue;
    }

    // A table: \caption, \label and one tabular whose first row is its heading. An r
    // column is right-aligned; rows end in \\ and \hline is left to the stylesheet.
    if (/^\\begin\{table\}/.test(line)) {
      flushParagraph();
      const block = [];
      while (i < lines.length && !/^\\end\{table\}/.test(lines[i].trim())) block.push(lines[i++].trim());
      const text = block.join('\n');
      const label = (text.match(/\\label\{([\w-]+)\}/) || [])[1];
      const caption = (text.match(/^\\caption(?:\[[^\]]*\])?\{(.*)\}$/m) || [])[1] || '';
      const align = (text.match(/\\begin\{tabular\}\{([lr]+)\}/) || [])[1] || '';
      const rows = block.filter((row) => row.endsWith('\\\\')).map((row) => row.slice(0, -2).split(/(?<!\\)&/).map((cell) => cell.trim()));
      // Word joiners keep an age range such as 19–30 on one line.
      const row = (cells, tag) => `<tr>${cells.map((cell, n) => `<${tag}${align[n] === 'r' ? ' class="tex-right"' : ''}>${resolveRefs(cell).replace(/–/g, '\u2060–\u2060')}</${tag}>`).join('')}</tr>`;
      htmlParts.push(`<figure class="tex-table"${label ? ` id="${label}"` : ''}><figcaption>Table ${figureNumberByLabel[label] ?? ''}. ${renderMarkdownInline(resolveRefs(caption))}</figcaption><div class="table-responsive"><table class="table-compact"><thead>${row(rows[0], 'th')}</thead><tbody>${rows.slice(1).map((cells) => row(cells, 'td')).join('')}</tbody></table></div></figure>`);
      continue;
    }

    if (/^\\begin\{description\}/.test(line)) {
      flushParagraph();
      htmlParts.push('<dl class="glossary">');
      continue;
    }
    if (/^\\end\{description\}/.test(line)) {
      htmlParts.push('</dl>');
      continue;
    }
    const itemMatch = line.match(/^\\item\[(.+?)\]\s*(.*)$/);
    if (itemMatch) {
      htmlParts.push(`<dt>${resolveRefs(itemMatch[1])}</dt><dd>${resolveRefs(itemMatch[2])}</dd>`);
      continue;
    }

    const headingMatch = line.match(/^\\(section|subsection|subsubsection)\{(.+)\}$/);
    if (headingMatch) {
      flushParagraph();
      const level = { section: 2, subsection: 3, subsubsection: 4 }[headingMatch[1]];
      const text = headingMatch[2].trim();
      const id = slugifyHeading(text);
      htmlParts.push(`<h${level} id="${id}">${renderMarkdownInline(resolveRefs(text))}</h${level}>`);
      continue;
    }

    paragraphLines.push(line);
  }
  flushParagraph();
  return htmlParts.join('\n');
}

// The References section's HTML, built straight from references.bib via the
// same parseBibtex/formatIeeeReference pipeline the sheet already used for
// its embedded bibliography — only the source moved to its own file.
function renderReferencesSection(bibText) {
  const entries = parseBibtex(bibText);
  const items = entries.map((entry, index) => `<p class="ref-item" id="${entry.key}">${formatIeeeReference(entry, index + 1)}</p>`).join('\n');
  return { html: `<h2 id="references">References</h2>\n${items}`, entries };
}

// index.html ships only an empty #sheet-root. Everything it shows lives in
// content/, numbered in page order: 0 the abstract, 1 the introduction, 2 the
// literature review, 3 the system diagram (LaTeX fragment plus its own hand-
// authored SVGs, one per raw TikZ figure renderReadmeLatex can't parse —
// see the FIGURE placeholders below), 4 the model text, 5 the phases of
// body mass control, 6 the dietary requirements, 7 the case study, 8 the
// conclusion (LaTeX fragments), 9 the glossary (LaTeX fragment), 10 the
// bibliography (BibTeX), 11 the appendix (the
// Health app's calculators, appendix.js).
// README.md is never fetched here. All are spliced together in that order
// before the init logic below runs.
async function loadSheet() {
  const sheetRoot = document.getElementById('sheet-root');
  const [
    abstractSource,
    introSource,
    literatureReviewSource,
    diagramTexSource,
    systemDiagramHtml,
    inverseDiagramHtml,
    fullLoopDiagramHtml,
    texSource,
    phasesSource,
    dietaryRequirementsSource,
    caseStudySource,
    conclusionSource,
    glossarySource,
    bibText,
    sheetHtml,
  ] = await Promise.all([
    fetch('content/0 Abstract.tex', { cache: 'no-store' }).then((response) => response.text()),
    fetch('content/1 Introduction.tex', { cache: 'no-store' }).then((response) => response.text()),
    fetch('content/2 Literature Review.tex', { cache: 'no-store' }).then((response) => response.text()),
    fetch('content/3 System Diagram.tex', { cache: 'no-store' }).then((response) => response.text()),
    fetch('content/3 System Diagram.html', { cache: 'no-store' }).then((response) => response.text()),
    fetch('content/3 Inverse System Diagram.html', { cache: 'no-store' }).then((response) => response.text()),
    fetch('content/3 Full Loop Diagram.html', { cache: 'no-store' }).then((response) => response.text()),
    fetch('content/4 Human Metabolic System Model.tex', { cache: 'no-store' }).then((response) => response.text()),
    fetch('content/5 Phases of Body Mass Control.tex', { cache: 'no-store' }).then((response) => response.text()),
    fetch('content/6 Dietary Requirement.tex', { cache: 'no-store' }).then((response) => response.text()),
    fetch('content/7 Case Study.tex', { cache: 'no-store' }).then((response) => response.text()),
    fetch('content/8 Conclusion.tex', { cache: 'no-store' }).then((response) => response.text()),
    fetch('content/9 Glossary.tex', { cache: 'no-store' }).then((response) => response.text()),
    fetch('content/10 Reference.bib', { cache: 'no-store' }).then((response) => response.text()),
    fetch('content/11 Appendix Interactive Calculation Sheet.html', { cache: 'no-store' }).then((response) => response.text()),
  ]);

  const citationNumberByKey = {};
  parseBibtex(bibText).forEach((entry, index) => { citationNumberByKey[entry.key] = index + 1; });

  // Built once, across every fragment in the order they're rendered, so an
  // \eqref in one fragment (e.g. Dietary Requirements) resolves against a
  // \label defined in another (e.g. the Model text) with the same number
  // the reader sees printed on that equation's own box.
  const equationNumberByLabel = buildEquationNumberByLabel([
    diagramTexSource, texSource, phasesSource, dietaryRequirementsSource, caseStudySource, conclusionSource,
  ]);
  figureNumberByLabel = buildFigureNumberByLabel([
    literatureReviewSource, diagramTexSource, texSource, phasesSource, dietaryRequirementsSource, caseStudySource, conclusionSource,
  ]);

  sheetRoot.insertAdjacentHTML('beforeend', renderReadmeLatex(abstractSource, citationNumberByKey, equationNumberByLabel));
  sheetRoot.insertAdjacentHTML('beforeend', renderReadmeLatex(introSource, citationNumberByKey, equationNumberByLabel));
  sheetRoot.insertAdjacentHTML('beforeend', renderReadmeLatex(literatureReviewSource, citationNumberByKey, equationNumberByLabel));

  // Each FIGURE placeholder sits exactly where its \begin{figure} appears in
  // the .tex source, so each SVG lands in the right spot regardless of how the
  // surrounding headings/subsections are arranged — filled in source order.
  const figureHtml = [systemDiagramHtml, inverseDiagramHtml, fullLoopDiagramHtml];
  const diagramHtml = renderReadmeLatex(diagramTexSource, citationNumberByKey, equationNumberByLabel)
    .replace(/<!--FIGURE-->/g, () => figureHtml.shift() ?? '');
  sheetRoot.insertAdjacentHTML('beforeend', diagramHtml);

  const modelHtml = renderReadmeLatex(texSource, citationNumberByKey, equationNumberByLabel);
  const modelNodes = [...new DOMParser().parseFromString(modelHtml, 'text/html').body.childNodes];
  modelNodes.forEach((node) => sheetRoot.appendChild(document.importNode(node, true)));

  sheetRoot.insertAdjacentHTML('beforeend', renderReadmeLatex(phasesSource, citationNumberByKey, equationNumberByLabel));
  sheetRoot.insertAdjacentHTML('beforeend', renderReadmeLatex(dietaryRequirementsSource, citationNumberByKey, equationNumberByLabel));
  sheetRoot.insertAdjacentHTML('beforeend', renderReadmeLatex(caseStudySource, citationNumberByKey, equationNumberByLabel));
  sheetRoot.insertAdjacentHTML('beforeend', renderReadmeLatex(conclusionSource, citationNumberByKey, equationNumberByLabel));
  sheetRoot.insertAdjacentHTML('beforeend', renderReadmeLatex(glossarySource, citationNumberByKey, equationNumberByLabel));
  sheetRoot.insertAdjacentHTML('beforeend', renderReferencesSection(bibText).html);
  sheetRoot.insertAdjacentHTML('beforeend', sheetHtml);
}

document.addEventListener('DOMContentLoaded', async () => {
  // The bars work while the text is still loading.
  setupContentsButton();
  initSideNavToggle();
  setupCrumbIcon(document.querySelector('.page-crumb-icon'));
  document.getElementById('footer-year').textContent = new Date().getFullYear();

  // Arriving from another page, the paper comes in with its text, not before it.
  await loadSheet().finally(() => Motion.enterPage());
  buildTableOfContents();

  // Every section is injected by loadSheet() above, which finishes long after
  // the browser has already tried (and failed) to resolve any #hash in the URL
  // — so on a reload with a hash the page just sits at the top. Now that the
  // target exists, jump to it ourselves. decodeURIComponent handles ids that
  // arrive percent-encoded in the address bar.
  if (location.hash.length > 1) {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) target.scrollIntoView();
  }

  buildAppendix().catch((err) => {
    console.error('The calculators failed to load:', err);
    document.getElementById('plan-calculator').textContent = "The calculators couldn't load.";
  });
});
