import { Suspense, lazy, useCallback, useRef, useState } from 'react';

// The chat window (and its code) is only downloaded the first time someone opens the chat.
const ChatPanel = lazy(() => import('./ChatPanel.jsx'));

/** Floating "Ask Nova" button + the shopping assistant chat window. */
export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [everOpened, setEverOpened] = useState(false);
  const launcherRef = useRef(null);

  const toggle = () => { setOpen((o) => !o); setEverOpened(true); };
  const close = useCallback(() => { setOpen(false); launcherRef.current?.focus(); }, []);

  return (
    <div className="chatbot">
      {everOpened && (
        <Suspense fallback={null}>
          <ChatPanel open={open} onClose={close} />
        </Suspense>
      )}
      <button type="button" ref={launcherRef} className="chat-launcher" aria-expanded={open} aria-controls="chat-panel" onClick={toggle}>
        <span aria-hidden="true">💬</span> Ask Nova
      </button>
    </div>
  );
}
