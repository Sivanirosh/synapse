import { useId, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { useInterfaceText } from "../app/locale";
import { Icon, type IconName } from "../components/Icon";
import type { StudyContextSummary } from "../data/model";

export type CreateDeckHandler = (input: {
  readonly name: string;
  readonly studyLanguage?: string;
}) => Promise<StudyContextSummary>;

export function DeckCreateForm({
  onCreateDeck,
  onCreated,
  className = "deck-create",
  style,
  idPrefix,
  labelClassName,
  inputClassName,
  placeholder,
  buttonClassName = "btn btn--accent",
  buttonIcon = "library",
  showButtonText = true,
  autoFocus = false
}: {
  readonly onCreateDeck: CreateDeckHandler;
  readonly onCreated?: (deck: StudyContextSummary) => void | Promise<void>;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly idPrefix?: string;
  readonly labelClassName?: string;
  readonly inputClassName?: string;
  readonly placeholder?: string;
  readonly buttonClassName?: string;
  readonly buttonIcon?: IconName;
  readonly showButtonText?: boolean;
  readonly autoFocus?: boolean;
}) {
  const text = useInterfaceText();
  const generatedId = useId();
  const fieldId = `${idPrefix ?? generatedId}-deck-name`;
  const [deckName, setDeckName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function createDeck() {
    const name = deckName.trim();
    if (name.length === 0) return;
    setPending(true);
    setError(null);
    try {
      const deck = await onCreateDeck({ name, studyLanguage: "en" });
      setDeckName("");
      await onCreated?.(deck);
      toast.success(text.message("home.createDeckSuccess", { name }));
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : text.message("home.createDeckError");
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      className={className}
      style={style}
      onSubmit={(event) => {
        event.preventDefault();
        void createDeck();
      }}
    >
      <label htmlFor={fieldId} className={labelClassName}>{text.message("home.deckName")}</label>
      <div className="deck-create__row">
        <input
          id={fieldId}
          className={inputClassName}
          value={deckName}
          onChange={(event) => setDeckName(event.target.value)}
          placeholder={placeholder ?? text.message("home.deckNamePlaceholder")}
          autoFocus={autoFocus}
        />
        <button type="submit" className={buttonClassName} disabled={pending || deckName.trim().length === 0}>
          <Icon name={buttonIcon} size={16} />
          <span className={showButtonText ? undefined : "sr-only"}>{text.message("home.createDeck")}</span>
        </button>
      </div>
      {error && <p className="deck-create__error" role="alert">{error}</p>}
    </form>
  );
}
