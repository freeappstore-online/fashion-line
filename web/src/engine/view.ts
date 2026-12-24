/** Small facts about pictures that the page needs without loading the cloth maker. */
import type { Spec } from '../lib/model';
import { cutOf } from './cut';

export interface View { yaw: number; pitch: number; /** 1 shows the whole piece */ zoom: number; /** Moves the picture, as a share of its height */ panX: number; panY: number }
export const FRONT: View = { yaw: 0, pitch: 0.03, zoom: 1, panX: 0, panY: 0 };
/** 0 first look, 1 good, 2 finished. */
export type Stage = 0 | 1 | 2;
/** Everything about a design that changes how the cloth hangs. */
export const shapeKey = (s: Spec) => JSON.stringify([s.kind, s.form, s.fabric, s.fit, s.cuff, s.front, s.hem, s.neck, s.pleats, s.sleeveStyle, s.slit, s.waist, Object.values(cutOf(s)).map((v) => Math.round(v * 10))]);
