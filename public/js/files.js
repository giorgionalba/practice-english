// Attachments: kept in memory only, sent with every message of the conversation.
const MAX_FILES = 5;
const MAX_TOTAL = 3 * 1024 * 1024;
const MAX_SIDE = 1568;
const RECODE_ABOVE = 700 * 1024;
const IMAGES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

export const docs = []; // { name, mime, data (base64), size }

const toBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Big photos (or formats the API does not take, when the browser can open them) become a JPEG of at most 1568 px. */
async function prepareImage(file) {
  const known = IMAGES.includes(file.type);
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch (e) { if (known) return file; throw e; }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (known && scale === 1 && file.size <= RECODE_ABOVE) { bitmap.close(); return file; }
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!jpeg) throw new Error("encode");
  return known && scale === 1 && jpeg.size >= file.size ? file : jpeg;
}

/** Adds files one by one; returns the problems as [{ key, name }]. */
export async function addFiles(files, onChange) {
  const problems = [];
  for (const file of files) {
    const name = file.name || "image";
    if (docs.length >= MAX_FILES) { problems.push({ key: "fCount", name }); break; }
    const isText = /^text\//.test(file.type) || /\.(txt|md|csv|json)$/i.test(name);
    const isImage = /^image\//.test(file.type) && file.type !== "image/svg+xml";
    if (!isText && !isImage && file.type !== "application/pdf") { problems.push({ key: "fType", name }); continue; }
    if (!file.size) { problems.push({ key: "fEmpty", name }); continue; }
    if (!isImage && file.size > MAX_TOTAL) { problems.push({ key: "fSize", name }); continue; }
    try {
      const blob = isImage ? await prepareImage(file) : file;
      const data = await toBase64(blob);
      // checked after the awaits: another batch may have been added meanwhile
      if (docs.length >= MAX_FILES) { problems.push({ key: "fCount", name }); break; }
      if (docs.reduce((n, d) => n + d.size, blob.size) > MAX_TOTAL) { problems.push({ key: "fSize", name }); continue; }
      docs.push({ name, mime: isText ? "text/plain" : blob.type, data, size: blob.size });
      onChange();
    } catch {
      problems.push({ key: isImage && !IMAGES.includes(file.type) ? "fType" : "fRead", name });
    }
  }
  return problems;
}
