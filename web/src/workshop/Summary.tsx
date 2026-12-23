import { readStructured, type StructuredKind } from '../lib/structured';
import { useText } from '../lib/i18n';
import { fmt } from './i18n';
import { byKind } from './model';

export default function Summary({ kind, raw }: { kind: StructuredKind; raw: string }) {
  const { lang } = useText();
  const { t, date } = fmt(lang);
  const { values } = readStructured(kind, raw);
  function display(field: keyof typeof values) {
    const raw = values[field];
    if (raw && (field === 'start' || field === 'end')) {
      const ms = Date.parse(raw + ':00Z');
      if (Number.isFinite(ms)) return date(ms, 'UTC');
    }
    return raw;
  }
  return (
    <dl className="grid gap-3">
      {byKind[kind].map(
        (field) =>
          values[field] && (
            <div key={field}>
              <dt className="text-sm text-text-2">{t(field === 'email' ? 'emailField' : field)}</dt>
              <dd className="whitespace-pre-wrap break-words">{display(field)}</dd>
            </div>
          ),
      )}
    </dl>
  );
}
