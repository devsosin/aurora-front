import type { CSSProperties } from 'react';

const DAY_COLORS = ['#0A7A80', '#6A58C2', '#2D6DB5', '#AD4A88', '#35794D'] as const;

/** Of a day in the list, on its line and on its pins. Days count from 0. */
export const dayColor = (day: number) => DAY_COLORS[day % DAY_COLORS.length] ?? DAY_COLORS[0];

/** Someone else's route has one colour, which is not that of the first day. */
export const PREVIEW_COLOR = DAY_COLORS[1];

export const colorVar = (color: string) => ({ '--day': color }) as CSSProperties;
