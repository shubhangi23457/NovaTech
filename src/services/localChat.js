import { formatCurrency } from '../utils/formatCurrency.js';
import { normalizeQuery } from '../utils/productUtils.js';
import { parseBudget } from './chatContext.js';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'what', 'which', 'best', 'good', 'need', 'want', 'show', 'give',
  'find', 'any', 'some', 'can', 'you', 'please', 'under', 'below', 'above', 'over', 'about',
  'tell', 'does', 'have', 'has', 'are', 'there', 'that', 'this', 'from', 'than', 'less', 'more',
  'cheap', 'cheapest', 'budget', 'price', 'rupees', 'upto', 'within', 'around', 'looking', 'buy',
  'suggest', 'recommend', 'something', 'anything', 'thing', 'things', 'stuff', 'item', 'items',
  'product', 'products', 'options', 'option', 'would', 'could', 'should', 'like', 'get', 'me',
  'how', 'when', 'where', 'why', 'who', 'your', 'our', 'their', 'into', 'here', 'help', 'info',
  'details', 'detail', 'compare', 'versus', 'vs', 'top', 'rated', 'popular', 'students', 'student',
  'work', 'office', 'gaming', 'daily', 'use', 'affordable', 'expensive', 'premium', 'discount',
  'discounts', 'deal', 'deals', 'offer', 'offers', 'sale', 'all', 'list', 'see', 'available',
]);

const SYNONYMS = {
  mobile: ['smartphone', 'smartphones', 'phone'],
  mobiles: ['smartphone', 'smartphones', 'phone'],
  cell: ['smartphone', 'phone'],
  cellphone: ['smartphone', 'phone'],
  notebook: ['laptop', 'laptops'],
  notebooks: ['laptop', 'laptops'],
  macbook: ['laptop', 'apple'],
  ultrabook: ['laptop'],
  ipad: ['tablet', 'tablets'],
  earphone: ['earbuds', 'audio', 'accessories'],
  earphones: ['earbuds', 'audio', 'accessories'],
  headphone: ['earbuds', 'audio', 'accessories'],
  headphones: ['earbuds', 'audio', 'accessories'],
  headset: ['earbuds', 'audio', 'accessories'],
  smartwatch: ['watch', 'watches'],
  smartwatches: ['watch', 'watches'],
  accessory: ['accessories'],
};

const SENSITIVE_RE = /\b(?:\d[ -]*?){13,19}\b|\b(?:otp|pin|cvv|password|passcode)\s*[:=]?\s*\S+/i;
const GREETING_RE = /^(?:hi|hello|hey|hii+|hola|namaste|good\s+(?:morning|afternoon|evening)|yo)\b[!?. ]*$/i;
const CAPABILITY_RE = /\b(?:who are you|what can you do|how do you work|help me)\b/i;

function tokenize(text) {
  return normalizeQuery(text)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(' ')
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t) && !/^\d+$/.test(t));
}

function expandTerm(term) {
  const forms = new Set([term]);
  if (term.endsWith('es') && term.length > 4) forms.add(term.slice(0, -2));
  if (term.endsWith('s') && term.length > 3) forms.add(term.slice(0, -1));
  if (SYNONYMS[term]) SYNONYMS[term].forEach((s) => forms.add(s));
  return [...forms];
}

function formatProductLine(p) {
  const parts = [formatCurrency(p.price)];
  if (p.discount > 0) parts.push(`${p.discount}% off`);
  if (p.rating != null) parts.push(`${p.rating}★`);
  parts.push(p.inStock ? 'In stock' : 'Out of stock');
  return `- [${p.name}](/products/${p.id}) — **${parts[0]}** (${parts.slice(1).join(' · ')})`;
}

