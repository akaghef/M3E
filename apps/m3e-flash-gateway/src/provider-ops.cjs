const crypto = require('node:crypto');
const ORIGIN = 'https://mapify.so';
const validId = s => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(s);
module.exports = async function operation(ses, action, body) {
  async function request(endpoint, { method = 'POST', data, form, stream = false, timeout = 90000 } = {}) {
    try {
    const r = await ses.fetch(new URL(endpoint, ORIGIN).href, {
      method, credentials: 'include', headers: { Origin: ORIGIN, Referer: ORIGIN + '/ja/app/all', ...(form ? {} : { 'Content-Type': 'application/json' }), ...(stream ? { Accept: 'text/event-stream' } : {}) },
      ...(method === 'GET' ? {} : { body: form || JSON.stringify(data || {}) }), signal: AbortSignal.timeout(timeout),
    });
    if (stream && r.ok) {
      // This only drains the HTTP transport. n8n owns observation and terminal decisions.
      r.text().catch(() => {});
      return { upstream_status: r.status, data: { accepted: true } };
    }
    const text = await r.text();
    let parsed; try { parsed = JSON.parse(text); } catch { return { upstream_status: r.status, error: 'upstream_non_json' }; }
    return { upstream_status: r.status, data: parsed };
    } catch(e) {e.transport={kind:['TimeoutError','AbortError'].includes(e.name)?'timeout':'network',timeout_ms:timeout};throw e;}
  }
  if (action === 'auth' || action === 'history') {
    const r = await request('/api/history/list-user-files', { data: {} });
    if (action === 'history') return r;
    const authenticated = r.upstream_status === 200 && Array.isArray(r.data?.data?.files || r.data?.data);
    if (authenticated) await ses.cookies.flushStore();
    return { authenticated, upstream_status: r.upstream_status };
  }
  if (action === 'query') {
    if (!validId(body.taskId)) throw new Error('invalid_task_id');
    return request('/api/aigc/summarize-task/query?taskId=' + encodeURIComponent(body.taskId), { method: 'GET' });
  }
  if (action === 'download') {
    if (!validId(body.fileId) || !['content.json', 'metadata.json', 'chatlog.json'].includes(body.subFilename)) throw new Error('invalid_download');
    return request('/api/history/download-user-file', { data: body });
  }
  if (action === 'submit') return request('/api/aigc/summarize-task/agentic', { data: body });
  if (action === 'submit-media') {
    const allowed = ['model','language','taskId','fileHash','fileId','mimeType','duration','taskMode','link','linkType','customPrompt','displayMode','includeTranscriptTimestamps'];
    const params = new URLSearchParams(Object.entries(body).filter(([k,v]) => allowed.includes(k) && v != null).map(([k,v]) => [k, String(v)]));
    return request('/api/aigc/summarize-task/new?' + params, { form: new FormData(), stream: true, timeout: 600000 });
  }
  if (action === 'prepare-link') return request('/api/aigc/prepare-link-content', { data: { link: body.url, client: 'web' } });
  if (action === 'prepare-video-link') return request('/api/aigc/prepare-video-link-content', { data: { link: body.url } });
  if (action === 'upload-document' || action === 'upload-media') {
    if (!body.base64 || typeof body.filename !== 'string' || !body.mimeType) throw new Error('invalid_upload');
    const bytes = Buffer.from(body.base64, 'base64');
    if (bytes.length > 200 * 1024 * 1024) throw new Error('input_too_large');
    if (action === 'upload-document') {
      const form = new FormData(); form.append('file', new Blob([bytes], { type: body.mimeType }), body.filename);
      return request('/api/aigc/prepare-file-content', { form, timeout: 300000 });
    }
    const ext = body.filename.match(/\.([a-zA-Z0-9]+)$/)?.[1] || '';
    const fileId = crypto.createHash('sha256').update(bytes).digest('hex') + (ext ? '.' + ext : '');
    const query = new URLSearchParams({ fileId, fileHash: fileId, filename: body.filename });
    const r = await request('/api/aigc/summarize-task/get-upload-url?' + query, { method: 'GET' });
    if (r.upstream_status !== 200 || r.data?.errorCode || !r.data?.data) return r;
    const d = r.data.data;
    if (d.url) {
      const url = new URL(d.url); if (url.protocol !== 'https:') throw new Error('invalid_upload_url');
      // Presigned URL is supplied by Mapify for this upload; no session credentials are sent to storage.
      const put = await fetch(url.href, { method: 'PUT', body: bytes, headers: { 'Content-Type': body.mimeType }, signal: AbortSignal.timeout(300000) });
      if (!put.ok) return { upstream_status: put.status, error: 'upload_failed' };
    }
    return { upstream_status: 200, data: { success: true, data: { fileId: d.fileId || fileId, hasCache: !!d.hasCache } } };
  }
  if (action === 'delete') {
    if (!validId(body.fileId)) throw new Error('invalid_delete');
    return request('/api/v1/user-files', { method: 'DELETE', data: { fileIds: [body.fileId] } });
  }
  if (action === 'save') {
    if (!validId(body.fileId) || !Array.isArray(body.content) || !body.metadata) throw new Error('invalid_save');
    const form = new FormData();
    for (const [name, value] of [['content.json',body.content],['metadata.json',body.metadata],['chatlog.json',body.chatlog]]) {
      if (value) form.append(name, new Blob([JSON.stringify(value)], { type: 'application/json' }), name);
    }
    return request('/api/history/update-user-file?fileId=' + encodeURIComponent(body.fileId), { form });
  }
  throw new Error('unsupported_action');
};
