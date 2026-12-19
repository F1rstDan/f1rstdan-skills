import {compose} from './compose.mjs';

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

export async function relay(page, request, {url, send = false, timeout = 120000, after = [], uploadedPaths = []} = {}) {
  if (typeof send !== 'boolean' || !Number.isFinite(timeout) || timeout <= 0 || !Array.isArray(after) || (send && after.length)) throw Error('检查等待和发送参数');
  const message = compose(request);
  const key = message.slice(0,message.indexOf(']') + 1);
  const snap = await page.snapshot();
  if (!/^https:\/\/chatgpt\.com\/dots\/[^/?#]+$/.test(url) || await page.url() !== url ||
      !snap.includes('打开 点子 的个人资料') || !snap.includes('textfield "消息"')) throw Error('点子目标未核实');
  const prior = await page.evaluate(scan,{key});
  if (send && !prior.sent) {
    // The caller uploads and verifies files in the current draft before confirming paths.
    // Paths in a text manifest alone are not attachments; never silently send without them.
    const required = (request.attachments ?? []).filter(a => a.path !== undefined).map(a => a.path);
    if (!Array.isArray(uploadedPaths) || required.some(path => !uploadedPaths.includes(path))) throw Error('本地附件尚未上传并核验，禁止发送纯文本任务');
    if (!await page.evaluate(()=>!!document.querySelector('.message-body[data-message-id]'))) throw Error('尚未加载消息');
    await page.click('loc=role:textbox[name="消息"]');
    if (await page.evaluate(()=>!!document.activeElement.innerText.trim())) throw Error('已有草稿');
    await page.keyboard.paste(message);
    if (!await page.evaluate(m=>document.activeElement.innerText.replaceAll('\r\n','\n')===m,message.replaceAll('\r\n','\n'))) throw Error('正文不匹配');
    await page.click('loc=role:button[name="发送"]');
  }
  const start = Date.now();
  if (!prior.sent && !send) throw Error('未定位原指令，禁止重发');
  const seen = [...after];
  let state;
  while (true) {
    const remaining = timeout - (Date.now() - start);
    if (remaining <= 0) break;
    try {
      await page.waitForFunction(scan,{key,after:seen,wait:true},{timeout:remaining});
    } catch (e) {
      if (!/timed out/i.test(e.message)) throw e;
      break;
    }
    state = await page.evaluate(scan,{key});
    if (await page.url() !== url) throw Error('会话已变更');
    const fresh = state.replies.filter(r=>!seen.includes(r.id+'\n'+r.text));
    if (fresh.some(r=>/【(完成|失败|阻塞|需决策)】$/.test(r.text))) break;
    // Only a receipt: keep waiting without a model turn.
    seen.push(...fresh.map(r=>r.id+'\n'+r.text));
    if (!fresh.length) break;
  }
  state = await page.evaluate(scan,{key});
  if (await page.url() !== url) throw Error('会话已变更');
  const replies = state.replies.filter(r=>!after.includes(r.id+'\n'+r.text));
  return {key,sent:state.sent,elapsedMs:Date.now()-start,
    terminal:replies.some(r=>/【(完成|失败|阻塞|需决策)】$/.test(r.text)),replies};
}
