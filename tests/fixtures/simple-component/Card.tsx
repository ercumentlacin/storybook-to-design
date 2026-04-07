import type React from 'react';

interface CardProps {
  title: string;
  children?: React.ReactNode;
}

export function Card({ title, children }: CardProps): React.ReactElement {
  return { type: 'div', props: { children: [title, children] }, key: null } as unknown as React.ReactElement;
}
