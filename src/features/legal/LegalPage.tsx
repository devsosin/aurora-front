import { Link, useRouter } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import { useShowOnMap } from '../../components/mapStage';
import { usePanelPage } from '../../components/panel';
import { backLink } from '../../components/ui';
import { usePageTitle } from '../../components/usePageTitle';
import styles from './legal.module.css';

interface LegalPageProps {
  title: string;
  /** What comes before the first section */
  children: ReactNode;
  sections: { title: string; body: ReactNode }[];
  /** With a list of the sections at the top */
  hasContents?: boolean;
}

/** A long text with a heading for each section that a link can lead to: `#section-3` */
export function LegalPage({ title, children, sections, hasContents }: LegalPageProps) {
  usePageTitle(title);
  usePanelPage(`legal|${title}`, { title, restores: true });
  // Nothing of its own: the map stays where it is.
  useShowOnMap({ frame: '' });
  return (
    <>
      <Back />
      <article className={styles.text}>
        <h1 tabIndex={-1}>{title}</h1>
        {children}
        {hasContents && (
          <nav className={styles.contents} aria-label="목차">
            <ul>
              {sections.map((section, index) => (
                <li key={section.title}>
                  {/* Replaced: the way back leads out of the text, not through its sections. */}
                  <Link to="." hash={idOf(index)} replace>
                    {section.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {sections.map((section, index) => (
          <section key={section.title} aria-labelledby={idOf(index)}>
            <h2 id={idOf(index)}>{section.title}</h2>
            {section.body}
          </section>
        ))}
      </article>
    </>
  );
}

const idOf = (index: number) => `section-${index + 1}`;

/** To the page before this one. Opened by its address, there is none. */
function Back() {
  const router = useRouter();
  const label = (
    <>
      <Icon name="back" />
      뒤로
    </>
  );
  return router.history.canGoBack() ? (
    <button
      type="button"
      className={backLink}
      onClick={() => {
        router.history.back();
      }}
    >
      {label}
    </button>
  ) : (
    <Link className={backLink} to="/">
      {label}
    </Link>
  );
}

interface CardsProps {
  heads: string[];
  rows: string[][];
}

/** A table with a card for each row: the panel is too narrow for its columns. */
export function Cards({ heads, rows }: CardsProps) {
  return rows.map((row) => (
    <dl key={row[0]} className={styles.card}>
      {row.map((cell, column) => (
        <div key={heads[column]}>
          <dt>{heads[column]}</dt>
          <dd>{cell}</dd>
        </div>
      ))}
    </dl>
  ));
}
