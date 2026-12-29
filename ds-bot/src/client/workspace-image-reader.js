// Workspace-relative images in Deep View cards. DSH's `uiConversation.imageUrl` resolves
// stored attachments, never a path, so the file is read through the Host's `markdown-image`,
// which picks the Session's own folder and keeps reads inside it.
import { call } from './api.js'

function decodeBase64(data) {
  const binary = atob(data)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/** @returns {Promise<{ok: true, value: {data: Uint8Array}} | {ok: false}>} */
export async function readWorkspaceImage(sessionId, src, _opts, signal, request = call) {
  try {
    const bytes = (await request('markdown-image', { sessionId, path: src }, signal))?.bytes
    if (typeof bytes !== 'string' || bytes === '') return { ok: false }
    return { ok: true, value: { data: decodeBase64(bytes) } }
  } catch {
    return { ok: false }
  }
}
