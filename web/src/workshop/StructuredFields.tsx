import { useState } from 'react';
import { readStructured, type StructuredKind } from '../lib/structured';
import { useText } from '../lib/i18n';
import { EditorFields, Action } from './ui';
import { emptyValues, makeDraft, encodeDraft, type Draft } from './model';
import { fmt } from './i18n';
import './style.css';

export default function StructuredFields({
  kind,
  raw,
  onValue,
  previous,
  onDraft,
}: {
  kind: StructuredKind;
  raw: string;
  onValue: (s: string) => void;
  previous?: Draft;
  onDraft?: (d: Draft) => void;
}) {
  const { lang } = useText();
  const { t } = fmt(lang);
  const [draft, update] = useState<Draft>(
    () =>
      previous ?? {
        ...makeDraft(kind, emptyValues(kind)),
        ...(raw ? readStructured(kind, raw) : {}),
      },
  );
  return (
    <div className="qwf inline-qr-fields">
      <EditorFields
        draft={draft}
        t={t}
        set={(values) => {
          const next = { ...draft, values };
          update(next);
          onDraft?.(next);
          onValue(encodeDraft(next).payload);
        }}
      />
      <p className="hint">
        <Action t={t} kind={kind} />
      </p>
    </div>
  );
}
