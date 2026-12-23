import {compose} from './compose.mjs';

// 1500 is a conservatively verified chunk size for ChatGPT composer, not an exact platform threshold.
export const DEFAULT_CHUNK_SIZE = 1500;
const DOT_URL_RE = /^https:\/\/chatgpt\.com\/dots\/[^/?#]+$/;
const CHATGPT_HOME = 'https://chatgpt.com';

const normText = value => String(value ?? '').replaceAll('\r\n', '\n');

function firstDiffIndex(a, b) {
  const min = Math.min(a.length, b.length);
  for (let i = 0; i < min; i++) {
    if (a[i] !== b[i]) return i;
  }
  return a.length === b.length ? -1 : min;
}

function makeRelayError(message, diagnostics = {}) {
  const err = new Error(message);
  err.diagnostics = diagnostics;
  return err;
}

// Runs inside the page via ego-browser evaluate/waitForFunction.
function scan({key, after = [], wait = false}) {
  const replies = [];
  let sent = false;
  for (const el of document.querySelectorAll('.message-body[data-message-id]')) {
    const label = el.closest('[aria-labelledby]')?.getAttribute('aria-labelledby');
    const who = document.getElementById(label)?.textContent.trim();
    const text = el.querySelector('.message-text')?.innerText.trim() || '';
    if (!text.startsWith(key)) continue;
    if (who === '你') {
      sent = true;
      replies.length = 0;
    }
    if (who === '点子') {
      // innerText loses image/file/link destinations; preserve them separately.
      const artifacts = [...el.querySelectorAll('a[href],img[src],video[src],audio[src],source[src]')].map(node => ({
        kind:node.tagName.toLowerCase(),
        url:node.href || node.src,
        label:node.getAttribute('alt') || node.textContent || ''
      }));
      replies.push({id:el.dataset.messageId,text,artifacts});
    }
  }
  if (wait) return replies.some(r => !after.includes(r.id + '\n' + r.text));
  // The outgoing row can disappear while Dot's matching replies remain visible.
  // A reply with the unique full key also confirms delivery and prevents resends.
  return {sent:sent || replies.length > 0,replies};
}

// Runs inside the page; keep completely self-contained.
function readComposerState() {
  const active = document.activeElement?.closest?.('[contenteditable="true"]');
  const ed = active || document.querySelector('[contenteditable="true"]');
  if (!ed) {
    return {
      foundEditor:false,text:'',hasText:false,
      attachText:'',attachCount:0,removeCount:0,removeLabels:[],
      sendBtn:{found:false,disabled:true}
    };
  }
  let root = ed.closest('form');
  if (!root || !root.querySelector?.('[data-composer-attachments]')) {
    let sendRoot = root && root.querySelector?.('button[aria-label="发送"]') ? root : null;
    let bothRoot = null;
    let p = ed;
    for (let i = 0; i < 16 && p; i++) {
      const hasSend = Boolean(p.querySelector?.('button[aria-label="发送"]'));
      const hasAttach = Boolean(p.querySelector?.('[data-composer-attachments]'));
      if (hasSend && !sendRoot) sendRoot = p;
      if (hasSend && hasAttach) {
        bothRoot = p;
        break;
      }
      p = p.parentElement;
    }
    root = bothRoot || sendRoot || ed.closest('.composer-wrap') || document.body;
  }
  const text = (ed.innerText || '').replaceAll('\r\n', '\n');
  const attachRow = root.querySelector('[data-composer-attachments]');
  const attachText = (attachRow?.innerText || '').trim();
  const removeBtns = [...root.querySelectorAll('button[aria-label^="移除"]')];
  const removeLabels = removeBtns.map(b => b.getAttribute('aria-label') || '');
  const attachItems = attachRow
    ? [...attachRow.children].filter(el => (el.innerText || '').trim() || el.querySelector('img,button,a,[aria-label]')).length
    : 0;
  const attachCount = Math.max(removeBtns.length, attachItems, attachText ? 1 : 0);
  const btn = root.querySelector('button[aria-label="发送"]');
  const sendBtn = {
    found:Boolean(btn),
    disabled:!btn || Boolean(btn.disabled) || btn.getAttribute('aria-disabled') === 'true'
  };
  return {
    foundEditor:true,text,hasText:Boolean(text.trim()),
    attachText,attachCount,removeCount:removeBtns.length,removeLabels,sendBtn
  };
}

// Runs inside the page; keep completely self-contained.
function dispatchSyntheticPaste({chunk}) {
  const active = document.activeElement?.closest?.('[contenteditable="true"]');
  const ed = active || document.querySelector('[contenteditable="true"]');
  if (!ed) return {ok:false,reason:'editor-not-found'};
  ed.focus();
  const sel = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(ed);
  range.collapse(false);
  sel.removeAllRanges();
  sel.addRange(range);
  const dt = new DataTransfer();
  dt.setData('text/plain', chunk);
  const ev = new ClipboardEvent('paste', {clipboardData:dt,bubbles:true,cancelable:true});
  ed.dispatchEvent(ev);
  return {ok:true,defaultPrevented:ev.defaultPrevented};
}

// Runs inside the page; keep completely self-contained.
function selectAllInEditor() {
  const active = document.activeElement?.closest?.('[contenteditable="true"]');
  const ed = active || document.querySelector('[contenteditable="true"]');
  if (!ed) return false;
  ed.focus();
  const sel = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(ed);
  sel.removeAllRanges();
  sel.addRange(range);
  return true;
}

// Runs inside the page; wait until either pasted text catches up or an unexpected attachment appears.
function waitPasteProgress({expectedLen, baseAttachCount}) {
  const active = document.activeElement?.closest?.('[contenteditable="true"]');
  const ed = active || document.querySelector('[contenteditable="true"]');
  if (!ed) return false;
  let root = ed.closest('form');
  if (!root || !root.querySelector?.('[data-composer-attachments]')) {
    let sendRoot = root && root.querySelector?.('button[aria-label="发送"]') ? root : null;
    let bothRoot = null;
    let p = ed;
    for (let i = 0; i < 16 && p; i++) {
      const hasSend = Boolean(p.querySelector?.('button[aria-label="发送"]'));
      const hasAttach = Boolean(p.querySelector?.('[data-composer-attachments]'));
      if (hasSend && !sendRoot) sendRoot = p;
      if (hasSend && hasAttach) {
        bothRoot = p;
        break;
      }
      p = p.parentElement;
    }
    root = bothRoot || sendRoot || ed.closest('.composer-wrap') || document.body;
  }
  const attachRow = root.querySelector('[data-composer-attachments]');
  const attachText = (attachRow?.innerText || '').trim();
  const removeCount = root.querySelectorAll('button[aria-label^="移除"]').length;
  const attachItems = attachRow
    ? [...attachRow.children].filter(el => (el.innerText || '').trim() || el.querySelector('img,button,a,[aria-label]')).length
    : 0;
  const attachCount = Math.max(removeCount, attachItems, attachText ? 1 : 0);
  if (attachCount > baseAttachCount) return true;
  return (ed.innerText || '').replaceAll('\r\n', '\n').length >= expectedLen;
}

// Runs inside the page; wait until send button is ready or an unexpected attachment appears.
function waitSendReady({baseAttachCount}) {
  const active = document.activeElement?.closest?.('[contenteditable="true"]');
  const ed = active || document.querySelector('[contenteditable="true"]');
  if (!ed) return false;
  let root = ed.closest('form');
  if (!root || !root.querySelector?.('[data-composer-attachments]')) {
    let sendRoot = root && root.querySelector?.('button[aria-label="发送"]') ? root : null;
    let bothRoot = null;
    let p = ed;
    for (let i = 0; i < 16 && p; i++) {
      const hasSend = Boolean(p.querySelector?.('button[aria-label="发送"]'));
      const hasAttach = Boolean(p.querySelector?.('[data-composer-attachments]'));
      if (hasSend && !sendRoot) sendRoot = p;
      if (hasSend && hasAttach) {
        bothRoot = p;
        break;
      }
      p = p.parentElement;
    }
    root = bothRoot || sendRoot || ed.closest('.composer-wrap') || document.body;
  }
  const attachRow = root.querySelector('[data-composer-attachments]');
  const attachText = (attachRow?.innerText || '').trim();
  const removeCount = root.querySelectorAll('button[aria-label^="移除"]').length;
  const attachItems = attachRow
    ? [...attachRow.children].filter(el => (el.innerText || '').trim() || el.querySelector('img,button,a,[aria-label]')).length
    : 0;
  const attachCount = Math.max(removeCount, attachItems, attachText ? 1 : 0);
  if (attachCount > baseAttachCount) return true;
  const btn = root.querySelector('button[aria-label="发送"]');
  return Boolean(btn) && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true';
}

// Runs inside the page; remove one newly added attachment (beyond baseline count), preferring tail items.
function clickExtraRemoveButton({baseRemoveCount}) {
  const active = document.activeElement?.closest?.('[contenteditable="true"]');
  const ed = active || document.querySelector('[contenteditable="true"]');
  if (!ed) return false;
  let root = ed.closest('form');
  if (!root || !root.querySelector?.('[data-composer-attachments]')) {
    let sendRoot = root && root.querySelector?.('button[aria-label="发送"]') ? root : null;
    let bothRoot = null;
    let p = ed;
    for (let i = 0; i < 16 && p; i++) {
      const hasSend = Boolean(p.querySelector?.('button[aria-label="发送"]'));
      const hasAttach = Boolean(p.querySelector?.('[data-composer-attachments]'));
      if (hasSend && !sendRoot) sendRoot = p;
      if (hasSend && hasAttach) {
        bothRoot = p;
        break;
      }
      p = p.parentElement;
    }
    root = bothRoot || sendRoot || ed.closest('.composer-wrap') || document.body;
  }
  const btns = [...root.querySelectorAll('button[aria-label^="移除"]')];
  if (btns.length <= baseRemoveCount) return false;
  btns[btns.length - 1].click();
  return true;
}

async function cleanupCreatedDraft(page, {baseRemoveCount}) {
  const result = {cleanedEditor:false,removedAttachments:0,remainingTextLen:0,remainingAttachments:0};
  try {
    const selected = await page.evaluate(selectAllInEditor);
    if (selected) {
      await page.keyboard.press('Backspace');
      await page.waitForFunction(() => {
        const ed = document.querySelector('[contenteditable="true"]');
        return ed && !(ed.innerText || '').trim();
      }, undefined, {timeout:3000}).catch(() => {});
    }
    for (let i = 0; i < 8; i++) {
      const before = await page.evaluate(readComposerState);
      if (before.removeCount <= baseRemoveCount) break;
      const clicked = await page.evaluate(clickExtraRemoveButton, {baseRemoveCount});
      if (!clicked) break;
      await page.waitForFunction(targetCount => {
        const active = document.activeElement?.closest?.('[contenteditable="true"]');
        const ed = active || document.querySelector('[contenteditable="true"]');
        let root = ed?.closest('form');
        if (ed && (!root || !root.querySelector?.('[data-composer-attachments]'))) {
          let sendRoot = root && root.querySelector?.('button[aria-label="发送"]') ? root : null;
          let bothRoot = null;
          let p = ed;
          for (let j = 0; j < 16 && p; j++) {
            const hasSend = Boolean(p.querySelector?.('button[aria-label="发送"]'));
            const hasAttach = Boolean(p.querySelector?.('[data-composer-attachments]'));
            if (hasSend && !sendRoot) sendRoot = p;
            if (hasSend && hasAttach) {bothRoot = p; break;}
            p = p.parentElement;
          }
          root = bothRoot || sendRoot || ed.closest('.composer-wrap') || document.body;
        }
        return (root || document.body).querySelectorAll('button[aria-label^="移除"]').length < targetCount;
      }, before.removeCount, {timeout:3000}).catch(() => {});
      result.removedAttachments++;
    }
    const after = await page.evaluate(readComposerState);
    result.cleanedEditor = !after.hasText;
    result.remainingTextLen = after.text.length;
    result.remainingAttachments = after.attachCount;
  } catch (e) {
    result.cleanupError = e.message;
  }
  return result;
}

export function pickChunkEnd(full, pos, chunkSize) {
  let end = Math.min(pos + chunkSize, full.length);
  if (end >= full.length) return full.length;
  // Avoid splitting surrogate pairs or cutting right before/after a newline
  // (ProseMirror adds a trailing '\n' when an intermediate chunk ends with '\n').
  const isSafe = idx => {
    if (idx <= pos || idx >= full.length) return false;
    const prev = full.charCodeAt(idx - 1);
    if (prev >= 0xD800 && prev <= 0xDBFF) return false;
    return full[idx - 1] !== '\n' && full[idx] !== '\n';
  };
  let candidate = end;
  while (candidate > pos + 1 && !isSafe(candidate)) candidate -= 1;
  if (isSafe(candidate)) return candidate;
  const code = full.charCodeAt(end - 1);
  if (code >= 0xD800 && code <= 0xDBFF && end > pos + 1) end -= 1;
  return end;
}

export async function chunkedSyntheticPaste(page, text, {
  chunkSize = DEFAULT_CHUNK_SIZE,
  baseAttachCount = 0,
  waitTimeout = 10000
} = {}) {
  if (!Number.isInteger(chunkSize) || chunkSize <= 0) throw Error('chunkSize 须为正整数');
  const full = normText(text);
  let pos = 0;
  let chunkIndex = 0;
  while (pos < full.length) {
    const end = pickChunkEnd(full, pos, chunkSize);
    const chunk = full.slice(pos, end);
    const dispatch = await page.evaluate(dispatchSyntheticPaste, {chunk});
    if (!dispatch?.ok) {
      throw makeRelayError('合成粘贴失败：未找到消息输入框', {
        stage:'paste',chunkIndex,pos,end,targetLen:full.length,reason:dispatch?.reason || 'unknown'
      });
    }
    if (!dispatch.defaultPrevented) {
      throw makeRelayError('合成粘贴未被编辑器接管', {
        stage:'paste',chunkIndex,pos,end,targetLen:full.length,defaultPrevented:false
      });
    }
    await page.waitForFunction(waitPasteProgress, {expectedLen:end,baseAttachCount}, {timeout:waitTimeout}).catch(err => {
      throw makeRelayError('等待粘贴生效超时：' + err.message, {
        stage:'paste-wait',chunkIndex,pos,end,targetLen:full.length
      });
    });
    const st = await page.evaluate(readComposerState);
    if (st.attachCount > baseAttachCount) {
      throw makeRelayError('粘贴触发了意外附件（可能被转为 .txt 文本卡片）', {
        stage:'paste-verify',chunkIndex,pos,end,targetLen:full.length,
        attachCount:st.attachCount,baseAttachCount,attachText:st.attachText,removeLabels:st.removeLabels
      });
    }
    const expectedPrefix = full.slice(0, end);
    if (st.text !== expectedPrefix) {
      const diff = firstDiffIndex(st.text, expectedPrefix);
      throw makeRelayError('粘贴前缀不匹配', {
        stage:'paste-verify',chunkIndex,pos,end,targetLen:full.length,
        actualLen:st.text.length,expectedLen:expectedPrefix.length,firstDiff:diff,
        actualSlice:diff === -1 ? '' : st.text.slice(Math.max(0, diff - 40), diff + 60),
        expectedSlice:diff === -1 ? '' : expectedPrefix.slice(Math.max(0, diff - 40), diff + 60)
      });
    }
    pos = end;
    chunkIndex++;
  }
  return {length:full.length,chunks:chunkIndex};
}

function isUsableUrl(url) {
  return typeof url === 'string' && !/^(?:chrome|edge|chrome-extension):\/\//i.test(url);
}

// Reuse an existing Dot/usable tab or open a fresh one when p1 is a restricted New Tab handle.
export async function openDotPage(task, {url, timeout = 30000} = {}) {
  if (url !== undefined && url !== CHATGPT_HOME && !DOT_URL_RE.test(url)) {
    throw Error('目标 URL 须为 https://chatgpt.com 或 https://chatgpt.com/dots/<id>');
  }
  const wantDotUrl = url && DOT_URL_RE.test(url) ? url : undefined;
  let page;
  let currentUrl = '';

  const tryCandidate = async candidate => {
    try {
      const u = await candidate.url();
      if (!isUsableUrl(u)) return null;
      return {page:candidate,url:u};
    } catch {
      return null;
    }
  };

  if (typeof task.tabs === 'function') {
    const tabs = await task.tabs().catch(() => []);
    const ordered = [
      ...(wantDotUrl ? tabs.filter(t => t.url === wantDotUrl) : []),
      ...(!wantDotUrl ? tabs.filter(t => typeof t.url === 'string' && t.url.startsWith(CHATGPT_HOME + '/dots/')) : []),
      ...tabs.filter(t => typeof t.url === 'string' && t.url.startsWith(CHATGPT_HOME)),
      ...tabs.filter(t => isUsableUrl(t.url))
    ];
    const seen = new Set();
    for (const tab of ordered) {
      if (!tab?.label || seen.has(tab.label)) continue;
      seen.add(tab.label);
      const ok = await tryCandidate(task.page(tab.label));
      if (ok) {page = ok.page; currentUrl = ok.url; break;}
    }
  }
  if (!page) {
    const ok = await tryCandidate(task.page('p1'));
    if (ok) {page = ok.page; currentUrl = ok.url;}
  }
  if (!page) {
    page = await task.newPage();
    currentUrl = await page.url().catch(() => '');
  }

  if (wantDotUrl) {
    if (currentUrl !== wantDotUrl) {
      await page.goto(wantDotUrl);
      currentUrl = await page.url();
    }
  } else if (!currentUrl.startsWith(CHATGPT_HOME + '/dots/')) {
    if (!currentUrl.startsWith(CHATGPT_HOME)) {
      await page.goto(CHATGPT_HOME);
    }
    await page.waitForFunction(() => (document.body?.innerText || '').includes('点子'), undefined, {timeout});
    await page.click('loc=role:button[name="点子"]');
    await page.waitForFunction(() => location.pathname.startsWith('/dots/'), undefined, {timeout});
    currentUrl = await page.url();
  }

  await page.waitForFunction(() => {
    const ed = document.querySelector('[contenteditable="true"]');
    const profile = document.querySelector('button[aria-label*="打开 点子 的个人资料"], [aria-label*="点子"]');
    return location.pathname.startsWith('/dots/') && Boolean(ed) && (Boolean(profile) || (document.body?.innerText || '').includes('点子'));
  }, undefined, {timeout});
  const snap = await page.snapshot();
  currentUrl = await page.url();
  if (!DOT_URL_RE.test(currentUrl) || !snap.includes('打开 点子 的个人资料') || !snap.includes('textfield "消息"')) {
    throw makeRelayError('点子目标未就绪', {stage:'open',url:currentUrl,hasProfile:snap.includes('打开 点子 的个人资料'),hasTextField:snap.includes('textfield "消息"')});
  }
  const composer = await page.evaluate(readComposerState);
  return {page,url:currentUrl,hasDraft:composer.hasText,attachCount:composer.attachCount};
}

export async function relay(page, request, {
  url,
  send = false,
  timeout = 120000,
  after = [],
  uploadedPaths = [],
  chunkSize = DEFAULT_CHUNK_SIZE,
  sendReadyTimeout = 10000
} = {}) {
  if (typeof send !== 'boolean' || !Number.isFinite(timeout) || timeout <= 0 || !Array.isArray(after) || (send && after.length)) throw Error('检查等待和发送参数');
  const message = compose(request);
  const normalizedMessage = normText(message);
  const key = message.slice(0, message.indexOf(']') + 1);
  const snap = await page.snapshot();
  if (!DOT_URL_RE.test(url) || await page.url() !== url ||
      !snap.includes('打开 点子 的个人资料') || !snap.includes('textfield "消息"')) throw Error('点子目标未核实');
  const prior = await page.evaluate(scan, {key});
  let sendAttemptedAt = null;
  let sentAt = null;
  if (send && !prior.sent) {
    // The caller uploads and verifies files in the current draft before confirming paths.
    // Paths in a text manifest alone are not attachments; never silently send without them.
    const required = (request.attachments ?? []).filter(a => a.path !== undefined).map(a => a.path);
    if (!Array.isArray(uploadedPaths) || required.some(path => !uploadedPaths.includes(path))) throw Error('本地附件尚未上传并核验，禁止发送纯文本任务');
    if (!await page.evaluate(() => !!document.querySelector('.message-body[data-message-id]'))) throw Error('尚未加载消息');

    const pre = await page.evaluate(readComposerState);
    if (!pre.foundEditor) throw makeRelayError('未找到消息输入框', {stage:'preflight'});
    if (pre.hasText) {
      throw makeRelayError('已有草稿', {stage:'preflight',textLen:pre.text.length,head:pre.text.slice(0, 60)});
    }
    if (required.length === 0 && pre.attachCount > 0) {
      throw makeRelayError('已有附件草稿，禁止叠加发送', {
        stage:'preflight',attachCount:pre.attachCount,attachText:pre.attachText,removeLabels:pre.removeLabels
      });
    }
    if (required.length > 0 && pre.attachCount === 0) {
      throw makeRelayError('未检测到已上传的本地附件，禁止发送纯文本任务', {
        stage:'preflight',requiredCount:required.length,attachCount:0
      });
    }

    const baseAttachCount = pre.attachCount;
    const baseRemoveCount = pre.removeCount;
    await page.click('loc=role:textbox[name="消息"]');
    let clickAttempted = false;
    try {
      await chunkedSyntheticPaste(page, normalizedMessage, {chunkSize,baseAttachCount});
      await page.waitForFunction(waitSendReady, {baseAttachCount}, {timeout:sendReadyTimeout}).catch(err => {
        throw makeRelayError('等待发送按钮就绪超时：' + err.message, {stage:'send-ready',baseAttachCount});
      });
      const finalState = await page.evaluate(readComposerState);
      if (finalState.attachCount > baseAttachCount) {
        throw makeRelayError('发送前检测到意外新增附件', {
          stage:'verify',attachCount:finalState.attachCount,baseAttachCount,attachText:finalState.attachText,removeLabels:finalState.removeLabels
        });
      }
      if (finalState.text !== normalizedMessage) {
        const diff = firstDiffIndex(finalState.text, normalizedMessage);
        throw makeRelayError('正文不匹配', {
          stage:'verify',actualLen:finalState.text.length,expectedLen:normalizedMessage.length,firstDiff:diff,
          actualSlice:diff === -1 ? '' : finalState.text.slice(Math.max(0, diff - 40), diff + 60),
          expectedSlice:diff === -1 ? '' : normalizedMessage.slice(Math.max(0, diff - 40), diff + 60)
        });
      }
      if (!finalState.sendBtn.found || finalState.sendBtn.disabled) {
        throw makeRelayError('发送按钮未就绪', {stage:'verify',sendBtn:finalState.sendBtn});
      }
      clickAttempted = true;
      sendAttemptedAt = new Date().toISOString();
      await page.click('loc=role:button[name="发送"]');
      sentAt = new Date().toISOString();
    } catch (err) {
      if (clickAttempted) {
        throw makeRelayError(err.message, {...(err.diagnostics || {}),stage:'send-click',sendAttemptedAt,sentAt});
      }
      const cleanup = await cleanupCreatedDraft(page, {baseRemoveCount});
      const diagnostics = {...(err.diagnostics || {}),cleanup};
      throw makeRelayError(err.message, diagnostics);
    }
  }
  const start = Date.now();
  if (!prior.sent && !send) throw Error('未定位原指令，禁止重发');
  const seen = [...after];
  let state;
  while (true) {
    const remaining = timeout - (Date.now() - start);
    if (remaining <= 0) break;
    try {
      await page.waitForFunction(scan, {key,after:seen,wait:true}, {timeout:remaining});
    } catch (e) {
      if (!/timed out/i.test(e.message)) throw e;
      break;
    }
    state = await page.evaluate(scan, {key});
    if (await page.url() !== url) throw Error('会话已变更');
    const fresh = state.replies.filter(r => !seen.includes(r.id + '\n' + r.text));
    if (fresh.some(r => /【(完成|失败|阻塞|需决策)】$/.test(r.text))) break;
    // Only a receipt: keep waiting without a model turn.
    seen.push(...fresh.map(r => r.id + '\n' + r.text));
    if (!fresh.length) break;
  }
  state = await page.evaluate(scan, {key});
  if (await page.url() !== url) throw Error('会话已变更');
  const replies = state.replies.filter(r => !after.includes(r.id + '\n' + r.text));
  return {key,sent:state.sent,sendAttemptedAt,sentAt,elapsedMs:Date.now() - start,
    terminal:replies.some(r => /【(完成|失败|阻塞|需决策)】$/.test(r.text)),replies};
}
