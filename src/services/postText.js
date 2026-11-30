// Small helpers that turn a post's Markdown into plain text, for summaries and reading time.

// "## Hello **world** [link](https://x)" -> "Hello world link"
function markdownToPlainText(markdown = '') {
  return String(markdown)
    .replace(/```[\s\S]*?(```|$)/g, ' ') // code blocks are not part of a summary
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1') // pictures -> their description
    .replace(/\[([^\]]*)\]\((?:[^()\s]|\([^()\s]*\))*(?:\s+"[^"]*")?\)/g, '$1') // links -> their text
    .replace(/<((?:https?:|mailto:)[^>\s]+)>/g, '$1') // <https://...> -> the address
    .replace(/<\/?[a-z][^>]*>/gi, ' ') // html tags are not shown as html anyway
    .replace(/`([^`]*)`/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '') // heading, quote and list marks
    .replace(/^\s*([-*_]\s*){3,}$/gm, ' ') // horizontal lines
    .replace(/(\*\*|__|~~)(.+?)\1/g, '$2')
    .replace(/(\*|_)(.+?)\1/g, '$2')
    .replace(/\s+/g, ' ')
    .trim();
}

// The first ~max characters, cut at a word.
function makeExcerpt(markdown, max = 200) {
  const plain = markdownToPlainText(markdown);
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:!?-]+$/, '')}…`;
}

// About 200 words a minute, at least 1 minute. Code blocks count too (people read them).
function readingMinutes(markdown = '') {
  const words = String(markdown).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return Math.max(1, Math.round(words / 200));
}

module.exports = { markdownToPlainText, makeExcerpt, readingMinutes };