function matchPolicy(q) {
  const hasProductHint = /\b(phone|phones|smartphone|laptop|tablet|watch|earbud|headphone|product|under|below|budget)\b/.test(q);
  const explicitPolicy = /\b(policy|policies|return|refund|exchange|shipping|delivery|payment|pay|upi|cod|emi|cancel|cancellation|warranty|guarantee|privacy|security|ssl|fssai)\b/.test(q);
  if (!explicitPolicy) return null;
  // Let combined product+budget queries like "laptop under 50000" go to product search unless a policy word dominates
  if (hasProductHint && parseBudget(q) && !/\b(policy|return|refund|exchange|shipping|delivery|payment|pay|upi|cod|emi|cancel|warranty)\b/.test(q)) {
    return null;
  }

  if (/\b(return|returns|refund|refunds|exchange|replace|replacement)\b/.test(q)) {
    return [
      '**14-Day Hassle-Free Returns**',
      '- Return items within **14 days** of delivery in original condition with packaging, accessories, manuals, and warranty cards.',
      '- **Free pickup** is available from your delivery address.',
      '- Refunds are processed within **2–4 business days** after verification.',
      'See full details in our [Return & Exchange Policy](/policies?policy=returns).',
    ].join('\n');
  }

  if (/\b(pay|payment|payments|upi|card|cards|cod|cash on delivery|emi|net\s?banking|gpay|phonepe|paytm)\b/.test(q)) {
    return [
      '**Accepted Payment Methods**',
      '- **UPI:** Google Pay, PhonePe, Paytm, BHIM',
      '- **Cards:** Visa, Mastercard, RuPay, American Express (No Cost EMI on select credit cards)',
      '- **Net Banking:** All major Indian banks',
      '- **Cash on Delivery (COD):** Orders up to **₹25,000**',
      'See full details in our [Payment Policy](/policies?policy=payment).',
    ].join('\n');
  }

  if (/\b(ship|shipping|delivery|deliver|express|dispatch)\b/.test(q)) {
    return [
      '**Shipping & Express Delivery**',
      '- Orders above **₹999** qualify for **Free Express Shipping**.',
      '- Standard delivery takes **2 to 4 business days** depending on your postal code.',
      'See full details in our [Shipping Policy](/policies?policy=shipping).',
    ].join('\n');
  }

  if (/\b(cancel|cancellation)\b/.test(q)) {
    return [
      '**Order Cancellation**',
      '- Cancel any order **free of charge** before it is dispatched (status: Order Placed or Packed) from [Orders](/orders).',
      '- Once shipped, you can use our 14-day return process.',
      'See full details in our [Cancellation Policy](/policies?policy=cancellation).',
    ].join('\n');
  }

  if (/\b(warranty|guarantee)\b/.test(q)) {
    return [
      '**Manufacturer Warranty**',
      '- Every product includes a minimum **1 to 2-year official manufacturer warranty**.',
      'Check our [FAQ](/policies?policy=faq) or individual product pages for model-specific coverage.',
    ].join('\n');
  }

  if (/\b(security|ssl|privacy|data)\b/.test(q)) {
    return [
      '**Security & Privacy**',
      '- All payments use **256-bit SSL encryption**, and full card credentials are never stored.',
      '- NovaTech does not sell or trade your personal data.',
      'Read our [Security Policy](/policies?policy=security) and [Privacy Policy](/policies?policy=privacy).',
    ].join('\n');
  }

  if (/\bfssai\b/.test(q)) {
    return 'NovaTech complies with applicable regulatory standards for kitchen and water appliances. See our [FSSAI Compliance Notice](/policies?policy=fssai).';
  }

  return 'You can read all store policies — returns, payments, shipping, cancellation, security, and privacy — on our [Store Policies](/policies?policy=returns) page.';
}

