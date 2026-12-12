import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import { useCompare } from '../hooks/useCompare.js';
import { useRecentlyViewed } from '../hooks/useRecentlyViewed.js';
import { useStoredState } from '../hooks/useStoredState.js';
import { userKey } from '../utils/storage.js';
import { getOrders } from '../services/accountService.js';
import { getAvailableCoupons } from '../services/couponService.js';
import { getProducts } from '../services/productService.js';
import { buildSystemInstruction } from '../services/chatContext.js';
import { askGemini, chatErrorMessage, getApiKey } from '../services/geminiService.js';
import { askLocalAssistant } from '../services/localChat.js';
import ChatText from './ChatText.jsx';

const MAX_LEN = 500;        // characters per message
const MAX_SAVED = 30;       // messages kept in this browser
const HISTORY_TURNS = 10;   // messages sent to Gemini as context
const SUGGESTIONS = ['Best phone under ₹20,000', 'Suggest a laptop for students', 'What is the return policy?', 'How can I pay?'];
const GREETING = 'Hi! I am Nova, NovaTech’s shopping assistant. Ask me to find or compare products, or about returns, payments and delivery.';

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const sanitizeChat = (raw) => (Array.isArray(raw) ? raw : [])
  .filter((m) => m && (m.role === 'user' || m.role === 'bot') && typeof m.id === 'string' && typeof m.text === 'string' && !m.error)
  .slice(-MAX_SAVED)
  .map((m) => ({ id: m.id, role: m.role, text: m.text.slice(0, 4000) }));

export default function ChatPanel({ open, onClose }) {
  const { user } = useAuth();
  const { items: compareItems } = useCompare();
  const { items: recentlyViewed } = useRecentlyViewed();
  const [messages, setMessages] = useStoredState(userKey(user?.id, 'chat'), [], sanitizeChat);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState(null); // { text } shown as a red bubble with "Try again"
  const hasKey = Boolean(getApiKey());
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const abortRef = useRef(null);
  const sendingRef = useRef(false);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  useEffect(() => () => abortRef.current?.abort(), []); // closing the page cancels a running request

  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);
  useEffect(() => { listRef.current?.scrollTo?.({ top: listRef.current.scrollHeight }); }, [messages, sending, problem, open]);

  const send = useCallback(async (raw, replaceId = null) => {
    const text = String(raw).trim().slice(0, MAX_LEN);
    if (!text || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setProblem(null);
    setInput('');
    const userMsg = { id: uid(), role: 'user', text };
    const history = [...messagesRef.current.filter((m) => m.id !== replaceId), userMsg].slice(-HISTORY_TURNS);
    setMessages((prev) => [...prev.filter((m) => m.id !== replaceId), userMsg].slice(-MAX_SAVED));
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const products = await getProducts().catch(() => []); // catalog is cached after the first load
      if (controller.signal.aborted) return;
      const orders = user?.id ? getOrders(user.id) : [];
      const coupons = getAvailableCoupons(50000, user?.id);
      const reply = getApiKey()
        ? await askGemini({ messages: history, systemInstruction: buildSystemInstruction({ products, query: text, orders, coupons }), signal: controller.signal })
        : askLocalAssistant({ messages: history, products, query: text, orders, coupons, compareItems, recentlyViewed });
      setMessages((prev) => [...prev, { id: uid(), role: 'bot', text: reply }].slice(-MAX_SAVED));
    } catch (err) {
      if (err?.name === 'AbortError') return; // chat cleared or page closed
      setProblem({ text: chatErrorMessage(err), code: err?.code });
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }, [setMessages, user?.id, compareItems, recentlyViewed]);

  const retry = () => {
    const last = [...messagesRef.current].reverse().find((m) => m.role === 'user');
    if (!last) return;
    send(last.text, last.id); // replaces the earlier copy of the question
  };

  const clearChat = () => {
    abortRef.current?.abort();
    sendingRef.current = false;
    setSending(false);
    setProblem(null);
    setMessages([]);
  };

  const onKeyDown = (e) => { if (e.key === 'Escape') onClose(); };

  return (
    <section className={`chat-panel ${open ? 'active' : ''}`} id="chat-panel" role="dialog" aria-label="NovaTech shopping assistant" onKeyDown={onKeyDown}>
      <header>
        <div>
          <h2>Nova</h2>
          <p><span className="chat-status">{hasKey ? '● Powered by Gemini' : '● Shopping Assistant'}</span></p>
        </div>
        <div>
          {messages.length > 0 && <button type="button" className="chat-icon" onClick={clearChat} aria-label="Clear chat" title="Clear chat">🗑</button>}
          <button type="button" className="chat-icon" onClick={onClose} aria-label="Close chat" title="Close">×</button>
        </div>
      </header>

      <div className="chat-messages" ref={listRef} role="log" aria-live="polite" aria-relevant="additions" aria-busy={sending}>
        <div className="chat-msg bot"><p>{GREETING}</p></div>
        {messages.map((m) => (
          <div key={m.id} className={`chat-msg ${m.role}`}>
            {m.role === 'bot' ? <ChatText text={m.text} onNavigate={() => { if (window.matchMedia?.('(max-width: 640px)').matches) onClose(); }} /> : <p>{m.text}</p>}
          </div>
        ))}
        {sending && <div className="chat-msg bot chat-typing" role="status"><span className="sr-only">Nova is typing…</span><i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" /></div>}
        {problem && (
          <div className="chat-msg bot chat-error" role="alert">
            <p>{problem.text}</p>
            {problem.code !== 'bad-key' && problem.code !== 'no-key' && <button type="button" className="link-button" onClick={retry}>Try again</button>}
          </div>
        )}
      </div>

      {messages.length === 0 && !sending && (
        <div className="chat-suggestions" aria-label="Suggested questions">
          {SUGGESTIONS.map((s) => <button key={s} type="button" onClick={() => send(s)}>{s}</button>)}
        </div>
      )}

      <form className="chat-form" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <input ref={inputRef} type="text" value={input} onChange={(e) => setInput(e.target.value)} maxLength={MAX_LEN} placeholder="Ask about products or policies…" aria-label="Message to Nova" autoComplete="off" disabled={sending} />
        <button type="submit" disabled={sending || !input.trim()} aria-label="Send message">➤</button>
      </form>
      <p className="chat-note">
        {hasKey
          ? 'Messages go to Google Gemini. Never share passwords or card details. AI can make mistakes: check prices on the product page.'
          : 'Answers use NovaTech’s live catalog & policies. Never share passwords or card details.'}
      </p>
    </section>
  );
}
