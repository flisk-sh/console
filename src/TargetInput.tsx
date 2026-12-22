// One box for a website or a repository, with its button.
import { useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { InputGroup } from '@astryxdesign/core/InputGroup';
import { TextInput } from '@astryxdesign/core/TextInput';
import type { Target } from './api.ts';
import { readTarget } from './target.ts';

interface Props {
  label: string; description?: string; placeholder: string; button: string; size?: 'md' | 'lg'; want?: 'site' | 'repo'; hasAutoFocus?: boolean;
  onTarget: (t: Target) => void | Promise<void>;
}

export function TargetInput({ label, description, placeholder, button, size = 'md', want, hasAutoFocus, onTarget }: Props) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const submit = async () => {
    const t = readTarget(text, want);
    if (t.error !== undefined) { setError(t.error); return; }
    setError('');
    setIsBusy(true);
    try { await onTarget(t); } finally { setIsBusy(false); }
  };
  return (
    <InputGroup label={label} description={description} size={size} status={error ? { type: 'error', message: error } : undefined}>
      <TextInput label={label} isLabelHidden placeholder={placeholder} value={text} width="100%" onChange={(v) => { setText(v); setError(''); }} onEnter={() => { void submit(); }}
        hasAutoFocus={hasAutoFocus} autoComplete="url" autoCapitalize="none" hasAutoCorrect={false} hasSpellCheck={false} inputMode="url" enterKeyHint="go" />
      <Button variant="primary" label={button} isLoading={isBusy} onClick={() => { void submit(); }} />
    </InputGroup>
  );
}
