// The two ways to the login: in the header, and under the list of trips.
import { Link } from '@tanstack/react-router';
import { LOGIN_ENDED } from '../features/account/messages';
import { useAccount } from '../lib/trip/store';
import { login } from './install/login';
import styles from './LoginLinks.module.css';

export function LoginEntry() {
  const isLoggedIn = useAccount()?.isLoggedIn ?? false;
  if (!login.isAvailable() || isLoggedIn) return null;
  return (
    <Link className={styles.entry} to="/login">
      로그인
    </Link>
  );
}

/** Not while logged in: then the trips may well be in the account. */
export function LoginOffer() {
  const account = useAccount();
  if (!login.isAvailable() || account?.isLoggedIn) return null;
  return (
    <div className={styles.offer}>
      <p>{account ? LOGIN_ENDED : '일정은 이 기기에만 있어요.'}</p>
      <Link to="/login">{account ? '로그인' : '로그인하고 다른 기기에서도 보기'}</Link>
    </div>
  );
}
