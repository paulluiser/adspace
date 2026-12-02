/* Line icons: 24px grid, 1.6 stroke, round caps — in the spirit of SF Symbols. */
import type { ReactNode } from 'react';

const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const IconOverview = () => (
  <Icon><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" /></Icon>
);
export const IconMedia = () => (
  <Icon><rect x="3.5" y="4.5" width="17" height="15" rx="3" /><circle cx="9" cy="10" r="1.6" /><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4" /></Icon>
);
export const IconPlaylist = () => (
  <Icon><path d="M4 6.5h11M4 11.5h11M4 16.5h7" /><path d="M17 14v6l4.5-3z" /></Icon>
);
export const IconLayout = () => (
  <Icon><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M14 4.5v15M14 12h6.5" /></Icon>
);
export const IconWall = () => (
  <Icon><rect x="2.5" y="4.5" width="9" height="6.5" rx="1.5" /><rect x="12.5" y="4.5" width="9" height="6.5" rx="1.5" /><rect x="2.5" y="13" width="9" height="6.5" rx="1.5" /><rect x="12.5" y="13" width="9" height="6.5" rx="1.5" /></Icon>
);
export const IconCalendar = () => (
  <Icon><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></Icon>
);
export const IconScreen = () => (
  <Icon><rect x="2.5" y="4" width="19" height="12.5" rx="2.5" /><path d="M9 20.5h6M12 16.5v4" /></Icon>
);
export const IconPlus = () => (
  <Icon><path d="M12 5v14M5 12h14" /></Icon>
);
export const IconPlay = () => (
  <Icon><path d="M7 4.5v15l12.5-7.5z" /></Icon>
);
export const IconUp = () => (
  <Icon><path d="m6 14 6-6 6 6" /></Icon>
);
export const IconDown = () => (
  <Icon><path d="m6 10 6 6 6-6" /></Icon>
);
export const IconTrash = () => (
  <Icon><path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13h9l1-13" /></Icon>
);
export const IconExternal = () => (
  <Icon><path d="M14 4.5h5.5V10M19.5 4.5 11 13" /><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" /></Icon>
);
export const IconUpload = () => (
  <Icon><path d="M12 15.5V4.5M7.5 9 12 4.5 16.5 9" /><path d="M4.5 15v3a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3" /></Icon>
);
export const IconGlobe = () => (
  <Icon><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z" /></Icon>
);
export const IconText = () => (
  <Icon><path d="M5 6.5V5h14v1.5M12 5v14M9 19h6" /></Icon>
);
export const IconClock = () => (
  <Icon><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Icon>
);
export const IconVideo = () => (
  <Icon><rect x="3" y="5.5" width="13" height="13" rx="3" /><path d="m16 10.5 5-3v9l-5-3" /></Icon>
);
