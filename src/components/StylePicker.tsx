import { Check } from 'lucide-react';
import { useEffect } from 'react';
import { useProjectStyle } from '../store/serverRender';

/** Pick the editing style Claude should cut this project in. The choice is saved on the server project. */
export function StylePicker() {
  const { styles, styleId, error } = useProjectStyle();
  useEffect(() => {
    void useProjectStyle.getState().load();
  }, []);
  if (error && !styles) return <p className="text-2xs text-secondary">Styles: {error}</p>;
  if (!styles) return <p className="text-2xs text-secondary">Loading styles…</p>;
  if (!styles.length) return <p className="text-2xs text-secondary">No styles yet. Run npm run import:presets.</p>;
  const chosen = styles.find((s) => s.style_id === styleId);
  return (
    <div className="space-y-1.5">
      <p className="text-2xs text-secondary">Style {chosen ? `· ${chosen.name}` : '· none chosen'}</p>
      <div role="radiogroup" aria-label="Editing style" className="grid grid-cols-5 gap-1.5">
        {styles.map((s) => {
          const on = s.style_id === styleId;
          return (
            <button
              key={s.style_id}
              type="button"
              role="radio"
              aria-checked={on}
              title={`${s.name}\n\n${s.description}`}
              onClick={() => void useProjectStyle.getState().choose(on ? null : s.style_id)}
              className={`relative aspect-[9/16] overflow-hidden rounded-md bg-black ring-1 transition ${on ? 'ring-2 ring-primary' : 'ring-white/10 hover:ring-white/30'}`}
            >
              {s.preview_image_url ? (
                <img src={s.preview_image_url} alt="" className="size-full object-cover" />
              ) : (
                <span className="flex size-full items-center justify-center p-1 text-center text-[10px] leading-tight text-white/70">{s.style_id.split('-').slice(1).join(' ')}</span>
              )}
              <span className="absolute inset-x-0 bottom-0 bg-black/60 px-0.5 py-px text-center text-[9px] font-semibold uppercase text-white">{s.style_id.split('-')[0]}</span>
              {on && <Check size={12} aria-hidden className="absolute right-0.5 top-0.5 rounded-full bg-primary p-px text-white" />}
            </button>
          );
        })}
      </div>
      {chosen && <p className="text-2xs leading-snug text-secondary">{chosen.description}</p>}
      {error && <p role="alert" className="text-2xs text-secondary">{error}</p>}
    </div>
  );
}
