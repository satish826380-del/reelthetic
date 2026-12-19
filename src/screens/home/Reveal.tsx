import { motion } from 'framer-motion';

const EASE = [0.16, 1, 0.3, 1] as const;

/** Words rise out of a mask, one after another. Screen readers get the plain sentence. */
export function RevealText({ text, delay = 0, inView }: { text: string; delay?: number; inView?: boolean }) {
  const to = { y: 0 };
  return (
    <>
      <span className="sr-only">{text}</span>
      <motion.span
        aria-hidden
        initial="from"
        {...(inView ? { whileInView: 'to', viewport: { once: true, amount: 0.5 } } : { animate: 'to' })}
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

/** Fades up on load. */
export function Rise({ delay = 0, className, children }: { delay?: number; className?: string; children: React.ReactNode }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay, ease: EASE }}>
      {children}
    </motion.div>
  );
}
