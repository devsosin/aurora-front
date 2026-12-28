import { Dialog, dialogActions } from './Dialog';
import { ask, useChoice } from './choice';
import { Button } from './ui';

/** Shows the question that is asked. */
export function ChoiceView() {
  const choice = useChoice();
  if (!choice) return null;
  return (
    <Dialog
      title={choice.title}
      onClose={() => {
        ask(null);
      }}
    >
      <p>{choice.text}</p>
      <div className={dialogActions}>
        {choice.options.map(({ label, run }) => (
          <Button
            key={label}
            onClick={() => {
              ask(null);
              run();
            }}
          >
            {label}
          </Button>
        ))}
      </div>
    </Dialog>
  );
}
