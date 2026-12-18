"use strict";

const bank = window.QUESTION_BANK;
const { questions, chapters, refs } = bank;
const byId = new Map(questions.map(q => [q.id, q]));
const app = document.getElementById("app");
const storageKey = "xigai-study-217-v1";
const esc = value => String(value).replace(/[&<>"']/g, ch => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
));
const chapterTitle = id => chapters[id].replace(" · ", "　");
const chapterShort = id => chapters[id].split(" · ")[0];
const key = choices => [...choices].sort().join("");
const flag = (condition, attr) => condition ? " " + attr : "";
const labels = { practice: "题库", wrong: "错题", saved: "收藏" };

let persistence = true;
function readStorage() {
  try {
    return JSON.parse(localStorage.getItem(storageKey) || "{}") || {};
  } catch {
    return {};
  }
}

const stored = readStorage();
const records = Object.fromEntries(Object.entries(stored.records || {}).filter(([id, value]) =>
  byId.has(Number(id)) && ["correct", "incorrect"].includes(value)));
const favorites = new Set((Array.isArray(stored.favorites) ? stored.favorites : []).filter(id => byId.has(id)));
let theme = stored.theme === "dark" ? "dark" : "light";
let resume = byId.has(stored.resume) ? stored.resume : 1;
function validExam(exam) {
  return exam && Array.isArray(exam.ids) && exam.ids.length > 0 && exam.ids.length <= questions.length &&
    exam.ids.every(id => byId.has(id)) && Number.isFinite(exam.until) &&
    Number.isInteger(exam.index) && exam.index >= 0 && exam.index < exam.ids.length &&
    exam.answers && typeof exam.answers === "object";
}
let running = validExam(stored.running) ? stored.running : null;
let finished = validExam(stored.finished) ? stored.finished : null;
let page = running ? "exam" : "home";
const filters = { chapter: "all", type: "all", status: "all", text: "" };
let current = resume;
let picked = [];
let feedback = "";
let examReview = false;
let showGrid = true;

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ records, favorites: [...favorites], theme, resume, running, finished }));
  } catch {
    persistence = false;
  }
}

function announce(message) {
  document.getElementById("announce").textContent = message;
}

function counts() {
  const marks = Object.values(records);
  return { done: marks.length, wrong: marks.filter(item => item === "incorrect").length };
}

function applyTheme() {
  const button = document.getElementById("theme");
  document.documentElement.dataset.theme = theme;
  button.textContent = theme === "dark" ? "浅色" : "深色";
  button.setAttribute("aria-pressed", String(theme === "dark"));
}

function navigate(target, chapter, status) {
  page = target;
  filters.chapter = chapter === undefined ? "all" : String(chapter);
  filters.type = "all";
  filters.status = status || "all";
  filters.text = "";
  feedback = "";
  picked = [];
  current = page === "practice" && chapter === undefined && !status ? resume : null;
  render();
  app.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: "instant" });
}

