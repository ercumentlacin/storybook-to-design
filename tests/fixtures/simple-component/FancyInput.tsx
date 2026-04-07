import type React from 'react';

interface FancyInputProps {
  placeholder?: string;
  value: string;
}

export const FancyInput = React.forwardRef<HTMLInputElement, FancyInputProps>(
  function FancyInput({ placeholder, value }, _ref) {
    return { type: 'input', props: { placeholder, value }, key: null } as unknown as React.ReactElement;
  }
);
