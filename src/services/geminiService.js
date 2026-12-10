/**
 * Google Gemini API client for the NovaTech shopping assistant ("Nova").
 *
 * Plain REST (no SDK): POST {base}/models/{model}:generateContent with the key in the
 * `x-goog-api-key` header (never in the URL, so it does not end up in logs or browser history).
 *
 * SECURITY, read this: NovaTech has no backend, so the key lives in the browser. A key in
 * VITE_GEMINI_API_KEY is bundled into public JavaScript, and a key the visitor types in is stored in
 * their own localStorage. Either way it can be seen in dev-tools. Restrict the key to your website's
 * address (HTTP referrers) and to the Generative Language API in Google AI Studio / Cloud Console, set a
 * small quota, and for a real production site call Gemini from a server or cloud function instead.
 */
import { storage } from '../utils/storage.js';
import { ApiError, withRetry } from './productService.js';

export const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
export const GEMINI_MODEL = import.meta.env?.VITE_GEMINI_MODEL || 'gemini-3.5-flash';
export const KEY_STORAGE = 'novatech-gemini-key';
export const REQUEST_TIMEOUT_MS = 25_000;
export const MAX_OUTPUT_TOKENS = 1200;

const envKey = () => String(import.meta.env?.VITE_GEMINI_API_KEY || '').trim();
export const hasEnvKey = () => envKey() !== '';
export const getApiKey = () => envKey() || String(storage.get(KEY_STORAGE, '') || '').trim();
export const saveApiKey = (key) => storage.set(KEY_STORAGE, String(key).trim());
export const clearApiKey = () => storage.remove(KEY_STORAGE);
/** Loose shape check only (Google keys are ~39 characters of letters, digits, - and _). */
export const looksLikeApiKey = (key) => /^[A-Za-z0-9_-]{20,100}$/.test(String(key).trim());

export class GeminiError extends Error {
  /** code: no-key | bad-key | bad-model | bad-request | rate-limit | blocked | empty | timeout | server | network */
  constructor(message, code) {
    super(message);
    this.name = 'GeminiError';
    this.code = code;
  }
}

/** Friendly text for the chat window. Never includes the key or raw server details. */
export function chatErrorMessage(err) {
  switch (err?.code) {
    case 'no-key': return 'I need a Gemini API key to answer. Please add one and try again.';
    case 'bad-key': return 'Google rejected the API key. Check that it is correct and allowed for this website, then add it again.';
    case 'bad-model': return 'The configured Gemini model was not found. Set VITE_GEMINI_MODEL to a model your key can use.';
    case 'rate-limit': return 'I am getting too many requests right now. Please wait a minute and try again.';
    case 'blocked': return 'I cannot help with that request. Try asking about products, prices or store policies.';
    case 'empty': return 'I did not get an answer this time. Please try rephrasing your question.';
    case 'timeout': return 'That took too long. Please try again.';
    case 'network': return navigator.onLine === false ? 'You appear to be offline. Reconnect and try again.' : 'I could not reach Google Gemini. Check your connection and try again.';
    case 'server': return 'Gemini is having trouble right now. Please try again in a moment.';
    default: return 'Something went wrong while answering. Please try again.';
  }
}

/**
 * Chat messages -> Gemini `contents`. Gemini expects a conversation that starts with the user and
 * alternates user/model, so consecutive messages from the same side are merged and leading bot
 * messages (like our greeting) are dropped.
 */
export function toContents(messages) {
  const out = [];
  for (const m of messages) {
    if (!m || typeof m.text !== 'string' || !m.text.trim() || m.error) continue;
    const role = m.role === 'user' ? 'user' : 'model';
    if (!out.length && role === 'model') continue;
    const last = out[out.length - 1];
    if (last && last.role === role) last.parts[0].text += `\n${m.text}`;
    else out.push({ role, parts: [{ text: m.text }] });
  }
  return out;
}

const readError = async (res) => {
  try { return (await res.json())?.error?.message || ''; } catch { return ''; }
};

/** Sends the conversation and returns Gemini's reply text. Throws GeminiError (or AbortError if `signal` aborts). */
export async function askGemini({ messages, systemInstruction, signal, apiKey = getApiKey(), model = GEMINI_MODEL }) {
  if (!apiKey) throw new GeminiError('No API key', 'no-key');
  const contents = toContents(messages);
  if (!contents.length || contents[contents.length - 1].role !== 'user') throw new GeminiError('Nothing to answer', 'empty');

  const body = {
    contents,
    generationConfig: { temperature: 0.5, maxOutputTokens: MAX_OUTPUT_TOKENS },
  };
  if (systemInstruction) body.systemInstruction = { parts: [{ text: systemInstruction }] };

  const controller = new AbortController();
  const relay = () => controller.abort();
  signal?.addEventListener('abort', relay, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, REQUEST_TIMEOUT_MS);

  try {
    // temporary problems (no connection, 5xx) are retried by withRetry; everything else fails at once
    const res = await withRetry(async () => {
      let r;
      try {
        r = await fetch(`${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      } catch (err) {
        if (err?.name === 'AbortError') throw err;
        throw new ApiError('Could not reach Gemini.', { kind: 'network' });
      }
      if (r.status >= 500) throw new ApiError(`Gemini error ${r.status}`, { status: r.status, kind: 'http' });
      return r;
    }, { retries: 1 });

    if (!res.ok) {
      const detail = (await readError(res)).toLowerCase();
      if (res.status === 429) throw new GeminiError('Rate limited', 'rate-limit');
      if (res.status === 401 || res.status === 403 || (res.status === 400 && detail.includes('api key'))) throw new GeminiError('Key rejected', 'bad-key');
      if (res.status === 404) throw new GeminiError('Model not found', 'bad-model');
      throw new GeminiError('Bad request', 'bad-request');
    }

    let data;
    try { data = await res.json(); } catch { throw new GeminiError('Unreadable reply', 'empty'); }
    if (data?.promptFeedback?.blockReason) throw new GeminiError('Blocked', 'blocked');
    const candidate = data?.candidates?.[0];
    const text = (candidate?.content?.parts || []).filter((p) => typeof p?.text === 'string' && !p.thought).map((p) => p.text).join('').trim();
    if (!text) throw new GeminiError('Empty', candidate?.finishReason === 'SAFETY' || candidate?.finishReason === 'PROHIBITED_CONTENT' ? 'blocked' : 'empty');
    return text;
  } catch (err) {
    if (err instanceof GeminiError) throw err;
    if (err?.name === 'AbortError') {
      if (timedOut) throw new GeminiError('Timed out', 'timeout');
      throw err; // the caller cancelled (closed or cleared the chat)
    }
    if (err instanceof ApiError) throw new GeminiError(err.message, err.kind === 'network' ? 'network' : 'server');
    throw new GeminiError('Unexpected error', 'empty');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', relay);
  }
}
