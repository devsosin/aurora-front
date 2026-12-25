import { useEffect, useRef, useState } from 'react';
import styles from './route.module.css';

/** Ends before what closes a Markdown link */
const LINK = /(https?:\/\/[^\s()[\]<>"]+)/;

interface NoteProps {
  /** Of the place */
  name: string;
  text: string;
  /** An empty text deletes the note */
  onChange: (text: string) => void;
}

/** What the AI answered about a place. Its sources can be opened, and the user has the last word. */
export function Note({ name, text, onChange }: NoteProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const isEditing = draft !== null;
  const input = useRef<HTMLTextAreaElement>(null);
  const edit = useRef<HTMLButtonElement>(null);

  // The focus goes into the text, and back to the button that opened it.
  const wasEditing = useRef(false);
  useEffect(() => {
    if (isEditing) input.current?.focus();
    else if (wasEditing.current) edit.current?.focus();
    wasEditing.current = isEditing;
  }, [isEditing]);

  if (isEditing) {
    return (
      <div className={styles.note}>
        <textarea
          ref={input}
          aria-label={`${name} 메모`}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
          onKeyDown={(event) => {
            // Escape also ends the composing of a Korean syllable.
            if (event.key === 'Escape' && !event.nativeEvent.isComposing) setDraft(null);
          }}
        />
        <div className={styles.noteActions}>
          <button
            type="button"
            onClick={() => {
              setDraft(null);
              onChange(draft);
            }}
          >
            저장
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(null);
            }}
          >
            취소
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className={styles.note}>
      <p className={styles.noteText}>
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
      <div className={styles.noteActions}>
        <button
          ref={edit}
          type="button"
          aria-label={`${name} 메모 수정`}
          onClick={() => {
            setDraft(text);
          }}
        >
          수정
        </button>
        <button
          type="button"
          aria-label={`${name} 메모 삭제`}
          onClick={() => {
            onChange('');
          }}
        >
          삭제
        </button>
      </div>
    </div>
  );
}
