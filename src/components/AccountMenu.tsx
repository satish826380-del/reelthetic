import { CircleHelp, FilePlus2, House, LogOut, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { clearSaved } from '../lib/autosave';
import { go } from '../lib/router';
import { useSession } from '../store/session';
import { Popover } from './ui/Popover';

export function AccountMenu() {
  const user = useSession((s) => s.user);
  if (!user) return null;
  return (
    <Popover
      label="Account"
      width={220}
      trigger={(p) => (
        <button type="button" aria-label="Account" title={user.name} className="btn-glass size-9 !px-0 text-body !font-semibold" {...p}>
          {user.name[0]?.toUpperCase()}
        </button>
      )}
    >
      {(close) => <Menu close={close} />}
    </Popover>
  );
}

function Menu({ close }: { close: () => void }) {
  const user = useSession((s) => s.user)!;
  const { signOut, startTour } = useSession.getState();
  // Starting over clears the saved project, so it asks first, here in the menu.
  const [asking, setAsking] = useState(false);
  const run = (fn: () => void) => () => {
    close();
    fn();
  };

  if (asking)
    return (
      <div role="alertdialog" aria-label="Start a new reel" className="space-y-3 p-2.5">
        <p className="text-ui text-secondary">This clears the current edit and the videos you imported from this browser.</p>
        <div className="flex gap-2">
          <button type="button" autoFocus className="btn-outline h-9 flex-1" onClick={() => setAsking(false)}>
            Cancel
          </button>
          <button type="button" className="btn-primary h-9 flex-1" onClick={() => void clearSaved().then(() => location.reload())}>
            Start new
          </button>
        </div>
      </div>
    );

  return (
    <>
      <div className="px-2.5 pb-2 pt-1.5">
        <p className="truncate text-body font-medium">{user.name}</p>
        <p className="truncate text-ui text-secondary">{user.email}</p>
      </div>
      <Item icon={House} onClick={run(() => go('home'))}>Home</Item>
      <Item icon={FilePlus2} onClick={() => setAsking(true)}>Start a new reel</Item>
      <Item icon={CircleHelp} onClick={run(startTour)}>How it works</Item>
      <Item icon={LogOut} onClick={run(() => { go('home'); signOut(); })}>Sign out</Item>
    </>
  );
}

function Item({ icon: Icon, children, onClick }: { icon: LucideIcon; children: string; onClick: () => void }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} className="flex h-9 w-full items-center gap-2.5 rounded-[12px] px-2.5 text-ui text-secondary transition-colors hover:bg-hover hover:text-primary focus-visible:bg-hover focus-visible:text-primary focus-visible:outline-none">
      <Icon size={15} strokeWidth={1.75} aria-hidden />
      {children}
    </button>
  );
}
