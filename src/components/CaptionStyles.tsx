import { useState } from 'react';
import { CAPTION_GROUPS, CAPTION_PRESETS, layerOf, palettesOf, presetOf } from '../lib/captions';
import { TREND_SAMPLES } from '../lib/trendCaptions';
import { warmMatte } from '../lib/matte';
import { useEditor } from '../store/editor';
import { useJobs } from '../store/jobs';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { IconButton } from './ui/IconButton';
import { Segmented } from './ui/Segmented';
import { Switch } from './ui/Switch';
import { Range } from './ui/Slider';
import { cx } from '../lib/utils';
import type { CaptionStyle, Clip } from '../types';
import { CaptionSample } from './CaptionText';

interface Props {
  value?: CaptionStyle;
  color?: string;
  onPick: (style: CaptionStyle) => void;
  onColor: (color: string) => void;
}

/** What each sample card says, picked so the look reads at a glance. */
export const SAMPLES = {
  ...(TREND_SAMPLES as Record<CaptionStyle, string>),
  sandwich: 'this skill makes *premium* talking head videos',
  'sandwich-ice': 'this skill makes *premium* talking head videos',
  'sandwich-midnight': 'this skill makes *premium* talking head videos',
  hook: 'I put these 2 *luxury* properties',
  punch: 'I can *assure* you,',
  oneword: 'here’s the thing nobody tells you',
  subtitle: 'we cut their costs in half',
  keyword: 'and I built *Win Payment* for',
  pill: 'why is bipolar disorder',
  name: 'my name is Maya Chen',
  broll: 'look at this *skyline*',
} satisfies Partial<Record<CaptionStyle, string>> as Record<CaptionStyle, string>;

