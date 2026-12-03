import type * as React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** filled = the one primary action per view; tinted = secondary emphasis; gray = default; plain = text-only; destructive = delete/unpair. */
  variant?: 'filled' | 'tinted' | 'gray' | 'plain' | 'destructive';
  size?: 'sm' | 'md' | 'lg';
  /** A 16px line icon. With no children the button becomes a 32px circle; give it aria-label. */
  icon?: React.ReactNode;
}
export declare function Button(props: ButtonProps): React.ReactElement;

export interface SegmentedControlProps<T extends string = string> {
  options: { value: T; label: React.ReactNode }[];
  value: T;
  onChange?: (value: T) => void;
  /** Accessible name for the group. */
  label?: string;
}
export declare function SegmentedControl<T extends string>(props: SegmentedControlProps<T>): React.ReactElement;

export interface SwitchProps { checked: boolean; onChange?: (checked: boolean) => void; label?: React.ReactNode }
export declare function Switch(props: SwitchProps): React.ReactElement;

export interface StatusPillProps {
  status?: 'online' | 'warning' | 'offline' | 'idle';
  /** Overrides the default word ("Online", "Offline"...). Always keep a word; color is never the only signal. */
  children?: React.ReactNode;
}
export declare function StatusPill(props: StatusPillProps): React.ReactElement;

export interface GroupedListProps { header?: React.ReactNode; footer?: React.ReactNode; children?: React.ReactNode }
export declare function GroupedList(props: GroupedListProps): React.ReactElement;

export interface ListRowProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  detail?: React.ReactNode;
  leading?: React.ReactNode;
  accessory?: React.ReactNode;
  /** Makes the row a button with a chevron. */
  onClick?: () => void;
}
export declare function ListRow(props: ListRowProps): React.ReactElement;

export interface TextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> { label?: React.ReactNode; multiline?: boolean }
export declare function TextField(props: TextFieldProps): React.ReactElement;

declare global {
  interface Window {
    InfoDotNet: {
      Button: typeof Button; SegmentedControl: typeof SegmentedControl; Switch: typeof Switch; StatusPill: typeof StatusPill;
      GroupedList: typeof GroupedList; ListRow: typeof ListRow; TextField: typeof TextField;
    };
  }
}
