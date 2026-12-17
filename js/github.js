// Accesso minimo all'API di GitHub per leggere e scrivere i file del sito.
import { toB64, fromB64 } from './crypto.js';

export const DEFAULTS = { owner: 'famigliacampanagiovanetti', repo: 'famigliacampanagiovanetti.github.io', branch: 'main' };

export class GH {
  constructor({ owner, repo, branch, token, api }) {
    Object.assign(this, { owner, repo, branch, token });
    this.base = `${api || 'https://api.github.com'}/repos/${owner}/${repo}`;
  }
  async req(path, opts = {}) {
    const r = await fetch(this.base + path, {
      ...opts,
      headers: { Authorization: 'Bearer ' + this.token, Accept: 'application/vnd.github+json', ...(opts.headers || {}) }
    });
    return r;
  }
  async check() {
    const r = await this.req('');
    if (r.status === 401) throw new Error('Token non valido o scaduto.');
    if (r.status === 404) throw new Error('Repository non trovato o token senza accesso.');
    if (!r.ok) throw new Error('Errore GitHub ' + r.status);
    const j = await r.json();
    if (!j.permissions || !j.permissions.push) throw new Error('Questo token non può scrivere nel repository.');
    return j;
  }
  // Ritorna { sha, bytes } oppure null se non esiste.
  async getFile(path) {
    const r = await this.req(`/contents/${path}?ref=${this.branch}&_=${Date.now()}`);
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`Lettura di ${path} fallita (${r.status})`);
    const j = await r.json();
    let bytes;
    if (j.content) bytes = fromB64(j.content.replace(/\n/g, ''));
    else {
      const b = await this.req(`/git/blobs/${j.sha}`);
      bytes = fromB64((await b.json()).content.replace(/\n/g, ''));
    }
    return { sha: j.sha, bytes };
  }
  async getJson(path) {
    const f = await this.getFile(path);
    return f ? JSON.parse(new TextDecoder().decode(f.bytes)) : null;
  }
  async putFile(path, bytes, message) {
    const body = { message, content: toB64(bytes), branch: this.branch };
    const cur = await this.req(`/contents/${path}?ref=${this.branch}&_=${Date.now()}`);
    if (cur.ok) body.sha = (await cur.json()).sha;
    const r = await this.req(`/contents/${path}`, { method: 'PUT', body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`Salvataggio di ${path} fallito (${r.status}): ${(await r.text()).slice(0, 160)}`);
  }
  async putJson(path, obj, message) {
    await this.putFile(path, new TextEncoder().encode(JSON.stringify(obj, null, 1) + '\n'), message);
  }
  async deleteFile(path, message) {
    const cur = await this.req(`/contents/${path}?ref=${this.branch}&_=${Date.now()}`);
    if (!cur.ok) return;
    const sha = (await cur.json()).sha;
    await this.req(`/contents/${path}`, { method: 'DELETE', body: JSON.stringify({ message, sha, branch: this.branch }) });
  }
  async list(dir) {
    const r = await this.req(`/contents/${dir}?ref=${this.branch}&_=${Date.now()}`);
    if (r.status === 404) return [];
    return r.ok ? r.json() : [];
  }
}
