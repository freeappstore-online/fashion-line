/** Shrinks a chosen picture so it can live inside a saved piece. It never leaves the device. */
export async function shrink(file: File, solid = false): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((done, fail) => { img.onload = () => done(); img.onerror = () => fail(new Error('This file is not a picture the app can open.')); img.src = url; });
    if (!img.naturalWidth) throw new Error('This file is not a picture the app can open.');
    for (const size of [900, 640, 420]) {
      const k = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const pen = c.getContext('2d')!;
      pen.drawImage(img, 0, 0, c.width, c.height);
      const see = !solid && (file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/svg+xml');
      const out = c.toDataURL(see ? 'image/png' : 'image/jpeg', 0.85);
      if (out.length < 900_000) return out;
    }
    throw new Error('This picture is too detailed to keep. Try a smaller one.');
  } finally { URL.revokeObjectURL(url); }
}
