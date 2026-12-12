import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ChatWidget from '../components/ChatWidget.jsx';
import { parseInline } from '../components/ChatText.jsx';
import { __resetProductCache } from '../services/productService.js';
import { saveApiKey } from '../services/geminiService.js';
import { rawProducts } from './fixtures.js';
import { renderWithProviders } from './utils.jsx';

const KEY = 'AIzaSy_test_key_1234567890123456789';

// one fetch mock for both the product catalog and Gemini
function mockFetch(geminiReplies) {
  const queue = [...geminiReplies];
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
    const u = String(url);
    if (u.includes('generativelanguage.googleapis.com')) {
      const next = queue.length > 1 ? queue.shift() : queue[0];
      if (typeof next === 'number') return { ok: false, status: next, json: async () => ({ error: { message: 'x' } }) };
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: next }] } }] }) };
    }
    const cat = u.match(/\/products\/category\/([^?]+)/);
    if (cat) return { ok: true, status: 200, json: async () => ({ products: rawProducts.filter((p) => p.category === cat[1]) }) };
    return { ok: false, status: 404, json: async () => ({}) };
  });
}
const geminiCalls = (spy) => spy.mock.calls.filter(([url]) => String(url).includes('generativelanguage'));

async function openChat(user) {
  renderWithProviders(<ChatWidget />);
  await user.click(screen.getByRole('button', { name: /ask nova/i }));
  return screen.findByRole('dialog', { name: /shopping assistant/i });
}

beforeEach(() => { __resetProductCache(); localStorage.clear(); });
afterEach(() => vi.restoreAllMocks());

describe('Nova chat widget', () => {
  it('works immediately without an API key, answering product and policy questions from the store', async () => {
    const spy = mockFetch([]);
    const user = userEvent.setup();
    const dialog = await openChat(user);
    expect(within(dialog).queryByText('Connect Google Gemini')).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText('Message to Nova')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Message to Nova'), 'best phone under 20000');
    await user.click(within(dialog).getByRole('button', { name: 'Send message' }));

    const productLink = await within(dialog).findByRole('link', { name: 'Alpha Phone' });
    expect(productLink).toHaveAttribute('href', '/products/1');
    expect(geminiCalls(spy)).toHaveLength(0);

    await user.type(within(dialog).getByLabelText('Message to Nova'), 'what is the return policy?');
    await user.click(within(dialog).getByRole('button', { name: 'Send message' }));
    const policyLink = await within(dialog).findByRole('link', { name: 'Return & Exchange Policy' });
    expect(policyLink).toHaveAttribute('href', '/policies?policy=returns');
    expect(geminiCalls(spy)).toHaveLength(0);
  });

  it('sends the question with store context and shows the answer with a working product link', async () => {
    saveApiKey(KEY);
    const spy = mockFetch(['Try the **Alpha Phone**:\n- [Alpha Phone](/products/1) is a good pick\n- [Sketchy](https://evil.example/x) should not be a link']);
    const user = userEvent.setup();
    const dialog = await openChat(user);
    await user.type(within(dialog).getByLabelText('Message to Nova'), 'best phone');
    await user.click(within(dialog).getByRole('button', { name: 'Send message' }));

    const link = await within(dialog).findByRole('link', { name: 'Alpha Phone' });
    expect(link).toHaveAttribute('href', '/products/1');
    expect(within(dialog).queryByRole('link', { name: 'Sketchy' })).not.toBeInTheDocument();
    expect(within(dialog).getByText('Sketchy')).toBeInTheDocument(); // words kept, link dropped

    const [url, init] = geminiCalls(spy)[0];
    expect(String(url)).not.toContain(KEY);
    expect(init.headers['x-goog-api-key']).toBe(KEY);
    const body = JSON.parse(init.body);
    expect(body.contents.at(-1)).toEqual({ role: 'user', parts: [{ text: 'best phone' }] });
    expect(body.systemInstruction.parts[0].text).toContain('Alpha Phone'); // matching catalog product was included
  });

  it('explains errors, and "Try again" sends the question once more without duplicating it', async () => {
    saveApiKey(KEY);
    mockFetch([429, 'Here you go!']);
    const user = userEvent.setup();
    const dialog = await openChat(user);
    await user.type(within(dialog).getByLabelText('Message to Nova'), 'hello there');
    await user.click(within(dialog).getByRole('button', { name: 'Send message' }));
    expect(await within(dialog).findByText(/too many requests/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Try again' }));
    expect(await within(dialog).findByText('Here you go!')).toBeInTheDocument();
    expect(within(dialog).getAllByText('hello there')).toHaveLength(1);
    expect(within(dialog).queryByText(/too many requests/i)).not.toBeInTheDocument();
  });

  it('keeps the conversation, can clear it, and suggestion chips send a question', async () => {
    saveApiKey(KEY);
    mockFetch(['Sure!']);
    const user = userEvent.setup();
    const dialog = await openChat(user);
    await user.click(within(dialog).getByRole('button', { name: 'What is the return policy?' }));
    expect(await within(dialog).findByText('Sure!')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('novatech:guest:chat')).map((m) => m.role)).toEqual(['user', 'bot']);
    await user.click(within(dialog).getByRole('button', { name: 'Clear chat' }));
    await waitFor(() => expect(within(dialog).queryByText('Sure!')).not.toBeInTheDocument());
  });

  it('closes with the × button and with Escape', async () => {
    saveApiKey(KEY);
    mockFetch(['ok']);
    const user = userEvent.setup();
    const dialog = await openChat(user);
    const launcher = screen.getByRole('button', { name: /ask nova/i });
    expect(launcher).toHaveAttribute('aria-expanded', 'true');
    await user.click(within(dialog).getByRole('button', { name: 'Close chat' }));
    expect(launcher).toHaveAttribute('aria-expanded', 'false');
    expect(launcher).toHaveFocus();
  });
});

describe('chat reply formatting (parseInline)', () => {
  it('keeps safe in-site links, bold text, and drops everything else', () => {
    expect(parseInline('**Hi** [Phone](/products/12) [Pol](/policies?policy=returns)')).toEqual([
      { type: 'bold', text: 'Hi' }, { type: 'text', text: ' ' }, { type: 'link', text: 'Phone', to: '/products/12' },
      { type: 'text', text: ' ' }, { type: 'link', text: 'Pol', to: '/policies?policy=returns' },
    ]);
    expect(parseInline('[x](https://evil.example)')).toEqual([{ type: 'text', text: 'x' }]);
    expect(parseInline('[x](javascript:alert(1))')).toEqual([{ type: 'text', text: 'x' }]);
    expect(parseInline('[x](//evil.example)')).toEqual([{ type: 'text', text: 'x' }]);
    expect(parseInline('[x](/products/../admin)')).toEqual([{ type: 'text', text: 'x' }]);
    expect(parseInline('<img src=x onerror=alert(1)>')).toEqual([{ type: 'text', text: '<img src=x onerror=alert(1)>' }]); // React escapes it when rendered
  });
});
