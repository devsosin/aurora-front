import styles from './route.module.css';

/** Ends before what closes a Markdown link */
const LINK = /(https?:\/\/[^\s()[\]<>"]+)/;

/** What the AI answered about a place. Its sources can be opened. */
export function Note({ text }: { text: string }) {
  return (
    <p className={styles.note}>
      {text.split(LINK).map((part, i) =>
        i % 2 ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </p>
  );
}
