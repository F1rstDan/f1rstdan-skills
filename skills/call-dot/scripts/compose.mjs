const commands = new Set(['REUSE','SPAWN','STATUS','MESSAGE','RESULT','REVIEW','REWORK','RELEASE','STOP']);
const tag = /^[A-Za-z0-9_-]{1,40}$/;

export function compose({project, batch, seq, command, agent, body = '', playtest = false, target, reviewModel, reviewEffort}) {
  if (typeof project !== 'string' || !project.trim() || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(project)) {
    throw Error('请提供单行项目名称 project');
  }
  const projectLabel = '项目：' + project.trim();
  if (![batch, seq, agent].every(x => typeof x === 'string' && tag.test(x)) ||
      (command === 'REUSE' ? typeof target !== 'string' || !/^\/root(?:\/[A-Za-z0-9_-]+)+$/.test(target) : target !== undefined) ||
      !commands.has(command) || typeof body !== 'string' ||
      (agent === 'ALL' && command !== 'STATUS') ||
      (playtest && command !== 'REVIEW')) throw Error('无效的调度参数');
  const custom = reviewModel !== undefined || reviewEffort !== undefined;
  if (custom && (command !== 'REVIEW' ||
      (reviewModel !== undefined && (typeof reviewModel !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_.:/ +@-]{0,127}$/.test(reviewModel) || reviewModel !== reviewModel.trim())) ||
      (reviewEffort !== undefined && (typeof reviewEffort !== 'string' || !tag.test(reviewEffort))))) {
    throw Error('盲评参数仅可用于 REVIEW，请核对模型 ID 和档位');
  }
  if (reviewModel && /deepseek/i.test(reviewModel)) throw Error('点子不支持 DeepSeek，请使用宿主盲评');
  const model = reviewModel ?? (playtest ? 'GPT-6.1 Terra' : 'GPT-6.3 Astra');
  const create = command === 'SPAWN' || command === 'REVIEW';
  const forward = create || ['REUSE','MESSAGE','REWORK'].includes(command);
  if (forward !== Boolean(body.trim())) throw Error('检查任务正文与命令');
  const id = '[' + batch + '/' + seq + ' ' + command + ' ' + agent + ']';
  const action = {
    STATUS:'只查询本批和可复用池。列出同项目可用原生 ID、角色、配置依据和状态，分列运行、完成保留、失败及已知容量，不披露无关任务内容。',
    REUSE:'仅复用 ' + target + '，核对同项目、已完成空闲、无待返工、原配置为 GPT-6.3 Astra（优先 Max）且并发未满。条件不符即停报。只调用 collaboration.followup_task({target:"' + (target?.slice(6) ?? '') + '",message:下方正文})，不传模型、档位或上下文参数，禁止新建。将本批别名绑定此 ID，分开汇报配置记录与实际运行证据。',
    SPAWN:'仅在无合适空闲席时新建一名全新上下文的原生执行子代理。',
    REVIEW:'仅新建一名无上下文的独立盲评员，不继承聊天或执行者推理。',
    MESSAGE:'仅向指定原执行者追加消息。',
    REWORK:'仅让指定原执行者在原上下文返工。',
    RESULT:'只取指定代理的完整结果，未完成则报状态。',
    RELEASE:'仅释放指定已完成的子代理。没有释放工具就报不支持，禁止用中断代替。',
    STOP:'仅中止指定代理，不等于释放。'
  }[command];
  return [
    id + ' ' + projectLabel + '。点子只做中转。相同编号只执行一次，重复则回传已有状态。仅限本批，其他任务不动。',
    action + ' 禁止另设大脑、代做、擅自重试、另开外部任务。目标不明立即报告。',
    custom && '盲评只用 ' + model + '，推理档位为' + (reviewEffort ?? '该模型默认档') + '。无法满足立即停报，禁止替换。',
    command === 'REVIEW' && !custom && playtest && '仅 GPT-6.1 Terra · Medium，不可用即停。',
    playtest && '须实际操作电脑或浏览器试玩，无法操作立即停报。',
    create && !custom && !playtest && '仅 GPT-6.3 Astra，优先 Max，缺 Max 可用其他 Astra 档；无法启动立即停报。',
    create && '总上限6，满员或创建被拒就停报，禁止挪用旧代理。',
    '仅在此聊天回复，以 ' + id + ' 开头，写状态、实际原生ID、实际模型与档位、占用/6、错误原文。未知写未知，勿推测。每条回复都要以该编号开头，分发回执末尾写【已分发】，最终消息最末按情况写【完成】、【失败】、【阻塞】或【需决策】。',
    (forward || command === 'RESULT') && '完整原文返回，长文编号分段，不总结。完成保留上下文，等我指令。',
    forward && '先报分发回执，完成或启动失败时主动回传终态。下方仅为转发正文，逐字交给该代理：\n\n' + projectLabel + '\n' + body
  ].filter(Boolean).join('\n');
}
