import { useMemo } from 'react';
import FormInput from './FormInput.jsx';

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Generates a 6-character alphanumeric CAPTCHA code without ambiguous characters (0/O, 1/I/l). */
export function generateCaptchaCode(length = 6) {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += CHARS[Math.floor(Math.random() * CHARS.length)];
  }
  return out;
}

/** Local visual SVG CAPTCHA challenge with a refresh button and accessible input. */
export default function CaptchaBox({ code, value, onChange, onRefresh, error, disabled }) {
  const glyphs = useMemo(() => [...code].map((ch, idx) => ({
    ch,
    x: 18 + idx * 28,
    y: 31 + ((idx % 2 === 0 ? -1 : 1) * ((ch.charCodeAt(0) % 4) + 1)),
    rot: ((ch.charCodeAt(0) + idx * 7) % 21) - 10,
  })), [code]);

  return (
    <div className="captcha-box" data-testid="captcha-box">
      <div className="captcha-row">
        <div className="captcha-visual" role="img" aria-label="CAPTCHA verification image" data-code={code}>
          <svg viewBox="0 0 190 48" width="190" height="48" aria-hidden="true">
            <line x1="6" y1="14" x2="184" y2="34" className="captcha-noise" />
            <line x1="10" y1="36" x2="180" y2="12" className="captcha-noise" />
            <path d="M 12 24 Q 60 8, 95 25 T 178 22" fill="none" className="captcha-noise" />
            {glyphs.map((g, i) => (
              <text
                key={`${i}-${g.ch}`}
                x={g.x}
                y={g.y}
                transform={`rotate(${g.rot} ${g.x} ${g.y})`}
                className="captcha-char"
              >
                {g.ch}
              </text>
            ))}
          </svg>
        </div>
        <button type="button" className="button button-outline captcha-refresh" onClick={onRefresh} disabled={disabled} aria-label="Refresh CAPTCHA">
          ↻ New code
        </button>
      </div>
      <FormInput
        id="login-captcha"
        label="Enter CAPTCHA code"
        autoComplete="off"
        spellCheck="false"
        placeholder="Type the 6 characters"
        value={value}
        onChange={onChange}
        error={error}
        disabled={disabled}
      />
    </div>
  );
}
