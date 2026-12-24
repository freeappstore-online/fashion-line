/** Size names and the body measurements people can change. Kept apart from the pattern library so screens stay light. */
import type { Form } from '../lib/model';

export const SIZE_NAMES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'] as const;
export type Size = (typeof SIZE_NAMES)[number];
/** Chest of the body each size is cut for, cm. */
export const CHEST: Record<Form, Record<Size, number>> = {
  women: { XS: 80, S: 84, M: 88, L: 94, XL: 100, XXL: 108, '3XL': 116 },
  men: { XS: 88, S: 94, M: 100, L: 106, XL: 112, XXL: 120, '3XL': 128 },
};
/** The measurements a person can change by hand. The rest follow from the size. */
export const BODY_KEYS = ['chest', 'waist', 'hips', 'seat', 'neck', 'shoulderToShoulder', 'hpsToWaistBack', 'shoulderToWrist', 'biceps', 'wrist', 'waistToFloor', 'inseam'] as const;
export type BodyKey = (typeof BODY_KEYS)[number];
export const BODY_NAMES: Record<BodyKey, string> = {
  chest: 'Chest', waist: 'Waist', hips: 'High hip', seat: 'Hip, fullest part', neck: 'Neck', shoulderToShoulder: 'Shoulder to shoulder', hpsToWaistBack: 'Neck to waist, back', shoulderToWrist: 'Shoulder to wrist', biceps: 'Upper arm', wrist: 'Wrist', waistToFloor: 'Waist to floor', inseam: 'Inside leg',
};
export const BODY_LIMITS: Record<BodyKey, [number, number]> = {
  chest: [70, 150], waist: [52, 145], hips: [70, 155], seat: [74, 160], neck: [28, 52], shoulderToShoulder: [32, 56], hpsToWaistBack: [34, 56], shoulderToWrist: [46, 74], biceps: [20, 52], wrist: [12, 24], waistToFloor: [84, 125], inseam: [60, 98],
};
/** How the person wants patterns made. */
export interface Fitting { size: Size | 'own'; own: Partial<Record<BodyKey, number>>; seam: number; unit: 'cm' | 'in'; paper: 'A4' | 'Letter' | 'A0' }
export const FITTING: Fitting = { size: 'M', own: {}, seam: 1, unit: 'cm', paper: 'A4' };