function matching() {
  const query = filters.text.trim().toLowerCase();
  return questions.filter(q => {
    const showing = q.id === current && Boolean(feedback);
    if (page === "wrong" && records[q.id] !== "incorrect" && !showing) return false;
    if (page === "saved" && !favorites.has(q.id) && !showing) return false;
    if (filters.chapter !== "all" && filters.chapter !== String(q.c)) return false;
    if (filters.type !== "all" && q.m !== (filters.type === "multi")) return false;
    if (filters.status === "extra" && !q.siteNo) return false;
    if (filters.status === "unanswered" && records[q.id] && !showing) return false;
    if (!query) return true;
    if (/^#?\d+$/.test(query)) return q.id === Number(query.replace("#", ""));
    return [q.s, ...Object.values(q.o), chapterTitle(q.c)].some(text => text.toLowerCase().includes(query));
  });
}

function home() {
  const summary = counts();
  return '<section class="hero"><div><p class="course">习近平新时代中国特色社会主义思想概论</p>' +
    '<h1>习中特刷题</h1><p class="hero-copy">128 道单选 · 89 道多选 · 含 18 道补充题</p>' +
    '<div class="hero-actions"><button class="btn primary" data-page="practice">' +
    (summary.done || resume !== 1 ? "继续练习" : "开始刷题") +
    '</button><button class="btn" data-page="exam">' + (running ? "继续模拟考" : "开始模拟考") +
    '</button></div></div><div class="hero-count"><strong>' + questions.length +
    '</strong><span>道选择题</span></div></section><section class="stats" aria-label="学习进度">' +
    stat("已作答", summary.done + " / " + questions.length, "practice") +
    stat("未作答", questions.length - summary.done, "practice", "unanswered") +
    stat("待重练", summary.wrong, "wrong") + stat("已收藏", favorites.size, "saved") +
    '</section><section><div class="section-bar"><h2>按章节练习</h2>' +
    '<button class="btn" data-page="practice" data-status="extra">只练 18 道补充题</button></div>' +
    '<div class="chapter-grid">' + chapters.map((_, id) => {
      const items = questions.filter(q => q.c === id);
      const completed = items.filter(q => records[q.id]).length;
      return '<button class="chapter" data-page="practice" data-chapter="' + id + '"><strong>' +
        esc(chapterTitle(id)) + '</strong><span class="chapter-count">' + completed + " / " +
        items.length + ' 题</span><span class="measure" aria-hidden="true"><i style="width:' +
        Math.round(completed / items.length * 100) + '%"></i></span></button>';
    }).join("") + "</div></section>";
}

function stat(label, value, target, status) {
  return '<button class="stat" data-page="' + target + '"' +
    (status ? ' data-status="' + status + '"' : "") + "><span>" + esc(label) +
    "</span><strong>" + esc(value) + "</strong></button>";
}

function select(id, label, options, selected, name) {
  return '<span class="select"><select id="' + id + '" aria-label="' + esc(label) + '"' +
    (name ? ' name="' + name + '"' : "") + ">" + options.map(([value, text]) =>
    '<option value="' + esc(value) + '"' + flag(String(value) === String(selected), "selected") +
    ">" + esc(text) + "</option>").join("") + "</select></span>";
}

function practice() {
  const items = matching();
  if (items.length && !items.some(q => q.id === current)) {
    current = items[0].id;
    picked = [];
    feedback = "";
  }
  const q = items.find(item => item.id === current);
  if (q && page === "practice" && resume !== q.id) {
    resume = q.id;
    persist();
  }
  const head = '<div class="section-bar"><h1>' + labels[page] + '</h1><span class="muted">' +
    items.length + ' 道</span></div><div class="controls"><input type="search" id="search" ' +
    'aria-label="搜索题干、选项或题号" placeholder="搜索题干、选项或题号" value="' + esc(filters.text) + '">' +
    select("chapter", "章节", [["all", "全部章节"], ...chapters.map((_, id) => [id, chapterShort(id)])], filters.chapter) +
    select("type", "题型", [["all", "全部题型"], ["single", "单选"], ["multi", "多选"]], filters.type) +
    select("status", "做题范围", [["all", "全部来源"], ["extra", "18 道补充题"], ["unanswered", "仅未作答"]], filters.status) +
    '<button class="btn" data-act="random"' + flag(!items.length, "disabled") + ">随机一题</button></div>";
  if (!q) {
    const title = page === "wrong" && !counts().wrong ? "当前没有待重练的错题" :
      page === "saved" && !favorites.size ? "还没有收藏题目" : "没有符合条件的题目";
    return head + empty(title, page === "saved" ? "做题时点击收藏，即可在这里重练。" : "可以先去题库练习，或调整筛选条件。");
  }
  const index = items.indexOf(q);
  const actions = '<div class="actions">' + (feedback
    ? '<button type="button" class="btn" data-act="retry">重新作答</button>'
    : '<button class="btn primary" id="submit-answer" type="submit"' + flag(!picked.length, "disabled") +
      '>提交答案</button><button type="button" class="btn" data-act="reveal">查看解析</button>') + "</div>";
  return head + '<div class="practice-grid">' + questionPanel(q, picked, feedback, actions, index, items.length, false) +
    rail(items.map(q => q.id), q.id, "第 " + (index + 1) + " / " + items.length + " 题", id => records[id]) + "</div>";
}

function empty(title, message) {
  return '<section class="panel empty"><h2>' + esc(title) + '</h2><p class="muted">' + esc(message) + "</p></section>";
}

function rail(ids, currentId, subtitle, grade) {
  return '<aside class="panel right-block"><div class="section-bar"><h2>答题卡</h2>' +
    '<button class="btn" data-act="grid" aria-expanded="' + showGrid + '">' + (showGrid ? "收起" : "展开") +
    '</button></div><p class="muted">' + esc(subtitle) + '</p><div class="grid"' +
    flag(!showGrid, "hidden") + ">" + ids.map(id => (
    '<button type="button" class="' + (grade(id) || "") + '" data-id="' + id +
      '" aria-label="题库总第 ' + id + ' 题" aria-current="' + (id === currentId) + '">' + id + "</button>"
  )).join("") + "</div></aside>";
}

function questionPanel(q, choices, result, action, index, length, isExam) {
  const pickedKeys = new Set(choices);
  const options = Object.entries(q.o).map(([letter, value]) => {
    const isAnswer = q.a.includes(letter);
    const style = !result ? "" : isAnswer ? " correct" : pickedKeys.has(letter) ? " incorrect" : "";
    const status = style ? '<span class="option-status">' + (isAnswer ? "正确选项" : "选错") + '</span>' : "";
    return '<label class="option' + style + '"><input type="' + (q.m ? "checkbox" : "radio") +
      '" name="choice" value="' + letter + '"' + flag(pickedKeys.has(letter), "checked") +
      flag(Boolean(result), "disabled") + '><span class="letter">' + letter +
      '</span><span>' + esc(value) + status + "</span></label>";
  }).join("");
  const saved = favorites.has(q.id);
  const isLast = index === length - 1;
  const nav = '<div class="actions"><button type="button" class="btn" data-move="-1"' +
    flag(index === 0, "disabled") + '>上一题</button><button type="button" class="btn' +
    (result && !isLast ? " primary" : "") + '" data-move="1"' +
    flag(isLast, "disabled") + ">下一题</button></div>";
  const favorite = isExam ? "" : '<button class="btn' + (saved ? " active" : "") +
    '" type="button" data-act="favorite" aria-pressed="' + saved + '">' + (saved ? "已收藏" : "收藏") + "</button>";
  return '<article class="panel"><div class="qtop"><div class="meta"><span class="badge">' +
    (q.m ? "多选题" : "单选题") + "</span>" + (q.siteNo ? '<span class="badge extra">补充题</span>' : "") +
    "<span>总第 " + q.id + " 题</span><span>" + esc(chapterShort(q.c)) +
    "</span></div>" + favorite + '</div><h2 class="stem" id="stem" tabindex="-1">' + esc(q.s) +
    '</h2><form id="answer-form"><fieldset class="options" aria-labelledby="stem"><legend class="sr-only">' +
    (q.m ? "选择所有正确选项" : "选择一个正确选项") + "</legend>" + options +
    '</fieldset><div class="end-row">' + action + nav + "</div></form>" +
    (result ? answer(q, result, choices) : "") + "</article>";
}

function answer(q, status, choices) {
  const heading = status === "incorrect" ? "答错了" : status === "correct" ? "回答正确" :
    status === "blank" ? "未作答" : "参考答案";
  const note = choices.length && status === "incorrect" ? "　你的答案 " + choices.join("、") : "";
  const source = q.p ? "2023 版教材第 " + esc(q.p) + " 页" :
    q.siteNo ? "来源：参考网站" + esc(chapterShort(q.c)) + "第 " + q.siteNo + " 题（整理）" : esc(chapterTitle(q.c));
  return '<section class="result' + (status === "incorrect" ? " bad" : "") + '" tabindex="-1"><strong>' +
    heading + "　正确答案 " + [...q.a].join("、") + esc(note) + "</strong><p>" + esc(q.e) +
    '</p><div class="sources"><span>' + source + "</span>" + q.refs.map(i => (
      '<a target="_blank" rel="noopener noreferrer" href="' + esc(refs[i].url) + '">' + esc(refs[i].name) + "</a>"
    )).join("") + "</div></section>";
}

function exam() {
  if (running) {
    const ids = running.ids;
    const q = byId.get(ids[running.index]);
    const done = ids.filter(id => (running.answers[id] || []).length).length;
    return '<div class="section-bar"><h1>模拟考</h1><span class="clock" id="clock"></span></div>' +
      '<div class="practice-grid">' + questionPanel(q, running.answers[q.id] || [], "",
        '<button class="btn primary" type="button" data-act="finish">交卷</button>', running.index, ids.length, true) +
      rail(ids, q.id, "已答 " + done + " / " + ids.length + " 题", id =>
        (running.answers[id] || []).length ? "correct" : "") + "</div>";
  }
  const score = finished ? examStats(finished) : null;
  const summary = score ? '<section class="panel"><div class="section-bar"><h2>上次模拟考</h2>' +
    '<button class="btn" data-act="exam-review" aria-expanded="' + examReview + '">' +
    (examReview ? "收起解析" : "查看试卷与解析") + '</button></div><div class="score"><strong>' +
    score.right + " / " + finished.ids.length + "</strong><span class=\"muted\">答对 " +
    score.right + " 题 · 答错 " + score.wrong + " 题 · 未答 " + score.blank + " 题</span></div>" +
    (examReview ? examAnswers(finished) : "") + "</section>" : "";
  return '<div class="section-bar"><h1>模拟考</h1></div><section class="panel">' +
    '<form class="exam-form" id="exam-form"><label class="form-label">抽题范围' +
    select("exam-scope", "抽题范围", [["all", "全题库"], ["extra", "仅补充题"], ...chapters.map((_, id) => [id, chapterShort(id)])], "all", "scope") +
    '</label><label class="form-label">题量' + select("exam-size", "题量", [], "", "size") +
    '</label><label class="form-label">时长' + select("exam-time", "时长", [10, 15, 20, 30, 45].map(n => [n, n + " 分钟"]), 20, "minutes") +
    '</label><div class="actions"><button type="submit" class="btn primary">开始模拟考</button>' +
    '<span class="muted">随机抽题，交卷后显示正确答案。到时自动交卷。</span></div></form></section>' +
    (summary ? '<div style="margin-top:12px">' + summary + "</div>" : "");
}

function examPool(scope) {
  if (scope === "all") return questions;
  if (scope === "extra") return questions.filter(q => q.siteNo);
  return questions.filter(q => String(q.c) === scope);
}

function refreshExamSizes() {
  const scope = document.getElementById("exam-scope");
  const selectSize = document.getElementById("exam-size");
  if (!scope || !selectSize) return;
  const count = examPool(scope.value).length;
  const amounts = count > 50 ? [10, 20, 30, 50] : [...new Set([5, 10, 20, count])].filter(n => n <= count);
  selectSize.innerHTML = amounts.map(n => '<option value="' + n + '">' + n + " 道</option>").join("");
  selectSize.value = String(amounts.includes(20) ? 20 : amounts.at(-1));
}

function examStats(exam) {
  return exam.ids.reduce((tally, id) => {
    const choices = exam.answers[id] || [];
    if (!choices.length) tally.blank++;
    else if (key(choices) === byId.get(id).a) tally.right++;
    else tally.wrong++;
    return tally;
  }, { right: 0, wrong: 0, blank: 0 });
}

function examAnswers(exam) {
  return exam.ids.map(id => {
    const q = byId.get(id);
    const choices = exam.answers[id] || [];
    const grade = !choices.length ? "blank" : key(choices) === q.a ? "correct" : "incorrect";
    return '<details class="review"><summary>' + id + "．" + esc(q.s) + "</summary><ul>" +
      Object.entries(q.o).map(([letter, value]) => "<li>" + letter + "．" + esc(value) + "</li>").join("") +
      "</ul>" + answer(q, grade, choices) + "</details>";
  }).join("");
}

function startExam(form) {
  const data = new FormData(form);
  const items = examPool(data.get("scope")).map(q => q.id);
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  const count = Number(data.get("size"));
  const minutes = Number(data.get("minutes"));
  if (!count || count > items.length || !minutes) return;
  running = { ids: items.slice(0, count), index: 0, until: Date.now() + minutes * 60000, answers: {} };
  showGrid = true;
  persist();
  render();
}

function finishExam(automatic = false) {
  if (!running) return;
  for (const id of running.ids) {
    const choices = running.answers[id] || [];
    if (choices.length) records[id] = key(choices) === byId.get(id).a ? "correct" : "incorrect";
  }
  finished = running;
  running = null;
  examReview = false;
  persist();
  render();
  announce(automatic ? "考试时间到，已自动交卷。" : "已交卷。");
}

function updateTimer() {
  if (!running) return;
  const remaining = Math.ceil((running.until - Date.now()) / 1000);
  if (remaining <= 0) {
    finishExam(true);
    return;
  }
  const clock = document.getElementById("clock");
  if (clock) clock.textContent = [Math.floor(remaining / 60), remaining % 60].map(n => String(n).padStart(2,"0")).join(":");
}

function render() {
  document.querySelectorAll(".nav [data-page]").forEach(button => {
    if (button.dataset.page === page) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  document.getElementById("wrong-count").textContent = counts().wrong || "";
  app.innerHTML = page === "home" ? home() : page === "exam" ? exam() : practice();
  if (!persistence) app.insertAdjacentHTML("afterbegin", '<p class="notice">浏览器未允许保存，本次页面仍可练习。</p>');
  refreshExamSizes();
  updateTimer();
}

function focusStem() {
  document.getElementById("stem")?.focus({ preventScroll: true });
}

function goTo(id) {
  if (page === "exam" && running) {
    const index = running.ids.indexOf(id);
    if (index < 0) return;
    running.index = index;
    persist();
  } else {
    current = id;
    picked = [];
    feedback = "";
  }
  render();
  focusStem();
}

document.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button || button.disabled) return;
  const { page: target, chapter, status, act, id, move } = button.dataset;
  if (target) {
    navigate(target, chapter, status);
  } else if (button.id === "theme") {
    theme = theme === "light" ? "dark" : "light";
    applyTheme();
    persist();
  } else if (id) {
    goTo(Number(id));
  } else if (move) {
    const ids = page === "exam" && running ? running.ids : matching().map(q => q.id);
    const index = page === "exam" && running ? running.index : ids.indexOf(current);
    const next = ids[index + Number(move)];
    if (next) goTo(next);
  } else if (act === "grid") {
    showGrid = !showGrid;
    render();
  } else if (act === "random") {
    const all = matching();
    const other = all.filter(q => q.id !== current);
    const choices = other.length ? other : all;
    if (choices.length) goTo(choices[Math.floor(Math.random() * choices.length)].id);
  } else if (act === "favorite") {
    if (favorites.has(current)) favorites.delete(current);
    else favorites.add(current);
    persist();
    render();
  } else if (act === "retry") {
    goTo(current);
  } else if (act === "reveal") {
    feedback = "revealed";
    render();
    announce("正确答案 " + byId.get(current).a);
  } else if (act === "finish") {
    if (running && examStats(running).blank && !window.confirm("还有题目未作答，确定现在交卷吗？")) return;
    finishExam();
  } else if (act === "exam-review") {
    examReview = !examReview;
    render();
  }
});

