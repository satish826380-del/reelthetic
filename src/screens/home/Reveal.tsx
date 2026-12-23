import { motion } from 'framer-motion';
import { cx } from '../../lib/utils';

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Words rise out of a mask, one after another, on load or (`inView`) once scrolled to. Screen readers get the
 * plain sentence. On load it is a CSS animation, so the headline shows before any code has arrived.
 */
export function RevealText({ text, delay = 0, inView }: { text: string; delay?: number; inView?: boolean }) {
  if (!inView) {
    return (
      <>
        <span className="sr-only">{text}</span>
        <span aria-hidden>
          {text.split(' ').map((w, i) => (
            <span key={i}>
              <span className="-mb-[0.18em] inline-block overflow-hidden pb-[0.18em] align-bottom">
                <span className="reveal-word" style={{ animationDelay: `${(delay + i * 0.07).toFixed(2)}s` }}>{w}</span>
              </span>{' '}
            </span>
          ))}
        </span>
      </>
    );
  }
  const to = { y: 0 };
  return (
    <>
      <span className="sr-only">{text}</span>
      <motion.span
        aria-hidden
        initial="from"
        whileInView="to"
        viewport={{ once: true, amount: 0.5 }}
        transition={{ staggerChildren: 0.07, delayChildren: delay }}
      >
        {text.split(' ').map((w, i) => (
          <span key={i}>
            {/* The padding keeps descenders inside the mask. */}
            <span className="-mb-[0.18em] inline-block overflow-hidden pb-[0.18em] align-bottom">
              <motion.span className="inline-block" variants={{ from: { y: '125%' }, to }} transition={{ duration: 0.9, ease: EASE }}>
                {w}
              </motion.span>
            </span>{' '}
          </span>
        ))}
      </motion.span>
    </>
  );
}

/** Fades up on load, without waiting for code. */
export function Rise({ delay = 0, className, children }: { delay?: number; className?: string; children: React.ReactNode }) {
  return (
    <div className={cx('rise', className)} style={{ animationDelay: `${delay}s` }}>
      {children}
    </div>
  );
}
