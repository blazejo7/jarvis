// Telegram bot: text or voice notes in, Jarvis replies out, locked to you (idea from OpenUltron).
// Setup: make a bot with @BotFather, set TELEGRAM_BOT_TOKEN, then send your bot
// "/start <your JARVIS_TOKEN>" once. That pairs your chat; everyone else is ignored.
// Uses long polling, so no webhook or extra hosting config is needed.
// Voice notes are transcribed with Groq's free Whisper when GROQ_API_KEY is set.
import { converse } from './brain.js';
import { kv } from './memory.js';
import { addKnowledge, addUrl } from './knowledge.js';

const TOKEN = () => process.env.TELEGRAM_BOT_TOKEN || '';
const api = (method, body) => fetch(`https://api.telegram.org/bot${TOKEN()}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(40000) }).then(r => r.json());
export const telegramReady = () => !!TOKEN();
export const telegramPaired = () => !!kv.get('telegramChat');

export async function sendTelegram(text) {
  const chat = kv.get('telegramChat');
  if (!TOKEN() || !chat) return false;
  await api('sendMessage', { chat_id: chat, text: String(text).slice(0, 4000) });
  return true;
}

async function transcribe(fileId) {
  if (!process.env.GROQ_API_KEY) return null;
  const f = await api('getFile', { file_id: fileId });
  if (!f.ok) return null;
  const audio = await fetch(`https://api.telegram.org/file/bot${TOKEN()}/${f.result.file_path}`).then(r => r.blob());
  const form = new FormData();
  form.append('file', audio, 'voice.ogg');
  form.append('model', process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo');
  const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { authorization: `Bearer ${process.env.GROQ_API_KEY}` }, body: form });
  return r.ok ? (await r.json()).text : null;
}

async function handle(msg) {
  const chat = msg.chat?.id, text = (msg.text || msg.caption || '').trim();
  const owner = kv.get('telegramChat');
  if (/^\/start\b/.test(text)) {
    const code = text.split(/\s+/)[1] || '';
    if (process.env.JARVIS_TOKEN && code === process.env.JARVIS_TOKEN) { kv.set('telegramChat', chat); return api('sendMessage', { chat_id: chat, text: 'Paired. Jarvis at your service. Send me a message, a voice note, a link, or "note: ..." to save something.' }) }
    return api('sendMessage', { chat_id: chat, text: owner ? 'This is a private assistant.' : 'Send /start followed by your Jarvis token to pair this chat.' });
  }
  if (!owner || chat !== owner) return; // private: ignore everyone else
  api('sendChatAction', { chat_id: chat, action: 'typing' }).catch(() => {});
  let said = text;
  if (msg.voice || msg.audio) said = await transcribe((msg.voice || msg.audio).file_id) || '';
  if (msg.document) { // a text file: straight into the knowledge dump
    const f = await api('getFile', { file_id: msg.document.file_id });
    if (f.ok && /text|json|csv|markdown|xml/.test(msg.document.mime_type || '')) {
      const body = await fetch(`https://api.telegram.org/file/bot${TOKEN()}/${f.result.file_path}`).then(r => r.text());
      const saved = addKnowledge({ title: msg.document.file_name, text: body, source: 'telegram file' });
      return api('sendMessage', { chat_id: chat, text: `Saved "${saved.title}" to your knowledge (${saved.chunks} parts).` });
    }
    return api('sendMessage', { chat_id: chat, text: 'I can file text documents from here. For PDFs, drop them on the Jarvis display.' });
  }
  if (!said) return api('sendMessage', { chat_id: chat, text: msg.voice ? 'I could not hear that one. Voice notes need GROQ_API_KEY on the server.' : 'Send me text or a voice note.' });
  const note = said.match(/^(note|dump|save)[:\-]\s*([\s\S]+)/i);
  if (note) { const s = addKnowledge({ title: note[2].split('\n')[0].slice(0, 80), text: note[2], source: 'telegram' }); return api('sendMessage', { chat_id: chat, text: `Noted: "${s.title}".` }) }
  if (/^https?:\/\/\S+$/.test(said)) {
    try { const s = await addUrl(said); return api('sendMessage', { chat_id: chat, text: `Read and filed "${s.title}".` }) } catch (e) { return api('sendMessage', { chat_id: chat, text: e.message }) }
  }
  const reply = await converse({ sessionId: 'tg:' + chat, text: said, channel: 'telegram', name: msg.from?.first_name });
  await api('sendMessage', { chat_id: chat, text: (msg.voice ? `🎙 "${said}"\n\n` : '') + (reply || 'Done.') });
}

export function startTelegram() {
  if (!TOKEN()) return;
  let offset = 0;
  (async function loop() {
    for (;;) {
      try {
        const r = await api('getUpdates', { offset, timeout: 30, allowed_updates: ['message'] });
        if (!r.ok) { console.error('Telegram:', r.description); await new Promise(s => setTimeout(s, r.error_code === 401 ? 600000 : 5000)); continue }
        for (const u of r.result) { offset = u.update_id + 1; if (u.message) handle(u.message).catch(e => console.error('telegram message failed', e.message)) }
      } catch { await new Promise(s => setTimeout(s, 3000)) }
    }
  })();
  console.log('Telegram bot polling' + (telegramPaired() ? ' (paired)' : ' (send /start <JARVIS_TOKEN> to pair)'));
}
