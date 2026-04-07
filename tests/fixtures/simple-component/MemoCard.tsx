import type React from 'react';

interface MemoCardProps {
  title: string;
  subtitle?: string;
}

function MemoCardBase({ title, subtitle }: MemoCardProps): React.ReactElement {
  return { type: 'div', props: { children: [title, subtitle] }, key: null } as unknown as React.ReactElement;
}

export const MemoCard = React.memo(MemoCardBase);
