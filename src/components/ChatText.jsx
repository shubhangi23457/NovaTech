import { Link } from 'react-router-dom';

// Only these in-site links are ever turned into clickable links. Anything else the model writes stays plain text.
const SAFE_LINK = /^\/(?:products(?:\/[A-Za-z0-9_-]{1,40})?|cart|wishlist|orders|account|compare|notifications|policies(?:\?policy=[a-z]{3,12})?)$/;
const TOKEN = /\[([^\]\n]{1,80})\]\(((?:[^()\s]|\([^()\s]*\)){1,120})\)|\*\*([^*\n]{1,120})\*\*/g;

/** Splits a line into text / bold / link pieces. Pure function (tested). */
export function parseInline(line) {
  const parts = [];
  let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    if (m.index > last) parts.push({ type: 'text', text: line.slice(last, m.index) });
    if (m[3] !== undefined) parts.push({ type: 'bold', text: m[3] });
    else if (SAFE_LINK.test(m[2])) parts.push({ type: 'link', text: m[1], to: m[2] });
    else parts.push({ type: 'text', text: m[1] }); // unsafe or unknown link: keep the words, drop the link
    last = m.index + m[0].length;
  }
  if (last < line.length) parts.push({ type: 'text', text: line.slice(last) });
  return parts;
}

const Inline = ({ line, onNavigate }) => parseInline(line).map((p, i) => {
  if (p.type === 'bold') return <strong key={i}>{p.text}</strong>;
  if (p.type === 'link') return <Link key={i} to={p.to} onClick={onNavigate}>{p.text}</Link>;
  return <span key={i}>{p.text}</span>;
});

/** Renders a chat reply: paragraphs, "-" bullet lists, **bold** and safe in-site links. React escapes everything else. */
export default function ChatText({ text, onNavigate }) {
  const blocks = [];
  let list = null;
  String(text).split('\n').forEach((raw, i) => {
    const line = raw.trim();
    const bullet = line.match(/^(?:[-*•])\s+(.*)$/);
    if (bullet) {
      if (!list) { list = { type: 'ul', items: [] }; blocks.push(list); }
      list.items.push({ i, text: bullet[1] });
    } else {
      list = null;
      if (line) blocks.push({ type: 'p', i, text: line });
    }
  });
  return blocks.map((b, k) => (b.type === 'ul'
    ? <ul key={k}>{b.items.map((it) => <li key={it.i}><Inline line={it.text} onNavigate={onNavigate} /></li>)}</ul>
    : <p key={k}><Inline line={b.text} onNavigate={onNavigate} /></p>));
}
