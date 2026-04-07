import type React from 'react';

interface ButtonProps {
  label: string;
  disabled?: boolean;
}

export function Button({ label, disabled = false }: ButtonProps): React.ReactElement {
  return { type: 'button', props: { children: label, disabled }, key: null } as unknown as React.ReactElement;
}
