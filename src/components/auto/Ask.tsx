import { motion } from 'framer-motion';
import { ArrowUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SUGGESTIONS } from '../../lib/commands';
import { cx } from '../../lib/utils';
import { useEditor } from '../../store/editor';

/** Conversation panel for wide screens. */
export function AskPanel() {
  const messages = useEditor((s) => s.messages);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  return (
    <aside aria-label="Ask for a change" className="glass flex w-inspector shrink-0 flex-col rounded-panel">
      <h2 className="shrink-0 px-4 pb-1 pt-4 text-body font-semibold tracking-heading">Ask for a change</h2>
      <div ref={list} role="log" aria-live="polite" className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-2">
        {messages.map((m) => (
          <motion.p
            key={m.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={cx(
              'w-fit max-w-[88%] whitespace-pre-wrap break-words rounded-[16px] px-3 py-2 text-body',
              m.from === 'you' ? 'ml-auto rounded-br-[6px] bg-primary text-bg' : 'rounded-bl-[6px] bg-hover',
            )}
          >
            {m.text}
          </motion.p>
        ))}
      </div>
      <div className="shrink-0 space-y-2.5 p-3">
        <Suggestions className="flex-wrap" />
        <AskField />
      </div>
    </aside>
  );
}

/** Single-line version for narrower screens. Replies arrive as a toast. */
export function AskBar({ fieldless }: { fieldless?: boolean }) {
  return (
    <div className="shrink-0 space-y-2">
      <Suggestions className="no-scrollbar -mx-2 overflow-x-auto px-2" reply />
      {!fieldless && <AskField reply />}
    </div>
  );
}

function useAsk(reply?: boolean) {
  const { ask, notify } = useEditor.getState();
  return (text: string) => {
    const answer = ask(text);
    if (reply) notify(answer);
  };
}

function Suggestions({ className, reply }: { className?: string; reply?: boolean }) {
  const send = useAsk(reply);
  return (
    <div className={cx('flex gap-1.5', className)}>
      {SUGGESTIONS.map((s) => (
        <button key={s} type="button" onClick={() => send(s)} className="tile shrink-0 !rounded-full px-3 py-1.5 text-ui text-secondary hover:bg-hover hover:text-primary active:scale-[0.97]">
          {s}
        </button>
      ))}
    </div>
  );
}

export function AskField({ reply }: { reply?: boolean }) {
  const [text, setText] = useState('');
  const send = useAsk(reply);
  return (
    <form
      data-tour="ask"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        send(text.trim());
        setText('');
      }}
      className={cx('flex min-w-0 flex-1 items-center gap-1 rounded-full p-1 pl-4 transition-shadow focus-within:ring-1 focus-within:ring-white/60', reply ? 'glass' : 'border border-line bg-black/30 shadow-well')}
    >
      <input
        aria-label="Describe a change"
        placeholder="Describe a change"
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="h-9 min-w-0 flex-1 bg-transparent text-body !outline-none placeholder:text-secondary"
      />
      <button type="submit" aria-label="Send" disabled={!text.trim()} className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-bg transition-[opacity,transform] active:scale-95 disabled:opacity-30">
        <ArrowUp size={17} aria-hidden />
      </button>
    </form>
  );
}
