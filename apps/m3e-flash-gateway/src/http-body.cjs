module.exports = async function readJsonBody(req, maxBytes = 280 * 1024 * 1024) {
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > maxBytes) throw new Error('request_too_large');
    chunks.push(bytes);
  }
  // Decode once: a UTF-8 character can span arbitrary HTTP chunks.
  const raw = Buffer.concat(chunks, size).toString('utf8');
  return raw ? JSON.parse(raw) : {};
};
