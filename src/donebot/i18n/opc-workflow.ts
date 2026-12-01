import type { OpcOrgChartState } from "../../../shared/donebot-opc";
import { createDoneBotTranslator, type DoneBotMessage } from "@/donebot/i18n/core";

const OPC_WORKFLOW_MESSAGES = {
  "teamMap.title": { en: "Org & Workflows", zh: "组织与流程", "zh-tw": "組織與流程" },
  "teamMap.descOrg": {
    en: "Drag cards to adjust reporting or departments; coordinators manage handoffs inside teams, and cross-department routing follows the toggle.",
    zh: "拖卡片调汇报或部门；部门内由负责人统筹交接，跨部门按「跨部门沟通」开关协同",
    "zh-tw": "拖曳卡片調整回報關係或部門；部門內由負責人統籌交接，跨部門依「跨部門溝通」開關協同",
  },
  "teamMap.descWorkflows": {
    en: "Fixed workflows run directly across departments regardless of org constraints. Build them on the canvas or ask your system coordinator.",
    zh: "固定工作流优先于组织架构约束直接跨部门执行，可画布编排或让主协调 Bot 创建",
    "zh-tw": "固定工作流程優先於組織架構約束直接跨部門執行，可在畫布編排或請總協調機器人建立",
  },
  "teamMap.tablistAria": { en: "Org & Workflows view", zh: "组织与流程视图", "zh-tw": "組織與流程檢視" },
  "teamMap.tabOrg": { en: "Org chart", zh: "组织架构", "zh-tw": "組織架構" },
  "teamMap.tabWorkflows": { en: "Fixed workflows", zh: "固定工作流", "zh-tw": "固定工作流程" },
  "teamMap.toolbarAria": { en: "Org chart controls", zh: "组织架构控制栏", "zh-tw": "組織架構控制列" },
  "teamMap.rulesGroupAria": { en: "Collaboration rules", zh: "架构协作规则", "zh-tw": "架構協作規則" },
  "teamMap.enforceLabel": { en: "Enforce org rules", zh: "按架构约束", "zh-tw": "依架構約束" },
  "teamMap.enforceAria": { en: "Enable org hierarchy enforcement", zh: "开启按架构约束", "zh-tw": "啟用依架構約束" },
  "teamMap.enforceTitle": {
    en: "Off: free collaboration (org chart is advisory). On: server blocks skip-level or unauthorized cross-department dispatch.",
    zh: "关闭：自由协作（架构仅作提示参考）。开启：服务端硬拦截越级派单与未授权跨部门派单。",
    "zh-tw": "關閉：自由協作（架構僅供參考）。開啟：伺服器強制攔截越級派單與未授權跨部門派單。",
  },
  "teamMap.crossDeptLabel": { en: "Cross-dept dispatch", zh: "跨部门沟通", "zh-tw": "跨部門溝通" },
  "teamMap.crossDeptAria": {
    en: "Enable cross-department coordinator communication",
    zh: "开启跨部门沟通",
    "zh-tw": "啟用跨部門溝通",
  },
  "teamMap.crossDeptTitleOn": {
    en: "On: department coordinators communicate directly across teams. Off: the system coordinator routes all cross-department work.",
    zh: "开启：跨部门协作由双方部门负责人直接沟通对接；关闭：跨部门协作统一由系统总协调人协调。",
    "zh-tw": "開啟：跨部門協作由雙方部門負責人直接溝通對接；關閉：跨部門協作統一由系統總協調人協調。",
  },
  "teamMap.crossDeptTitleOff": {
    en: "Requires \"Enforce org rules\". When enabled, department coordinators coordinate directly; otherwise the system coordinator handles cross-department work.",
    zh: "需先开启「按架构约束」后生效；开启后由部门负责人直接跨部门沟通，关闭则由总协调人统一协调。",
    "zh-tw": "須先開啟「依架構約束」才會生效；開啟後由部門負責人直接跨部門溝通，關閉則由總協調人統一協調。",
  },
  "teamMap.deptActionsAria": { en: "Department actions", zh: "部门管理操作", "zh-tw": "部門管理操作" },
  "teamMap.alignByDept": { en: "Align by dept", zh: "按部门对齐", "zh-tw": "依部門對齊" },
  "teamMap.alignByDeptTitle": {
    en: "Group each department's members under its coordinator (or peers if none). You can still drag to build multi-tier reporting afterward.",
    zh: "将各部门成员汇报线一键归入本部门负责人（无负责人部门自动平级），之后仍可拖拽建多级结构",
    "zh-tw": "將各部門成員回報線一鍵歸入本部門負責人（無負責人部門自動平級），之後仍可拖曳建立多層級結構",
  },
  "teamMap.newDept": { en: "New department", zh: "新建部门", "zh-tw": "新增部門" },
  "teamMap.renameGeneralTitle": { en: "Rename default department", zh: "重命名默认部门", "zh-tw": "重新命名預設部門" },
  "teamMap.renameGeneralCloseAria": { en: "Close", zh: "关闭", "zh-tw": "關閉" },
  "teamMap.renameGeneralLabel": {
    en: "Department name (leave empty to reset to \"General\")",
    zh: "部门名称（留空则恢复为「通用」）",
    "zh-tw": "部門名稱（留空則恢復為「一般」）",
  },
  "teamMap.renameGeneralPlaceholder": {
    en: "e.g. Command Center / Core Team",
    zh: "如：总控中心 / 核心团队",
    "zh-tw": "例：總控中心 / 核心團隊",
  },
  "teamMap.renameGeneralHint": {
    en: "Renaming preserves existing chats, shared instructions, and department memory, and syncs to the @ mention bar and AI org prompt.",
    zh: "修改名称不会影响原有对话、共享指示和部门记忆，也会同步生效到 @ 指挥栏和 AI 组织提示词。",
    "zh-tw": "修改名稱不會影響原有對話、共用指示與部門記憶，也會同步生效至 @ 指揮列與 AI 組織提示詞。",
  },
  "teamMap.renameGeneralCancel": { en: "Cancel", zh: "取消", "zh-tw": "取消" },
  "teamMap.renameGeneralSave": { en: "Save name", zh: "保存名称", "zh-tw": "儲存名稱" },

  "org.generalDefault": { en: "General", zh: "通用", "zh-tw": "一般" },
  "org.deptMenuAria": { en: "Manage \"{label}\" department", zh: "管理「{label}」部门", "zh-tw": "管理「{label}」部門" },
  "org.deptManageMembers": { en: "Manage members", zh: "管理部门成员", "zh-tw": "管理部門成員" },
  "org.deptInstructions": { en: "Shared instructions", zh: "部门共享指示", "zh-tw": "部門共用指示" },
  "org.deptMemory": { en: "Department memory", zh: "部门记忆", "zh-tw": "部門記憶" },
  "org.deptRename": { en: "Rename department", zh: "重命名部门", "zh-tw": "重新命名部門" },
  "org.deptDelete": { en: "Delete department", zh: "删除部门", "zh-tw": "刪除部門" },
  "org.role.deptCoordinator": { en: "Department Coordinator", zh: "部门协调机器人", "zh-tw": "部門協調機器人" },
  "org.role.systemCoordinator": { en: "System Coordinator", zh: "总协调机器人", "zh-tw": "總協調機器人" },
  "org.role.employee": { en: "AI Employee", zh: "AI 员工", "zh-tw": "AI 成員" },
  "org.role.deptCoordinatorShort": { en: "Dept Coordinator", zh: "部门协调", "zh-tw": "部門協調" },
  "org.role.systemCoordinatorShort": { en: "System Coordinator", zh: "总协调", "zh-tw": "總協調" },
  "org.card.chatAria": { en: "Chat with {name}", zh: "与 {name} 对话", "zh-tw": "與 {name} 對話" },
  "org.card.openChat": { en: "Open chat", zh: "打开对话", "zh-tw": "開啟對話" },
  "org.card.defaultModelTitle": { en: "Default model: {model}", zh: "默认模型：{model}", "zh-tw": "預設模型：{model}" },
  "org.card.defaultModelShort": { en: "Default", zh: "默认", "zh-tw": "預設" },
  "org.card.defaultModelFallback": { en: "Default model", zh: "默认模型", "zh-tw": "預設模型" },
  "org.card.approvalRequired": { en: "Deliverables require approval", zh: "产物须审批", "zh-tw": "產出須審核" },
  "org.boss.name": { en: "You (Owner)", zh: "你（负责人）", "zh-tw": "你（負責人）" },
  "org.boss.enforcedCross": {
    en: "Final approval · Enforced (dept coordinators communicate)",
    zh: "最终审批 · 强约束（跨部门负责人沟通）",
    "zh-tw": "最終審核 · 強制約束（跨部門負責人溝通）",
  },
  "org.boss.enforcedCentral": {
    en: "Final approval · Enforced (system coordinator routes)",
    zh: "最终审批 · 强约束（总协调统筹跨部门）",
    "zh-tw": "最終審核 · 強制約束（總協調統籌跨部門）",
  },
  "org.boss.free": {
    en: "Final approval · Free collaboration",
    zh: "最终审批 · 自由协作",
    "zh-tw": "最終審核 · 自由協作",
  },
  "org.saveFailed": { en: "Failed to save org chart.", zh: "保存组织架构失败。", "zh-tw": "儲存組織架構失敗。" },
  "org.moveDeptFailed": { en: "Failed to change department.", zh: "切换部门失败。", "zh-tw": "切換部門失敗。" },
  "org.toggleChiefFailed": { en: "Failed to update coordinator role.", zh: "更新部门负责人失败。", "zh-tw": "更新部門負責人失敗。" },
  "org.dragToBoss": {
    en: "Drop to report directly to You (Owner)",
    zh: "松手直接汇报给「你（负责人）」",
    "zh-tw": "放開以直接回報給「你（負責人）」",
  },
  "org.dragManagerFallback": { en: "Manager", zh: "上级", "zh-tw": "主管" },
  "org.dragToNode": { en: "Drop to report to \"{name}\"", zh: "松手汇报给「{name}」", "zh-tw": "放開以回報給「{name}」" },
  "org.dragToNodeCross": {
    en: "Drop to report cross-dept to \"{name}\"",
    zh: "松手跨部门汇报给「{name}」",
    "zh-tw": "放開以跨部門回報給「{name}」",
  },
  "org.dragToNodeSubTier": {
    en: "Drop to report to \"{name}\" (multi-tier)",
    zh: "松手汇报给「{name}」（建立多级汇报）",
    "zh-tw": "放開以回報給「{name}」（建立多層級回報）",
  },
  "org.dragToDept": { en: "Drop to move into \"{dept}\"", zh: "松手移入「{dept}」部门", "zh-tw": "放開以移入「{dept}」部門" },
  "org.dragHintDefault": {
    en: "Drop onto a card to change reporting, or a department box to move (Esc to cancel)",
    zh: "拖到其他卡片改汇报线，或拖到部门框换部门（Esc 取消）",
    "zh-tw": "拖曳至其他卡片調整回報線，或拖曳至部門框更換部門（按 Esc 取消）",
  },
  "org.flatOrgBadge": { en: "· Flat org", zh: "· 扁平组织", "zh-tw": "· 扁平組織" },
  "org.closeErrorAria": { en: "Dismiss error", zh: "关闭错误", "zh-tw": "關閉錯誤" },
  "org.emptyDeptHint": {
    en: "Drag bot cards here to join \"{label}\"",
    zh: "拖员工卡片到这里加入「{label}」",
    "zh-tw": "拖曳成員卡片到此加入「{label}」",
  },
  "org.crossDeptPill": { en: "Cross-dept", zh: "跨部门", "zh-tw": "跨部門" },
  "org.legendDrag": {
    en: "Drag cards to change reporting/dept",
    zh: "拖卡片改汇报/部门",
    "zh-tw": "拖曳卡片改回報/部門",
  },
  "org.zoomOut": { en: "Zoom out", zh: "缩小", "zh-tw": "縮小" },
  "org.zoomIn": { en: "Zoom in", zh: "放大", "zh-tw": "放大" },
  "org.resetView": { en: "Reset view", zh: "重置视图", "zh-tw": "重設檢視" },
  "org.resetViewTitle": { en: "Reset zoom and position", zh: "重置缩放与位置", "zh-tw": "重設縮放與位置" },
  "org.refusal.self": {
    en: "A bot cannot report to itself. Pick another manager or report directly to you.",
    zh: "员工不能向自己汇报，请选择其他上级或直接向你汇报。",
    "zh-tw": "成員不能向自己回報，請選擇其他主管或直接向你回報。",
  },
  "org.refusal.sysChief": {
    en: "\"{name}\" is the sole System Coordinator and reports directly to you.",
    zh: "「{name}」是全局唯一的总协调机器人，直接向你汇报，不能挂到其他机器人名下。",
    "zh-tw": "「{name}」是全域唯一的總協調機器人，直接向你回報，不能掛在其他機器人名下。",
  },
  "org.refusal.cycle": {
    en: "Cannot create a reporting cycle (the selected manager reports under this bot).",
    zh: "不能设置循环汇报关系（所选上级位于当前员工的下属链路中）。",
    "zh-tw": "不能設定循環回報關係（所選主管位於目前成員的下屬鏈中）。",
  },
  "org.refusal.noChiefPeer": {
    en: "\"{dept}\" has no department coordinator yet; members stay peers. Assign a coordinator first to build multi-tier reporting.",
    zh: "「{dept}」暂无部门协调机器人，成员保持平级；请先指定部门协调机器人后再建立多级汇报。",
    "zh-tw": "「{dept}」尚無部門協調機器人，成員維持平級；請先指定部門協調機器人後再建立多層級回報。",
  },
  "org.refusal.chiefUnderMember": {
    en: "\"{name}\" is the {role} of \"{dept}\" and cannot report to a same-department member. Drop onto You (Owner) or an upper coordinator.",
    zh: "「{name}」是「{dept}」{role}，不能向同部门成员汇报；可拖至你（负责人）或上级协调节点。",
    "zh-tw": "「{name}」是「{dept}」{role}，不能向同部門成員回報；可拖曳至你（負責人）或上級協調節點。",
  },
  "org.refusal.mustStayUnderDeptChief": {
    en: "\"{dept}\" has department coordinator \"{chief}\". Members must report within the department (drag onto a teammate or move to another department box).",
    zh: "「{dept}」已设部门协调机器人「{chief}」，成员须归属其下级（可拖到本部门同事名下建多级，或拖入其他部门框转岗）。",
    "zh-tw": "「{dept}」已設部門協調機器人「{chief}」，成員須歸屬其下級（可拖曳至本部門同事名下建立多層級，或拖入其他部門框轉調）。",
  },
  "org.refusal.mustStayUnderSysChief": {
    en: "Unassigned bots report directly under System Coordinator \"{chief}\" (move into a department first to change).",
    zh: "未归入部门的机器人直接归属总协调机器人「{chief}」（如需归入其他部门，请先移入对应部门）。",
    "zh-tw": "未歸入部門的機器人直接歸屬總協調機器人「{chief}」（如需歸入其他部門，請先移入對應部門）。",
  },

  "org.inspector.asideAria": { en: "{name} role & reporting rules", zh: "{name} 岗位与汇报规则", "zh-tw": "{name} 職位與回報規則" },
  "org.inspector.subtitle": { en: "Role, department & collaboration rules", zh: "岗位、部门与协作规则", "zh-tw": "職位、部門與協作規則" },
  "org.inspector.closeAria": { en: "Close inspector", zh: "关闭属性面板", "zh-tw": "關閉屬性面板" },
  "org.inspector.roleTitle": { en: "Role title", zh: "岗位头衔", "zh-tw": "職位頭銜" },
  "org.inspector.roleTitlePlaceholder": {
    en: "e.g. Editor-in-Chief / Scout / Visual Designer",
    zh: "如：主编 / 选题侦察 / 视觉设计师",
    "zh-tw": "例：主編 / 選題偵察 / 視覺設計師",
  },
  "org.inspector.department": { en: "Department", zh: "所属部门", "zh-tw": "所屬部門" },
  "org.inspector.setDeptChief": { en: "Set as Department Coordinator", zh: "设为部门协调机器人", "zh-tw": "設為部門協調機器人" },
  "org.inspector.setSysChief": { en: "Set as System Coordinator", zh: "设为总协调机器人", "zh-tw": "設為總協調機器人" },
  "org.inspector.deptChiefDesc": {
    en: "Coordinates task delegation and workflows within \"{dept}\" (not workspace-wide).",
    zh: "负责「{dept}」内分工调度与本部门工作流编排（非全局总协调）",
    "zh-tw": "負責「{dept}」內分工調度與本部門工作流程編排（非全域總協調）",
  },
  "org.inspector.sysChiefDesc": {
    en: "Sole workspace coordinator: manages unassigned bots, oversees departments, and creates cross-department workflows.",
    zh: "全局唯一总协调：直管未归入部门的机器人，统筹各部门、创建部门与跨部门工作流",
    "zh-tw": "全域唯一總協調：直管未歸入部門的機器人，統籌各部門、建立部門與跨部門工作流程",
  },
  "org.inspector.reportsToLabel": {
    en: "Reports to (supports multi-tier within department)",
    zh: "直属上级（汇报对象 · 支持部门内多级）",
    "zh-tw": "直屬主管（回報對象 · 支援部門內多層級）",
  },
  "org.inspector.reportDirect": { en: "You (direct report)", zh: "你（直接汇报）", "zh-tw": "你（直接回報）" },
  "org.inspector.reportDirectBlockedSuffix": {
    en: " · Must report under dept coordinator",
    zh: " · 须归属部门负责人下级",
    "zh-tw": " · 須歸屬部門負責人下級",
  },
  "org.inspector.disabledSubordinate": { en: " · Current subordinate", zh: " · 当前下属", "zh-tw": " · 目前下屬" },
  "org.inspector.disabledNoChiefPeer": { en: " · Peer (no coordinator)", zh: " · 无负责人平级", "zh-tw": " · 無負責人平級" },
  "org.inspector.disabledSameDept": { en: " · Same department", zh: " · 本部门成员", "zh-tw": " · 本部門成員" },
  "org.inspector.disabledMustStayInDept": { en: " · Must stay in dept", zh: " · 须归属本部门", "zh-tw": " · 須歸屬本部門" },
  "org.inspector.helpNoChief": {
    en: "\"{dept}\" has no department coordinator yet, so members remain peers. Assign one to organize multi-tier reporting.",
    zh: "「{dept}」暂无部门协调机器人，成员保持平级；指定部门协调机器人后，全员自动归属其下级并支持拖拽建多级结构。",
    "zh-tw": "「{dept}」尚無部門協調機器人，成員維持平級；指定部門協調機器人後，全員自動歸屬其下級並支援拖曳建立多層級結構。",
  },
  "org.inspector.helpIsDeptChief": {
    en: "As Department Coordinator of \"{dept}\", this bot reports to the System Coordinator by default (or directly to you), and manages members in this department.",
    zh: "作为「{dept}」的部门协调机器人（非总协调），默认向总协调机器人汇报（也可改向你直接汇报），本部门成员自动归属你的下级体系。",
    "zh-tw": "作為「{dept}」的部門協調機器人（非總協調），預設向總協調機器人回報（也可改為直接向你回報），本部門成員自動歸屬你的下級體系。",
  },
  "org.inspector.helpIsSysChief": {
    en: "As the sole System Coordinator, this bot reports directly to you. Unassigned bots and department coordinators report under it by default.",
    zh: "作为全局唯一的总协调机器人，直接向你汇报；未归入部门的机器人自动归属你名下，各部门协调机器人默认向你汇报。",
    "zh-tw": "作為全域唯一的總協調機器人，直接向你回報；未歸入部門的機器人自動歸屬你名下，各部門協調機器人預設向你回報。",
  },
  "org.inspector.helpUnderDeptChief": {
    en: "\"{dept}\" is coordinated by \"{chief}\". Choose a manager within this department for multi-tier reporting, or switch departments first.",
    zh: "「{dept}」由部门协调机器人「{chief}」负责，可在本部门内选择上级形成多级结构；如需跨部门请先切换所属部门。",
    "zh-tw": "「{dept}」由部門協調機器人「{chief}」負責，可於本部門內選擇主管形成多層級結構；如需跨部門請先切換所屬部門。",
  },
  "org.inspector.helpUnderSysChief": {
    en: "Unassigned bots report directly to System Coordinator \"{chief}\". Switch departments first to move into a specific team.",
    zh: "未归入部门的机器人直接归属总协调机器人「{chief}」统筹管理；如需划入具体部门请先切换所属部门。",
    "zh-tw": "未歸入部門的機器人直接歸屬總協調機器人「{chief}」統籌管理；如需劃入特定部門請先切換所屬部門。",
  },
  "org.inspector.collabTitle": { en: "Collaboration & handoff rules", zh: "协作与交接规则", "zh-tw": "協作與交接規則" },
  "org.inspector.intraDeptLabel": { en: "Within dept: ", zh: "部门内：", "zh-tw": "部門內：" },
  "org.inspector.intraNoChief": {
    en: "\"{dept}\" has no department coordinator; members collaborate as peers.",
    zh: "「{dept}」暂无部门协调机器人，成员保持平级协作。",
    "zh-tw": "「{dept}」尚無部門協調機器人，成員維持平級協作。",
  },
  "org.inspector.intraIsChief": {
    en: "Coordinates conversations, task delegation, and file handoffs inside this department.",
    zh: "由你统筹决定本部门内的成员对话、任务分工与文件交接。",
    "zh-tw": "由你統籌決定本部門內的成員對話、任務分工與檔案交接。",
  },
  "org.inspector.intraUnderChief": {
    en: "Internal chats and file handoffs are coordinated by {role} \"{chief}\".",
    zh: "部门内的对话与文件交接由{role}「{chief}」统筹决定。",
    "zh-tw": "部門內的對話與檔案交接由{role}「{chief}」統籌決定。",
  },
  "org.inspector.crossDeptLabel": { en: "Cross-dept: ", zh: "跨部门：", "zh-tw": "跨部門：" },
  "org.inspector.crossFree": {
    en: "Currently in free collaboration mode; takes effect when \"Enforce org rules\" is turned on.",
    zh: "当前为自由协作模式；开启「按架构约束」后生效。",
    "zh-tw": "目前為自由協作模式；開啟「依架構約束」後生效。",
  },
  "org.inspector.crossChiefEnabled": {
    en: "\"Cross-dept dispatch\" is on: department coordinators communicate directly across teams.",
    zh: "已开启「跨部门沟通」，跨部门协作由双方部门协调机器人直接沟通对接。",
    "zh-tw": "已開啟「跨部門溝通」，跨部門協作由雙方部門協調機器人直接溝通對接。",
  },
  "org.inspector.crossCentralNamed": {
    en: "\"Cross-dept dispatch\" is off: cross-department work is coordinated by System Coordinator \"{chief}\".",
    zh: "未开启「跨部门沟通」，跨部门协作统一由总协调机器人「{chief}」协调。",
    "zh-tw": "未開啟「跨部門溝通」，跨部門協作統一由總協調機器人「{chief}」協調。",
  },
  "org.inspector.crossCentralFallback": {
    en: "\"Cross-dept dispatch\" is off: cross-department work is coordinated by the System Coordinator (or you).",
    zh: "未开启「跨部门沟通」，跨部门协作统一由总协调机器人（或由你）协调。",
    "zh-tw": "未開啟「跨部門溝通」，跨部門協作統一由總協調機器人（或由你）協調。",
  },
  "org.inspector.requireApproval": { en: "Require approval for outputs", zh: "产物须审批", "zh-tw": "產出須審核" },
  "org.inspector.requireApprovalDesc": {
    en: "Prompt to send key deliverables to Workbench for review",
    zh: "关键产出提醒先送工作台审核",
    "zh-tw": "關鍵產出提醒先送至工作台審核",
  },
  "org.inspector.allowCrossConsult": { en: "Allow cross-role consult", zh: "允许跨岗咨询", "zh-tw": "允許跨職位諮詢" },
  "org.inspector.allowCrossConsultDesc": {
    en: "Still allow lightweight consult queries under enforced rules",
    zh: "强约束下仍允许 consult 轻量问询",
    "zh-tw": "強制約束下仍允許 consult 輕量詢問",
  },
  "org.inspector.chatBtn": { en: "Chat", zh: "对话", "zh-tw": "對話" },
  "org.inspector.labBtn": { en: "Skill Lab", zh: "实验室", "zh-tw": "實驗室" },
  "org.inspector.settingsAria": { en: "Open full settings", zh: "打开完整设置", "zh-tw": "開啟完整設定" },
  "org.inspector.settingsTitle": { en: "Open full bot settings", zh: "打开员工完整设置", "zh-tw": "開啟成員完整設定" },

  "wf.schedDaily": { en: "Daily {time}", zh: "每天 {time}", "zh-tw": "每天 {time}" },
  "wf.schedEveryHours": { en: "Every {count} hr", zh: "每 {count} 小时", "zh-tw": "每 {count} 小時" },
  "wf.schedEveryMinutes": { en: "Every {count} min", zh: "每 {count} 分钟", "zh-tw": "每 {count} 分鐘" },
  "wf.schedManual": { en: "Manual trigger", zh: "手动触发", "zh-tw": "手動觸發" },
  "wf.statusWaiting": { en: "Pending approval", zh: "待审批", "zh-tw": "待審核" },
  "wf.statusCompleted": { en: "Completed", zh: "已完成", "zh-tw": "已完成" },
  "wf.statusFailed": { en: "Failed", zh: "执行失败", "zh-tw": "執行失敗" },
  "wf.statusCancelled": { en: "Stopped", zh: "已终止", "zh-tw": "已終止" },
  "wf.statusRunning": { en: "Running", zh: "运行中", "zh-tw": "執行中" },
  "wf.loadFailed": { en: "Failed to load workflows.", zh: "读取工作流失败。", "zh-tw": "讀取工作流程失敗。" },
  "wf.runFailed": { en: "Failed to run workflow.", zh: "运行工作流失败。", "zh-tw": "執行工作流程失敗。" },
  "wf.saveFailed": { en: "Failed to save.", zh: "保存失败。", "zh-tw": "儲存失敗。" },
  "wf.decideFailed": { en: "Failed to submit decision.", zh: "处理审批失败。", "zh-tw": "處理審核失敗。" },
  "wf.heading": { en: "Fixed & Scheduled Workflows", zh: "固定与定时工作流", "zh-tw": "固定與排程工作流程" },
  "wf.subtitle": {
    en: "Cross-department workflows run directly regardless of org chart rules. Wire them on the canvas or ask your system coordinator to create one.",
    zh: "跨部门固定工作流优先于组织架构约束直接执行；可在画布连线编排，或直接让主协调 Bot 对话创建。",
    "zh-tw": "跨部門固定工作流程優先於組織架構約束直接執行；可在畫布連線編排，或直接請總協調機器人對話建立。",
  },
  "wf.newWorkflow": { en: "New workflow", zh: "新建工作流", "zh-tw": "新增工作流程" },
  "wf.configuredAria": { en: "Configured workflows", zh: "已配置的工作流", "zh-tw": "已設定的工作流程" },
  "wf.loading": { en: "Loading workflows...", zh: "正在加载工作流…", "zh-tw": "正在載入工作流程…" },
  "wf.emptyDesc": {
    en: "No fixed workflows yet. Open the canvas to wire Trigger → Research → Writer → Human Approval → Designer into an automated pipeline.",
    zh: "还没有固定工作流。点击下方按钮打开画布，把「触发器 → 选题员工 → 写手员工 → 人工审批 → 视觉出图」连成自动流水线。",
    "zh-tw": "尚未建立固定工作流程。點擊下方按鈕開啟畫布，將「觸發器 → 選題成員 → 寫手成員 → 人工審核 → 視覺出圖」連成自動化流程。",
  },
  "wf.createFirst": {
    en: "Open canvas to create first workflow",
    zh: "打开画布创建第一条工作流",
    "zh-tw": "開啟畫布建立第一條工作流程",
  },
  "wf.botFallback": { en: "Bot", zh: "员工", "zh-tw": "成員" },
  "wf.approvalGateAria": { en: "Requires human approval", zh: "需人工审批", "zh-tw": "須人工審核" },
  "wf.trippedFallback": {
    en: "Automatically paused after consecutive failures",
    zh: "连续失败已触发自动熔断",
    "zh-tw": "連續失敗已觸發自動熔斷",
  },
  "wf.resetBreaker": { en: "Reset breaker", zh: "解除熔断", "zh-tw": "解除熔斷" },
  "wf.runNow": { en: "Run now", zh: "立即运行", "zh-tw": "立即執行" },
  "wf.editCanvasAria": { en: "Edit \"{name}\" on canvas", zh: "画布编辑「{name}」", "zh-tw": "在畫布編輯「{name}」" },
  "wf.editCanvasTitle": {
    en: "Open infinite canvas to edit nodes and connections",
    zh: "打开无限画布编辑节点与连线",
    "zh-tw": "開啟無限畫布編輯節點與連線",
  },
  "wf.canvasBtn": { en: "Canvas", zh: "画布", "zh-tw": "畫布" },
  "wf.deleteAria": { en: "Delete \"{name}\"", zh: "删除「{name}」", "zh-tw": "刪除「{name}」" },
  "wf.toggleAria": { en: "Toggle \"{name}\"", zh: "启停「{name}」", "zh-tw": "啟停「{name}」" },
  "wf.recentRunsAria": { en: "Recent workflow runs", zh: "近期运行记录", "zh-tw": "近期執行紀錄" },
  "wf.recentRunsTitle": { en: "Recent runs", zh: "近期运行轨迹", "zh-tw": "近期執行軌跡" },
  "wf.recentRunsCount": { en: "Last {count}", zh: "最近 {count} 次", "zh-tw": "最近 {count} 次" },
  "wf.triggerSchedule": { en: "Scheduled", zh: "定时触发", "zh-tw": "排程觸發" },
  "wf.triggerManual": { en: "Manual", zh: "手动触发", "zh-tw": "手動觸發" },
  "wf.viewChat": { en: "View chat", zh: "查看对话", "zh-tw": "檢視對話" },
  "wf.stepCompleted": { en: "Completed", zh: "已完成", "zh-tw": "已完成" },
  "wf.stepWaiting": { en: "Pending approval", zh: "待审批", "zh-tw": "待審核" },
  "wf.stepRunning": { en: "Running in chat...", zh: "对话执行中…", "zh-tw": "對話執行中…" },
  "wf.stepFailed": { en: "Failed", zh: "失败", "zh-tw": "失敗" },
  "wf.stepPending": { en: "Pending", zh: "待执行", "zh-tw": "待執行" },
  "wf.revisePlaceholder": {
    en: "Write revision feedback for \"{bot}\"...",
    zh: "写一句给「{bot}」的返工意见…",
    "zh-tw": "輸入給「{bot}」的修改意見…",
  },
  "wf.waitingStepPrompt": {
    en: "Step {step} \"{stepName}\" finished and is awaiting approval",
    zh: "第 {step} 步「{stepName}」已产出结果，等待审批",
    "zh-tw": "第 {step} 步「{stepName}」已產出結果，等待審核",
  },
  "wf.stopRun": { en: "Stop", zh: "终止", "zh-tw": "終止" },
  "wf.sendRework": { en: "Send rework", zh: "发送返工", "zh-tw": "送出修改" },
  "wf.requestRework": { en: "Request rework", zh: "打回返工", "zh-tw": "退回修改" },
  "wf.approveFinal": { en: "Approve final", zh: "批准定稿", "zh-tw": "核准定稿" },
  "wf.approveContinue": { en: "Approve & continue", zh: "通过并继续", "zh-tw": "核准並繼續" },

  "wf.canvas.defaultStep1Name": { en: "Research & outline", zh: "信息收集与大纲", "zh-tw": "資訊蒐集與大綱" },
  "wf.canvas.defaultStep1Instruction": {
    en: "Gather today's key topics, facts, and angles, and organize them into a clear execution outline.",
    zh: "梳理今日重点方向、关键信息与切入角度，整理成结构清晰的执行大纲。",
    "zh-tw": "整理今日重點方向、關鍵資訊與切入角度，彙整為結構清晰的執行大綱。",
  },
  "wf.canvas.defaultStep2Name": { en: "Content & final output", zh: "内容与成品输出", "zh-tw": "內容與成品輸出" },
  "wf.canvas.defaultStep2Instruction": {
    en: "Turn the upstream outline into a polished final deliverable and post the final result directly in chat.",
    zh: "基于上游交接的大纲润色成完整定稿，直接在对话中输出最终结果。",
    "zh-tw": "依據上游交接的大綱潤飾為完整定稿，直接在對話中輸出最終結果。",
  },
  "wf.canvas.newNodeName": { en: "Bot step {num}", zh: "员工节点 {num}", "zh-tw": "成員節點 {num}" },
  "wf.canvas.cycleError": {
    en: "Cannot create a loop. Connect to a downstream node instead.",
    zh: "不能连接形成循环回路，请连接到下游节点。",
    "zh-tw": "不能連線形成循環迴路，請連線至下游節點。",
  },
  "wf.canvas.nameRequired": {
    en: "Enter a workflow name in the top bar or trigger panel first.",
    zh: "请先在左上角或触发器面板填写工作流名称。",
    "zh-tw": "請先在左上角或觸發器面板填寫工作流程名稱。",
  },
  "wf.canvas.stepRequired": { en: "Add at least 1 bot step.", zh: "请至少添加 1 个员工节点。", "zh-tw": "請至少新增 1 個成員節點。" },
  "wf.canvas.stepIncomplete": {
    en: "Complete the assigned bot and instructions for \"{name}\".",
    zh: "请完善节点「{name}」的负责员工与执行指令。",
    "zh-tw": "請完善節點「{name}」的負責成員與執行指令。",
  },
  "wf.canvas.unnamedNode": { en: "Untitled node", zh: "未命名节点", "zh-tw": "未命名節點" },
  "wf.canvas.unnamedStep": { en: "Untitled step", zh: "未命名步骤", "zh-tw": "未命名步驟" },
  "wf.canvas.triggerDailySummary": {
    en: "Runs daily at {time}",
    zh: "每天 {time} 自动运行",
    "zh-tw": "每天 {time} 自動執行",
  },
  "wf.canvas.triggerHoursSummary": {
    en: "Runs every {count} hr",
    zh: "每 {count} 小时自动运行",
    "zh-tw": "每 {count} 小時自動執行",
  },
  "wf.canvas.triggerMinutesSummary": {
    en: "Runs every {count} min",
    zh: "每 {count} 分钟自动运行",
    "zh-tw": "每 {count} 分鐘自動執行",
  },
  "wf.canvas.triggerManualSummary": { en: "Manual launch only", zh: "仅手动一键启动", "zh-tw": "僅手動一鍵啟動" },
  "wf.canvas.backToList": { en: "Back to list", zh: "返回列表", "zh-tw": "返回清單" },
  "wf.canvas.nameAria": { en: "Workflow name", zh: "工作流名称", "zh-tw": "工作流程名稱" },
  "wf.canvas.namePlaceholder": {
    en: "Workflow name (e.g. Daily Content Pipeline)",
    zh: "输入工作流名称（如：每日爆款内容流水线）",
    "zh-tw": "輸入工作流程名稱（例：每日熱門內容流程）",
  },
  "wf.canvas.stats": { en: "{nodes} nodes · {edges} edges", zh: "{nodes} 节点 · {edges} 连线", "zh-tw": "{nodes} 節點 · {edges} 連線" },
  "wf.canvas.addNode": { en: "Add bot step", zh: "添加员工节点", "zh-tw": "新增成員節點" },
  "wf.canvas.autoLayout": { en: "Auto layout", zh: "自动排布", "zh-tw": "自動排列" },
  "wf.canvas.autoLayoutTitle": {
    en: "Arrange all nodes cleanly by topology",
    zh: "一键按拓扑层级整齐排布所有节点",
    "zh-tw": "一鍵依拓撲層級整齊排列所有節點",
  },
  "wf.canvas.save": { en: "Save workflow", zh: "保存工作流", "zh-tw": "儲存工作流程" },
  "wf.canvas.saveAndRun": { en: "Save & run", zh: "保存并运行", "zh-tw": "儲存並執行" },
  "wf.canvas.closeNoticeAria": { en: "Dismiss notice", zh: "关闭提示", "zh-tw": "關閉提示" },
  "wf.canvas.disconnectAria": { en: "Disconnect edge", zh: "断开连线", "zh-tw": "中斷連線" },
  "wf.canvas.disconnectTitle": { en: "Click to disconnect", zh: "点击断开连线", "zh-tw": "點擊中斷連線" },
  "wf.canvas.triggerStart": { en: "Trigger", zh: "触发起点", "zh-tw": "觸發起點" },
  "wf.canvas.entryCount": { en: "{count} entry", zh: "{count} 入口", "zh-tw": "{count} 入口" },
  "wf.canvas.triggerWireHint": {
    en: "Drag from right dot to connect to first bot",
    zh: "从右侧圆点拉线连接到首位员工",
    "zh-tw": "從右側圓點拉線連線至首位成員",
  },
  "wf.canvas.triggerPortAria": {
    en: "Drag connection from trigger",
    zh: "从触发器拉出连线",
    "zh-tw": "從觸發器拉出連線",
  },
  "wf.canvas.triggerPortTitle": {
    en: "Drag to a bot step to connect",
    zh: "按住拖向员工节点建立连线",
    "zh-tw": "按住拖曳至成員節點建立連線",
  },
  "wf.canvas.selectBotPlaceholder": { en: "Select a bot", zh: "请选择员工", "zh-tw": "請選擇成員" },
  "wf.canvas.unconnected": { en: "Unlinked", zh: "未接入", "zh-tw": "未接入" },
  "wf.canvas.instructionEmptyHint": {
    en: "Click the right panel to enter instructions for this step...",
    zh: "点击右侧面板填写该员工本步的任务指令…",
    "zh-tw": "點擊右側面板填寫此成員本步驟的任務指令…",
  },
  "wf.canvas.humanApproval": { en: "Human approval", zh: "人工审批", "zh-tw": "人工審核" },
  "wf.canvas.nextStepBtn": { en: "Next step", zh: "下一棒", "zh-tw": "下一棒" },
  "wf.canvas.nodePortAria": { en: "Drag connection from \"{name}\"", zh: "从「{name}」拉出连线", "zh-tw": "從「{name}」拉出連線" },
  "wf.canvas.nodePortTitle": {
    en: "Drag to the next step to connect",
    zh: "按住拖向下一节点建立连线",
    "zh-tw": "按住拖曳至下一個節點建立連線",
  },
  "wf.canvas.legendWire": {
    en: "Drag from right dot to connect · Hover edge × to disconnect",
    zh: "从节点右侧圆点拉线连接 · 悬浮连线点 × 断开",
    "zh-tw": "從節點右側圓點拉線連線 · 游標移至連線點 × 中斷",
  },
  "wf.canvas.fitView": { en: "Fit view", zh: "自适应居中", "zh-tw": "自動置中縮放" },

  "wf.inspector.asideAria": { en: "Node configuration", zh: "节点属性配置", "zh-tw": "節點屬性設定" },
  "wf.inspector.triggerTitle": { en: "Trigger & workflow settings", zh: "触发器与工作流设置", "zh-tw": "觸發器與工作流程設定" },
  "wf.inspector.triggerSubtitle": {
    en: "Configure how the workflow starts and which steps run first",
    zh: "定义启动方式与首位接棒员工",
    "zh-tw": "定義啟動方式與首位接棒成員",
  },
  "wf.inspector.wfNamePlaceholder": {
    en: "e.g. Daily Social Media Pipeline",
    zh: "如：每日小红书爆款流水线",
    "zh-tw": "例：每日社群熱門內容流程",
  },
  "wf.inspector.description": { en: "Description (optional)", zh: "业务说明（可选）", "zh-tw": "業務說明（選填）" },
  "wf.inspector.descriptionPlaceholder": {
    en: "Briefly describe what this workflow produces",
    zh: "简述这条固定工作流产出的结果",
    "zh-tw": "簡述這條固定工作流程產出的結果",
  },
  "wf.inspector.triggerMode": { en: "Trigger mode", zh: "触发方式", "zh-tw": "觸發方式" },
  "wf.inspector.modeDaily": { en: "Daily schedule", zh: "每天定时", "zh-tw": "每天排程" },
  "wf.inspector.modeInterval": { en: "Interval schedule", zh: "按间隔周期", "zh-tw": "依間隔週期" },
  "wf.inspector.modeManual": { en: "Manual only", zh: "仅手动触发", "zh-tw": "僅手動觸發" },
  "wf.inspector.entryNodes": { en: "Entry steps (run first on trigger)", zh: "入口节点（触发后首先启动）", "zh-tw": "入口節點（觸發後優先啟動）" },
  "wf.inspector.stepNodeDefault": { en: "Bot step", zh: "员工节点", "zh-tw": "成員節點" },
  "wf.inspector.stepSubtitle": {
    en: "Assign bot, instructions, and downstream connections",
    zh: "配置执行员工、任务指令与下游连线",
    "zh-tw": "設定執行成員、任務指令與下游連線",
  },
  "wf.inspector.deleteNodeAria": { en: "Delete this step", zh: "删除此节点", "zh-tw": "刪除此節點" },
  "wf.inspector.nodeName": { en: "Step name", zh: "节点名称", "zh-tw": "節點名稱" },
  "wf.inspector.nodeNamePlaceholder": {
    en: "e.g. Topic Research / Copywriting / Poster Design",
    zh: "如：热点选题 / 文案撰写 / 海报设计",
    "zh-tw": "例：熱門選題 / 文案撰寫 / 海報設計",
  },
  "wf.inspector.assignedBot": { en: "Assigned AI bot", zh: "执行 AI 员工", "zh-tw": "執行 AI 成員" },
  "wf.inspector.instruction": { en: "Instructions (natural language)", zh: "任务指令（自然语言）", "zh-tw": "任務指令（自然語言）" },
  "wf.inspector.instructionPlaceholder": {
    en: "Write what this step should accomplish in plain language. Real replies from connected upstream bots are handed off automatically.",
    zh: "直接用自然语言写明本节点要完成的任务；上游连线机器人的真实回复会自动通过对话交接给当前机器人。",
    "zh-tw": "直接以自然語言寫明本節點要完成的任務；上游連線機器人的實際回覆會自動透過對話交接給目前機器人。",
  },
  "wf.inspector.finalStepHint": {
    en: "This is a final step. Its final output will be delivered directly in this bot's chat.",
    zh: "此节点为最终步骤，完成后将在该机器人的聊天窗口直接输出最终结果。",
    "zh-tw": "此節點為最終步驟，完成後將在該機器人的聊天視窗直接輸出最終結果。",
  },
  "wf.inspector.handoffHint": {
    en: "When completed, this bot's reply is automatically handed off to connected downstream bots.",
    zh: "完成后，当前机器人的真实回复将自动交接给下游连线机器人。",
    "zh-tw": "完成後，目前機器人的實際回覆將自動交接給下游連線機器人。",
  },
  "wf.inspector.approvalGate": { en: "Wait for approval after completion", zh: "完成后等待审批", "zh-tw": "完成後等待審核" },
  "wf.inspector.approvalGateDesc": {
    en: "Pause the pipeline until approved before advancing",
    zh: "暂停流水线，通过后才流向下一节点",
    "zh-tw": "暫停流程，核准後才推進至下一節點",
  },
  "wf.inspector.downstream": { en: "Downstream steps (edges)", zh: "流向下游节点（连线）", "zh-tw": "流向下游節點（連線）" },
  "wf.inspector.addDownstream": { en: "Add next", zh: "新接一棒", "zh-tw": "新接一棒" },
  "wf.inspector.noDownstreamHint": {
    en: "Click \"Add next\" above or add another step on the canvas and connect it.",
    zh: "点上方「新接一棒」或在画布新增节点后拉线连接。",
    "zh-tw": "點擊上方「新接一棒」或在畫布新增節點後拉線連線。",
  },
} as const satisfies Record<string, DoneBotMessage>;

