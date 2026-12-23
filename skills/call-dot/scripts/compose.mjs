const commands = new Set(['REUSE','SPAWN','STATUS','MESSAGE','RESULT','REVIEW','REWORK','RELEASE','STOP']);
const tag = /^[A-Za-z0-9_-]{1,40}$/;
const singleLine = x => typeof x === 'string' && Boolean(x.trim()) && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(x);
const modelId = x => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:/ +@-]{0,127}$/.test(x) && x === x.trim();

export function compose({project, batch, seq, command, agent, body = '', playtest = false, target,
  mode = 'host', role = 'worker', model, effort, reviewModel, reviewEffort, reviewKind, workplace, attachments = []}) {
  if (project !== undefined && !singleLine(project)) throw Error('请提供单行项目名称 project，或无项目时省略');
  if (!workplace || !['local','cloud'].includes(workplace.kind) ||
      (workplace.kind === 'local' ? !singleLine(workplace.machine) || !singleLine(workplace.path) ||
        !/^(?:[A-Za-z]:[\\/]|\/(?!$))/.test(workplace.path) : workplace.machine !== undefined || workplace.path !== undefined)) {
    throw Error('请明确 workplace：local 需要本机名 machine 和绝对项目路径 path；无项目用 cloud');
  }
  if (workplace.kind === 'local' && project === undefined) throw Error('本机项目请提供 project，可从项目目录确认');
  const projectLabel = project === undefined ? '任务：无项目（云端）' : '项目：' + project.trim();
  const location = workplace.kind === 'local' ? '本机 ' + workplace.machine + '，项目路径 ' + workplace.path : '云端电脑，自行安排工作目录';
  if (![batch, seq, agent].every(x => typeof x === 'string' && tag.test(x)) ||
      (command === 'REUSE' ? typeof target !== 'string' || !/^\/root(?:\/[A-Za-z0-9_-]+)+$/.test(target) : target !== undefined) ||
      !commands.has(command) || typeof body !== 'string' || typeof playtest !== 'boolean' ||
      (agent === 'ALL' && command !== 'STATUS') || (playtest && command !== 'REVIEW') ||
      !['host','dot-brain'].includes(mode) || !['worker','brain'].includes(role) ||
      (role === 'brain' && (mode !== 'dot-brain' || command === 'REVIEW'))) throw Error('无效的调度参数');
  if ((reviewModel !== undefined || reviewEffort !== undefined) && command !== 'REVIEW') throw Error('盲评参数仅可用于 REVIEW');
  if (reviewKind !== undefined && command !== 'REVIEW') throw Error('reviewKind 仅可用于 REVIEW');
  if (reviewKind !== undefined && !['blind','code'].includes(reviewKind)) throw Error('reviewKind 仅支持 blind 或 code');
  const effectiveReviewKind = command === 'REVIEW' ? (reviewKind ?? 'blind') : undefined;
  if ((model !== undefined && reviewModel !== undefined) || (effort !== undefined && reviewEffort !== undefined)) throw Error('模型或档位不要重复指定');
  const requestedModel = model ?? reviewModel;
  const requestedEffort = effort ?? reviewEffort;
  if ((requestedModel !== undefined || requestedEffort !== undefined) && !['SPAWN','REUSE','REVIEW'].includes(command)) {
    throw Error('模型配置仅用于新建或核对复用席；追问沿用原代理配置，不能静默改模');
  }
  if ((requestedModel !== undefined && !modelId(requestedModel)) ||
      (requestedEffort !== undefined && (typeof requestedEffort !== 'string' || !tag.test(requestedEffort)))) throw Error('请核对模型 ID 和档位');
  if (requestedModel && /deepseek/i.test(requestedModel)) throw Error('点子不支持 DeepSeek；宿主盲评只能使用独立 DeepSeek Max 子智能体');
  const selectedModel = requestedModel ?? 'GPT-6.2 Astra';
  const selectedEffort = requestedEffort ?? (requestedModel === undefined ? 'Max（缺 Max 可用同模型其他档）' : '该模型默认档');
  const create = command === 'SPAWN' || command === 'REVIEW';
  const forward = create || ['REUSE','MESSAGE','REWORK'].includes(command);
  if (forward !== Boolean(body.trim())) throw Error('检查任务正文与命令');
  if (forward && /<skill>\s*\r?\n\s*<name>call-dot<\/name>\s*\r?\n\s*<path>[^\r\n]+<\/path>\s*\r?\n---\s*\r?\nname:\s*call-dot\b/i.test(body)) {
    throw Error('转发正文包含宿主注入的 call-dot 技能全文；请只传用户原始输入，剥离宿主自动附加的 <skill> 定义块');
  }
  if (!Array.isArray(attachments) || attachments.some(a => !a || !singleLine(a.name) ||
      (a.path !== undefined ? !singleLine(a.path) || a.url !== undefined :
        typeof a.url !== 'string' || !/^https?:\/\/[^\s]+$/.test(a.url))) || (!forward && attachments.length)) {
    throw Error('附件须包含 name 和 path 或 http(s) url，且仅随转发正文发送');
  }
  const id = '[' + batch + '/' + seq + ' ' + command + ' ' + agent + ']';
  const action = {
    STATUS:'只查询本批和可复用池。列出同项目（无项目则同事项）可用原生 ID、角色、创建配置与实际运行配置及来源、状态，分列运行、完成保留、失败及已知容量，不披露无关任务内容。',
    REUSE:'仅复用 ' + target + '，核对同项目或同事项、已完成空闲、无待返工、工作地点及角色匹配且并发未满；若已知配置与本次用户明确要求冲突则停报，历史席实际运行配置未确认时不阻塞复用。只调用 collaboration.followup_task({target:"' + (target?.slice(6) ?? '') + '",message:下方正文及附件})，不传模型、档位或上下文参数，禁止新建。将本批别名绑定此 ID，分开汇报配置记录与实际运行证据。',
    SPAWN:role === 'brain' ? '先核对本机连接、项目路径与当前代理池（分列运行、完成保留、失败及占用/6）。若本机不可访问、路径不符、同事项已有运行中任务、已满6席，或发现同事项历史主脑配置与本次用户明确要求冲突，立即停报并附池子状态与错误原文，禁止强行新建或覆盖。若无上述阻塞，直接新建一名全新上下文的主脑子代理并开工，由它独立分析问题、制定方案，并负责后续执行分工和验收决策；它需要执行席时由你仅按其指令调度，不自行决策。在分发回执中一并汇报连接状态、项目路径核验、池子摘要、占用/6与原生ID；长任务执行期间尽量在关键节点回传简短进度。' : '仅在无合适空闲席时新建一名全新上下文的原生执行子代理。',
    REVIEW:effectiveReviewKind === 'code' ? '仅新建一名独立代码审查员，不继承聊天或执行者推理与自述；允许读取本批相关的仓库代码、diff、调用链与测试结果。只输出按严重级别（阻断/严重/一般）排列的缺陷与可执行修复建议，不打十分制分数。' : '仅新建一名无上下文的独立盲评员，不继承聊天或执行者推理；要求十分制评分、具体扣分点与可执行建议。',
    MESSAGE:'仅向指定原子代理追加消息，保留其上下文。',
    REWORK:'仅让指定原子代理在原上下文返工。',
    RESULT:'只取指定代理的完整结果，未完成则报状态。',
    RELEASE:'仅释放指定已完成的子代理。没有释放工具就报不支持，禁止用中断代替。',
    STOP:'仅中止指定代理，不等于释放。'
  }[command];
  return [
    id + ' ' + projectLabel + '。点子只做任务调度与结果转发。相同编号只执行一次，重复则回传已有状态。仅限本批，其他任务不动。',
    '工作地点：' + location + '。先核对连接及路径；不可访问时报告具体原因，禁止擅自改到其他电脑或目录。',
    mode === 'dot-brain' ? '主脑模式：Dot 主脑子代理。本机主控只传达需求与接收结果；Dot 本体不得参与主任务的分析、制作或执行。' : '主脑模式：本机主控。按本机主控计划调度，不另设主脑子代理。',
    action + ' 委派失败、无法创建或无法执行时，直接报告具体失败原因；Dot 不得接管、伪造成果、擅自重试或另开外部任务。',
    create && '本次要求的子代理配置：' + selectedModel + '，推理档位：' + selectedEffort + '。核对 Dot 当前可用模型列表与启动能力；用户指定配置无法满足或模型无法启动即停报，禁止擅自替换。',
    command === 'REUSE' && '本次参考配置：' + selectedModel + '，推理档位：' + selectedEffort + '。核对复用席已知配置记录：与用户明确要求冲突即停报；实际运行配置未确认时不阻塞复用，在配置报告中如实标注。',
    playtest && '须实际操作电脑或浏览器试玩，无法操作立即停报；不因试玩切换模型。',
    create && '总上限6，满员或创建被拒就停报，禁止挪用旧代理；主脑也占一席。',
    '同一事项的追问、补充需求或修改成果必须沿用原子代理及其任务上下文，不得无故重新创建或更换。此规则不改变独立盲评或代码审查必须新建隔离审查员的要求。',
    '仅在此聊天回复，以 ' + id + ' 开头，写状态、实际原生ID、占用/6和错误原文。分发回执末尾写【已分发】，最终消息最末按情况写【完成】、【失败】、【阻塞】或【需决策】。',
    (forward || command === 'RESULT') && '收到子代理最终成果后逐字、完整返回，保留全部文字、图片、文件、附件及链接，不得润色、总结或删减。长文按原文编号分段并保留完整产物；不可访问的附件必须报缺失。完成保留上下文，等后续指令。',
    '最终成果之后、终态标记之前分列「创建时提交：模型：…；推理档位：…」和「实际运行：实际模型：…；推理模式：…」，注明来源（Dot 转述或直接查询）。创建配置据原始调用，实际配置据该席本轮执行元数据；缺证据写「未确认」，已确认未传参数写「已省略」，不凭默认值、创建成功或自述推断实际配置。新建时保留必要创建记录，复用时沿用；用户要求核实时仅只读补查，不为此新建或更换代理。',
    forward && '先报分发回执，完成或启动失败时主动回传终态。以下任务包逐字转交指定子代理，原始消息不得摘要、删减、改写或遗漏；完整附带所有相关图片、文件、附件及链接。附加调度信息不替代原文。',
    forward && projectLabel + '\n工作地点：' + location,
    attachments.length > 0 && '附件清单（路径仅用于定位，必须实际上传或确认子代理可访问；不得以本机路径文字冒充附件）：\n' + JSON.stringify(attachments),
    forward && '【转发正文开始】\n' + body + '\n【转发正文结束】'
  ].filter(Boolean).join('\n');
}
