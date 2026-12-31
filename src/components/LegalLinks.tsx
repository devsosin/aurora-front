import { Link } from '@tanstack/react-router';
import styles from './LegalLinks.module.css';

/** At the end of the pages that everybody comes by */
export function LegalLinks() {
  return (
    <p className={styles.links}>
      <Link to="/terms">이용약관</Link>
      <Link to="/privacy">개인정보 처리방침</Link>
    </p>
  );
}