export const opcWfT = createDoneBotTranslator(OPC_WORKFLOW_MESSAGES);

export function localizeOrgReportsToRefusal(
  refusal: string | null,
  botId: string,
  org: Pick<OpcOrgChartState, "generalDepartmentName">,
  bots: ReadonlyArray<{ id: string; name: string; section?: string; chiefOfStaff?: boolean; hidden?: boolean }>,
): string | null {
  if (!refusal) return null;
  const visible = bots.filter(b => !b.hidden);
  const bot = visible.find(b => b.id === botId);
  const mySec = bot?.section?.trim() || "";
  const dept = mySec || org.generalDepartmentName?.trim() || opcWfT("org.generalDefault");
  const deptChief = visible.find(b => (b.section?.trim() || "") === mySec && b.chiefOfStaff);

  if (refusal.includes("不能向自己汇报")) return opcWfT("org.refusal.self");
  if (refusal.includes("全局唯一的总协调")) {
    return opcWfT("org.refusal.sysChief", { name: bot?.name ?? "" });
  }
  if (refusal.includes("循环汇报")) return opcWfT("org.refusal.cycle");
  if (refusal.includes("暂无部门协调机器人") || refusal.includes("暂无负责人")) {
    return opcWfT("org.refusal.noChiefPeer", { dept });
  }
  if (refusal.includes("不能向同部门成员汇报")) {
    const role = mySec ? opcWfT("org.role.deptCoordinator") : opcWfT("org.role.systemCoordinator");
    return opcWfT("org.refusal.chiefUnderMember", { name: bot?.name ?? "", dept, role });
  }
  if (refusal.includes("已设部门协调机器人")) {
    return opcWfT("org.refusal.mustStayUnderDeptChief", { dept, chief: deptChief?.name ?? "" });
  }
  if (refusal.includes("未归入部门的机器人直接归属")) {
    return opcWfT("org.refusal.mustStayUnderSysChief", { chief: deptChief?.name ?? "" });
  }
  return refusal;
}