app.addEventListener("input", event => {
  if (event.target.id !== "search") return;
  const position = event.target.selectionStart;
  filters.text = event.target.value;
  current = null;
  render();
  const search = document.getElementById("search");
  search.focus();
  if (position !== null) search.setSelectionRange(position, position);
});

app.addEventListener("change", event => {
  const control = event.target;
  if (control.id === "exam-scope") {
    refreshExamSizes();
  } else if (["chapter", "type", "status"].includes(control.id)) {
    filters[control.id] = control.value;
    current = null;
    feedback = "";
    picked = [];
    render();
    document.getElementById(control.id).focus();
  } else if (control.name === "choice") {
    const choices = [...app.querySelectorAll('input[name="choice"]:checked')].map(input => input.value);
    if (page === "exam" && running) {
      running.answers[running.ids[running.index]] = choices;
      persist();
      render();
      app.querySelector('input[name="choice"][value="' + control.value + '"]')?.focus();
    } else {
      picked = choices;
      const q = byId.get(current);
      if (!q.m && key(choices) === q.a) {
        control.form.requestSubmit();
      } else {
        document.getElementById("submit-answer").disabled = !choices.length;
      }
    }
  }
});

app.addEventListener("submit", event => {
  event.preventDefault();
  if (event.target.id === "exam-form") {
    startExam(event.target);
  } else if (page !== "exam" && picked.length && !feedback) {
    const q = byId.get(current);
    if (!q) return;
    feedback = key(picked) === q.a ? "correct" : "incorrect";
    records[current] = feedback;
    persist();
    render();
    app.querySelector(".result")?.focus({ preventScroll: true });
    announce((feedback === "correct" ? "回答正确" : "回答有误") + "。正确答案 " + q.a);
  }
});

applyTheme();
render();
window.setInterval(updateTimer, 1000);
