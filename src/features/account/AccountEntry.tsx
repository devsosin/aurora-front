// The way into the account in the header, after a login, and the windows behind it.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { login } from '../../components/install/login';
import { useAccount } from '../../lib/trip/store';
import { useSync } from '../../lib/trip/sync';
import { AccountMenu } from './AccountMenu';
import styles from './accountMenu.module.css';
import { ConsentDialog } from './ConsentDialog';
import { DeleteDialog, LogoutDialog } from './LeaveDialogs';
import { PasswordDialog } from './PasswordDialog';

export type AccountWindow = 'menu' | 'ad' | 'change' | 'logout' | 'delete';

/** Something is only on this device and stays so for now. */
const UNSAVED = ['offline', 'failed', 'limit', 'outdated'];

export function AccountEntry() {
  const account = useAccount();
  const { status } = useSync();
  // With the account that it was opened for: nothing comes back for another one.
  const [opened, setOpened] = useState<{ view: AccountWindow; accountId: number } | null>(null);
  const view = opened && opened.accountId === account?.accountId ? opened.view : null;
  const button = useRef<HTMLButtonElement>(null);
  /** The button again, as state: the menu opens below it. */
  const [at, setAt] = useState<Element>();
  const hadWindow = useRef(false);
  // The row that had the focus before the window is gone with the menu.
  useEffect(() => {
    if (!view && hadWindow.current && document.activeElement === document.body) {
      button.current?.focus();
    }
    hadWindow.current = view !== null;
  }, [view]);

  // A login that ends under an open window leaves it there, to say what happened.
  if (!login.isAvailable() || !account || !(account.isLoggedIn || view)) return null;
  const { accountId } = account;
  const open = (next: AccountWindow) => {
    setOpened({ view: next, accountId });
  };
  const close = () => {
    setOpened(null);
  };
  const isUnsaved = status !== null && UNSAVED.includes(status);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={styles.entry}
        aria-label={isUnsaved ? '내 계정, 저장하지 못한 일정이 있어요' : '내 계정'}
        aria-haspopup="dialog"
        onClick={(event) => {
          setAt(event.currentTarget);
          open('menu');
        }}
      >
        <Icon name="user" />
        {isUnsaved && <span className={styles.dot} />}
      </button>
      {view === 'menu' && <AccountMenu account={account} at={at} onOpen={open} onClose={close} />}
      {view === 'ad' && <ConsentDialog accountId={accountId} onClose={close} />}
      {view === 'change' && <PasswordDialog accountId={accountId} onClose={close} />}
      {view === 'logout' && <LogoutDialog accountId={accountId} onClose={close} />}
      {view === 'delete' && <DeleteDialog accountId={accountId} onClose={close} />}
    </>
  );
}