function matchAccountNavigation(q) {
  if (/\b(track|tracking|where is my order|order status|my orders?|orders page)\b/.test(q)) {
    return 'I cannot see your personal order details directly, but you can check live order status, track shipments, or cancel before dispatch on your [Orders](/orders) page.';
  }
  if (/\b(my cart|view cart|shopping cart|checkout|bag)\b/.test(q)) {
    return 'Open your [Cart](/cart) to review items, adjust quantities, or proceed to checkout. Orders above **₹999** qualify for **Free Express Shipping**.';
  }
  if (/\b(wishlist|saved items|favorites|favourites)\b/.test(q)) {
    return 'View and manage your saved products anytime on your [Wishlist](/wishlist) page.';
  }
  if (/\b(my account|profile|addresses|saved address|sign in|login|register)\b/.test(q)) {
    return 'Manage your profile and saved addresses from your [Account](/account) page.';
  }
  return null;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasWord = (text, word) => new RegExp(`\\b${escapeRe(word)}\\b`, 'i').test(text);

function scoreProducts(products, terms) {
  return products
    .map((p) => {
      const catAndTags = [p.category, p.categorySlug, ...(p.tags || [])].join(' ').toLowerCase();
      const titleAndBrand = [p.name, p.brand].join(' ').toLowerCase();
      const desc = String(p.description || '').toLowerCase();
      let score = 0;
      for (const term of terms) {
        const forms = expandTerm(term);
        if (forms.some((f) => hasWord(catAndTags, f) || catAndTags.includes(f) && f.length >= 5)) score += 5;
        else if (forms.some((f) => hasWord(titleAndBrand, f))) score += 3;
        else if (forms.some((f) => hasWord(desc, f))) score += 1;
      }
      return { p, score };
    })
    .filter((x) => x.score > 0);
}

function sortByIntent(list, q) {
  const copy = [...list];
  if (/\b(cheap|cheapest|lowest|affordable|budget)\b/.test(q)) {
    return copy.sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.price - b.price);
  }
  if (/\b(expensive|highest|premium|flagship)\b/.test(q)) {
    return copy.sort((a, b) => Number(b.inStock) - Number(a.inStock) || b.price - a.price);
  }
  if (/\b(discount|discounts|deal|deals|offer|offers|sale)\b/.test(q)) {
    return copy.sort((a, b) => Number(b.inStock) - Number(a.inStock) || (b.discount || 0) - (a.discount || 0) || (b.rating || 0) - (a.rating || 0));
  }
  return copy.sort((a, b) => Number(b.inStock) - Number(a.inStock) || (b.rating || 0) - (a.rating || 0));
}

function inferTopicFromHistory(messages, currentTerms, budget, q) {
  if (currentTerms.length > 0 || !Array.isArray(messages) || messages.length < 2) return currentTerms;
  if (!budget && !/\b(cheap|cheaper|cheapest|expensive|better|best|top|in stock|available)\b/.test(q)) return currentTerms;
  if (/\b(something|anything)\b/.test(q)) return currentTerms;
  for (let i = messages.length - 2; i >= Math.max(0, messages.length - 4); i -= 1) {
    const m = messages[i];
    if (m?.role === 'user' && typeof m.text === 'string') {
      const prevTerms = tokenize(m.text);
      if (prevTerms.length) return prevTerms;
    }
  }
  return currentTerms;
}

/**
 * Built-in shopping assistant that answers directly from the live NovaTech catalog and store
 * policies without requiring an external API key.
 */
