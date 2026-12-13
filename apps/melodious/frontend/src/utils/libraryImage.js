const WEBP_TYPE = 'image/webp';
const WEBP_QUALITY = 0.82;
const COMPRESSIBLE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);

// Keep uploads working even when an image or the browser's encoder is unsupported.
export async function prepareLibraryImage(blob, filename, maxEdge = 512) {
    const original = { blob, filename };
    if (!COMPRESSIBLE_TYPES.has(blob.type) || /\.apng$/i.test(filename)) {
        return original;
    }

    let image;
    try {
        image = await createImageBitmap(blob);
        const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));

        const ctx = canvas.getContext('2d');
        if (!ctx) return original;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

        const webp = await new Promise(resolve => canvas.toBlob(resolve, WEBP_TYPE, WEBP_QUALITY));
        if (webp?.type !== WEBP_TYPE || webp.size >= blob.size) return original;

        return { blob: webp, filename: filename.replace(/\.[^./]+$/, '') + '.webp' };
    } catch {
        return original;
    } finally {
        image?.close();
    }
}