/** The caption looks to choose from, by family, plus an accent for those that offer one. */
export function CaptionStyles({ value, color, onPick, onColor }: Props) {
  const [family, setFamily] = useState(presetOf(value).group);
  const palettes = palettesOf(value);
  const current = palettes.find((p) => p.id === color)?.id ?? palettes[0]?.id;
  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2">
        <span className="label shrink-0">Collection</span>
        <select aria-label="Style collection" className="field h-11 min-w-0 flex-1 md:h-9" value={family} onChange={(e) => setFamily(e.target.value)}>
          {CAPTION_GROUPS.map((group) => <option className="bg-panel" key={group}>{group}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        {CAPTION_PRESETS.filter((p) => p.group === family).map((p) => (
          <StyleCard key={p.id} id={p.id} name={p.name} color={value === p.id ? color : undefined} active={value === p.id} onPick={() => onPick(p.id)} />
        ))}
      </div>
      {palettes.length > 1 && (
        <div className="flex items-center justify-between">
          <span className="label">Accent</span>
          <div className="flex gap-1.5">
            {palettes.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-label={`${p.id} accent`}
                title={p.id}
                aria-pressed={current === p.id}
                onClick={() => onColor(p.id)}
                className={cx('size-6 rounded-full border-2 transition-transform hover:scale-110', current === p.id ? 'border-white ring-1 ring-black' : 'border-transparent')}
                style={{ background: `linear-gradient(${p.stops.join(', ')})` }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StyleCard({ id, name, color, active, onPick }: { id: CaptionStyle; name: string; color?: string; active: boolean; onPick: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      type="button"
      aria-label={`${name} caption style`}
      aria-pressed={active}
      onClick={onPick}
      onPointerEnter={(e) => setHover(e.pointerType === 'mouse')}
      onPointerLeave={() => setHover(false)}
      className={cx(
        'overflow-hidden rounded-card border bg-[radial-gradient(circle_at_50%_40%,#4a423a,#1a1714)] transition-[border-color,transform] hover:scale-[1.02] active:scale-[0.98]',
        active ? 'border-accent' : 'border-line hover:border-white/40',
      )}
    >
      <CaptionSample text={SAMPLES[id]} style={id} color={color} playing={hover} />
      <span className={cx('block bg-black/45 py-1 text-2xs', active ? 'text-primary' : 'text-secondary')}>{name}</span>
    </button>
  );
}

export function CaptionScope() {
  const scope = useJobs((s) => s.captionScope);
  return (
    <Segmented
      label="Caption formatting"
      options={['all', 'one'] as const}
      names={{ all: 'Whole video', one: 'This caption' }}
      value={scope}
      onChange={(captionScope) => useJobs.setState({ captionScope })}
      className="min-w-[170px] flex-1 [&_button]:!px-2 [&_button]:text-xs"
    />
  );
}

/** Keep the layer and its scope visible above the scrolling caption tools. */
export function CaptionLayerControls({ clip }: { clip?: Clip }) {
  const clips = useEditor((s) => s.clips);
  const many = clips.filter((c) => c.track === 'text').length > 1;
  const scope = useJobs((s) => s.captionScope);
  const toggle = (behind: boolean) => {
    if (!clip) return;
    const { set, styleCaptions, updateClip } = useEditor.getState();
    set({ playing: false });
    if (behind) void warmMatte();
    const layer = behind ? 'behind' : 'front';
    if (scope === 'all') styleCaptions({ layer });
    else updateClip(clip.id, { layer });
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
      {clip && (
        <div className="grow">
          <Switch label="Behind speaker" checked={layerOf(clip) === 'behind'} onChange={toggle} />
        </div>
      )}
      {many && <CaptionScope />}
    </div>
  );
}

/** The library also shows adjustments when a caption is available. */
export function CaptionControls({ selected, onAdd }: { selected: Clip | null; onAdd?: (style: CaptionStyle) => void }) {
  const { updateClip, styleCaptions } = useEditor.getState();
  const first = useEditor((s) => s.clips.find((c) => c.track === 'text'));
  const all = useJobs((s) => s.captionScope === 'all');
  const shown = selected ?? (all ? first : undefined);
  const [next, setNext] = useState<CaptionStyle>('sandwich');

  const apply = (patch: Partial<Clip>) => {
    useEditor.setState({ playing: false });
    if (all && shown) styleCaptions(patch);
    else if (selected) updateClip(selected.id, patch);
  };
  return (
    <div className="space-y-3">
      {onAdd && <CaptionLayerControls clip={shown} />}
      {!shown && <p className="text-ui text-secondary">Pick a style to add a caption at the playhead.</p>}
      <CaptionStyles
        value={shown ? shown.captionStyle : next}
        color={shown?.color}
        onPick={(captionStyle) => {
          if (shown) return apply({ captionStyle });
          useEditor.setState({ playing: false });
          setNext(captionStyle);
          onAdd?.(captionStyle);
        }}
        onColor={(color) => apply({ color })}
      />
      {onAdd && shown && <CaptionAdjustments clip={shown} />}
    </div>
  );
}

export function CaptionAdjustments({ clip }: { clip: Clip }) {
  const all = useJobs((s) => s.captionScope === 'all');
  const style = clip.captionStyle;
  const y = Math.round(clip.transform.y);
  const anchor = presetOf(style).anchor[1] * 100;
  const top = Math.round(6 - anchor);
  const bottom = Math.round(92 - anchor);

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <span className="label">Position</span>
          <div className="flex items-center gap-1">
            <IconButton icon={ChevronUp} label="Move captions up" size="sm" onClick={() => useEditor.getState().placeCaptions(Math.max(top, y - 2), all ? undefined : clip.id)} />
            <IconButton icon={ChevronDown} label="Move captions down" size="sm" onClick={() => useEditor.getState().placeCaptions(Math.min(bottom, y + 2), all ? undefined : clip.id)} />
            {/* Always takes its space, so the arrows don't jump when it appears. */}
            <button type="button" disabled={y === 0} className={cx('rounded-full px-2 py-1 text-2xs text-secondary transition-colors hover:bg-raised hover:text-primary', y === 0 && 'invisible')} onClick={() => useEditor.getState().placeCaptions(0, all ? undefined : clip.id)}>
              Reset
            </button>
          </div>
        </div>
        <Range
          label={all ? 'Height of every caption' : 'Height of this caption'}
          value={y}
          min={top}
          max={bottom}
          step={1}
          valueText={y === 0 ? 'Where the style puts it' : y < 0 ? `${-y}% higher` : `${y}% lower`}
          onChange={(v) => useEditor.getState().placeCaptions(v, all ? undefined : clip.id)}
        />
        <div className="flex justify-between text-2xs text-secondary">
          <span>Top</span>
          <span>Bottom</span>
        </div>
      </div>
    </div>
  );
}