export function askLocalAssistant({ messages = [], products = [], query } = {}) {
  const lastUser = [...messages].reverse().find((m) => m?.role === 'user' && typeof m.text === 'string');
  const raw = String(query ?? lastUser?.text ?? '').trim();
  if (!raw) return 'Ask me about products, budgets, deals, returns, delivery, or payments!';

  if (SENSITIVE_RE.test(raw)) {
    return 'Please do not share passwords, OTPs, PINs, or card numbers here. I can help you find products or answer store policy questions safely.';
  }

  const q = normalizeQuery(raw);

  if (GREETING_RE.test(q) || CAPABILITY_RE.test(q)) {
    return [
      'Hi! I am **Nova**, NovaTech’s shopping assistant. I can help you with:',
      '- Finding products by category or budget (e.g. **phones under ₹20,000** or **laptops**)',
      '- Checking **deals & top-rated items** across the catalog',
      '- Store policies for **returns**, **payments**, **delivery**, and **warranty**',
      'Or jump straight to [All Products](/products).',
    ].join('\n');
  }

  const accountReply = matchAccountNavigation(q);
  if (accountReply) return accountReply;

  const policyReply = matchPolicy(q);
  if (policyReply) return policyReply;

  if (!Array.isArray(products) || products.length === 0) {
    return 'I could not load the product catalog right now. Please browse [All Products](/products), or ask me about returns, delivery, or payments.';
  }

  const budget = parseBudget(raw);
  const directTerms = tokenize(raw);
  const terms = inferTopicFromHistory(messages, directTerms, budget, q);
  const wantsDeals = /\b(discount|discounts|deal|deals|offer|offers|sale)\b/.test(q);
  const wantsBrowse = /\b(all products|catalog|catalogue|browse|what do you sell|popular|featured|top rated|best rated|cheapest|recommend)\b/.test(q);

  // Check if the user asked about a specific product by name
  const exactProduct = products.find((p) => q.includes(String(p.name || '').toLowerCase()) && String(p.name || '').length >= 4);
  if (exactProduct && terms.length >= 2) {
    const details = [
      `[${exactProduct.name}](/products/${exactProduct.id}) by **${exactProduct.brand || 'NovaTech'}** (${exactProduct.category}):`,
      `- **Price:** ${formatCurrency(exactProduct.price)}${exactProduct.discount > 0 ? ` (**${exactProduct.discount}% off**)` : ''}`,
      `- **Rating & Stock:** ${exactProduct.rating != null ? `${exactProduct.rating}★` : 'Not rated yet'} · **${exactProduct.inStock ? 'In stock' : 'Out of stock'}**`,
    ];
    if (exactProduct.description) details.push(`- ${exactProduct.description.slice(0, 140)}${exactProduct.description.length > 140 ? '…' : ''}`);
    if (exactProduct.warranty) details.push(`- **Warranty:** ${exactProduct.warranty}`);
    return details.join('\n');
  }

  const withinBudget = budget ? products.filter((p) => p.price <= budget) : products;
  let picked = [];

  if (terms.length > 0) {
    const scored = scoreProducts(withinBudget, terms)
      .sort((a, b) => b.score - a.score || Number(b.p.inStock) - Number(a.p.inStock) || (b.p.rating || 0) - (a.p.rating || 0))
      .map((x) => x.p);
    picked = wantsDeals ? scored.filter((p) => p.discount > 0) : scored;
    if (picked.length > 1 && /\b(cheap|cheapest|lowest|expensive|highest|discount|deal|offer)\b/.test(q)) {
      picked = sortByIntent(picked, q);
    }

    if (picked.length === 0 && budget) {
      const overBudget = scoreProducts(products, terms)
        .sort((a, b) => a.p.price - b.p.price)
        .map((x) => x.p)
        .slice(0, 3);
      if (overBudget.length > 0) {
        return [
          `I couldn't find matching items under **${formatCurrency(budget)}**, but here are the closest options:`,
          ...overBudget.map(formatProductLine),
          'Browse more on [All Products](/products).',
        ].join('\n');
      }
    }
  } else if (budget || wantsDeals || wantsBrowse) {
    const pool = wantsDeals ? withinBudget.filter((p) => p.discount > 0) : withinBudget;
    picked = sortByIntent(pool, q);
  }

  if (picked.length > 0) {
    const top = picked.slice(0, 4);
    const intro = budget
      ? `Here are the top matches under **${formatCurrency(budget)}**:`
      : wantsDeals
        ? 'Here are the best current deals:'
        : 'Here are the top matches from our catalog:';
    return [
      intro,
      ...top.map(formatProductLine),
      'See full specs or filter further on [All Products](/products).',
    ].join('\n');
  }

  return [
    'I could not find an exact match for that in our catalog.',
    '- Try searching by category or budget, like **phones under ₹20,000**, **laptops**, **watches**, or **deals**.',
    '- Or ask about **returns**, **payments**, **delivery**, or **warranty**.',
    'You can also explore [All Products](/products).',
  ].join('\n');
}
