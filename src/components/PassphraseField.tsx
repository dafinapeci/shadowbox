// A passphrase input that browsers do not offer to save. A saved passphrase would open her
// evidence for anyone with the phone, and two of them would show that there is a second space.

interface Props {
  id: string;
  label: string;
  help?: string;
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
}

export function PassphraseField({ id, label, help, value, onChange, autoFocus }: Props) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {/* Chrome still offers to save with "off". It does not with "one-time-code". */}
      <input id={id} type="password" autoComplete="one-time-code" autoFocus={autoFocus} value={value}
        aria-describedby={help ? `${id}-help` : undefined} onChange={(e) => onChange(e.target.value)} />
      {help && <span id={`${id}-help`} className="help">{help}</span>}
    </div>
  );
}
