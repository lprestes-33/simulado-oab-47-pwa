(function () {
  'use strict';

  const QUESTIONS = window.OAB_QUESTIONS || [];
  const CORRESPONDENCE = window.OAB_CORRESPONDENCE || {};
  const LETTERS = ['A', 'B', 'C', 'D'];
  const TOTAL_SECONDS = 5 * 3600;
  const STORAGE_KEY = 'simulado_oab_47_pwa_v1';
  const MIN_FONT = 0.9;
  const MAX_FONT = 1.25;

  let appState = {
    currentN: 1,
    mode: 'study', // 'study' | 'exam'
    answers: {},
    revealed: {},
    filterDiscipline: 'ALL',
    filterStatus: 'ALL',
    elapsedSeconds: 0,
    timerRunning: false,
    fontScale: 1.0
  };

  let timerInterval = null;
  let deferredInstallPrompt = null;
  let toastTimeout = null;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(function () {
      el.hidden = true;
    }, 2400);
  }

  function getDisciplines() {
    const seen = [];
    for (let i = 0; i < QUESTIONS.length; i++) {
      const d = QUESTIONS[i].d;
      if (seen.indexOf(d) === -1) seen.push(d);
    }
    return seen;
  }

  function getQuestionStatus(q) {
    const key = String(q.n);
    const ans = appState.answers[key];
    const rev = !!appState.revealed[key];
    if (q.k === '*') return 'ANNULLED';
    if (!ans) return 'UNANSWERED';
    if (!rev) return 'ANSWERED';
    return ans === q.k ? 'CORRECT' : 'WRONG';
  }

  function matchesFilter(q) {
    if (appState.filterDiscipline !== 'ALL' && q.d !== appState.filterDiscipline) return false;
    const st = getQuestionStatus(q);
    if (appState.filterStatus === 'UNANSWERED') return !appState.answers[String(q.n)] && q.k !== '*';
    if (appState.filterStatus === 'CORRECT') return st === 'CORRECT' || q.k === '*';
    if (appState.filterStatus === 'WRONG') return st === 'WRONG';
    return true;
  }

  function getFilteredNumbers() {
    const out = [];
    for (let i = 0; i < QUESTIONS.length; i++) {
      if (matchesFilter(QUESTIONS[i])) out.push(QUESTIONS[i].n);
    }
    return out;
  }

  function computeMetrics() {
    let validCorrect = 0;
    let wrong = 0;
    let answered = 0;
    let validGraded = 0;

    for (let i = 0; i < QUESTIONS.length; i++) {
      const q = QUESTIONS[i];
      const key = String(q.n);
      if (appState.answers[key]) answered++;
      if (q.k === '*') continue;
      if (appState.answers[key] && appState.revealed[key]) {
        validGraded++;
        if (appState.answers[key] === q.k) validCorrect++;
        else wrong++;
      }
    }

    const totalPoints = validCorrect + 1; // +1 ponto oficial da Q47 anulada (*)
    const pct = validGraded > 0 ? Math.round((validCorrect / validGraded) * 100) : 0;
    return {
      correct: totalPoints,
      validCorrect: validCorrect,
      wrong: wrong,
      answered: answered,
      graded: validGraded,
      pct: pct
    };
  }

  function formatClock(sec) {
    const rem = Math.max(0, TOTAL_SECONDS - sec);
    const h = String(Math.floor(rem / 3600)).padStart(2, '0');
    const m = String(Math.floor((rem % 3600) / 60)).padStart(2, '0');
    const s = String(rem % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  }

  function persistState(label) {
    const pill = document.getElementById('save-status');
    try {
      const payload = Object.assign({}, appState, { timerRunning: false });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      if (pill) pill.textContent = label || 'Salvo localmente';
    } catch (err) {
      if (pill) pill.textContent = 'Armazenamento indisponível';
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved && typeof saved === 'object') {
        appState = Object.assign(appState, saved);
        if (!appState.answers || typeof appState.answers !== 'object') appState.answers = {};
        if (!appState.revealed || typeof appState.revealed !== 'object') appState.revealed = {};
        appState.timerRunning = false; // Nunca retoma cronômetro automaticamente ao reabrir
        if (typeof appState.fontScale !== 'number' || isNaN(appState.fontScale)) {
          appState.fontScale = 1.0;
        }
      }
    } catch (err) {
      // Ignora erro de parse e mantém estado inicial
    }
  }

  function applyFontScale() {
    const clamped = Math.min(MAX_FONT, Math.max(MIN_FONT, appState.fontScale));
    appState.fontScale = Number(clamped.toFixed(2));
    document.documentElement.style.setProperty('--q-font-size', `${appState.fontScale}rem`);
  }

  function populateDisciplineSelect() {
    const sel = document.getElementById('filter-discipline');
    if (!sel) return;
    const discs = getDisciplines();
    let html = `<option value="ALL">Todas as Disciplinas (80)</option>`;
    for (let i = 0; i < discs.length; i++) {
      const d = discs[i];
      const count = QUESTIONS.filter(function (q) { return q.d === d; }).length;
      html += `<option value="${escapeHtml(d)}">${escapeHtml(d)} (${count})</option>`;
    }
    sel.innerHTML = html;
    sel.value = appState.filterDiscipline;
  }

  function renderMetrics() {
    const m = computeMetrics();
    const needed = Math.max(0, 40 - m.correct);

    const setTxt = function (id, txt) {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };

    setTxt('stat-correct', `${m.correct} / 80`);
    setTxt('stat-wrong', String(m.wrong));
    setTxt('stat-answered-sub', `${m.answered} de 80 marcadas`);
    setTxt('stat-pct', `${m.pct}%`);
    setTxt('stat-pct-sub', `Base: ${m.graded} válidas conferidas`);

    // Mobile strip
    setTxt('m-stat-correct', `${m.correct}/80`);
    setTxt('m-stat-wrong', String(m.wrong));
    setTxt('m-stat-pct', `${m.pct}%`);
    const mRem = document.getElementById('m-stat-remaining');
    if (mRem) {
      mRem.textContent = needed === 0 ? 'APROVADO!' : `Faltam ${needed}`;
      mRem.className = needed === 0 ? 'is-cyan' : 'is-yellow';
    }

    const elRem = document.getElementById('stat-remaining');
    if (elRem) {
      elRem.textContent = needed === 0 ? 'APROVADO' : `Faltam ${needed}`;
      elRem.className = needed === 0 ? 'metric-value is-cyan' : 'metric-value is-yellow';
    }
    setTxt('stat-goal-sub', needed === 0 ? `Meta de 40/80 atingida (${m.correct} pts)` : 'Mínimo de 50% para 2ª fase');

    const elBadge = document.getElementById('approval-badge');
    if (elBadge) {
      if (m.correct >= 40) {
        elBadge.textContent = `Aprovado na 1ª Fase (${m.correct}/80)`;
        elBadge.className = 'status-badge is-pass';
      } else if (m.answered >= 79 && m.graded >= 79) {
        elBadge.textContent = `Abaixo do corte (${m.correct}/80)`;
        elBadge.className = 'status-badge is-fail';
      } else {
        elBadge.textContent = `Em andamento · ${m.correct}/40 para corte`;
        elBadge.className = 'status-badge is-progress';
      }
    }

    const elBar = document.getElementById('approval-bar');
    if (elBar) {
      const w = Math.min(100, Math.round((m.correct / 80) * 100));
      elBar.style.width = `${w}%`;
      elBar.className = m.correct >= 40 ? 'progress-fill is-pass' : 'progress-fill';
    }

    const btnMode = document.getElementById('btn-mode');
    if (btnMode) {
      btnMode.textContent = appState.mode === 'study' ? 'Modo: Conferência' : 'Modo: Prova';
    }

    setTxt('timer-label', `${appState.timerRunning ? '⏸ ' : ''}${formatClock(appState.elapsedSeconds)}`);
  }

  function renderQuestion() {
    const q = QUESTIONS[appState.currentN - 1];
    if (!q) return;
    const key = String(q.n);
    const userAns = appState.answers[key] || null;
    const isRev = !!appState.revealed[key] || q.k === '*';

    const elNum = document.getElementById('q-number');
    const elDisc = document.getElementById('q-discipline');
    const elTag = document.getElementById('q-status-tag');
    const elCorresp = document.getElementById('q-corresp');
    const elNote = document.getElementById('q-excerpt-note');
    const elStem = document.getElementById('q-stem');
    const elOpts = document.getElementById('options-list');
    const elFb = document.getElementById('feedback-box');
    const elFbTitle = document.getElementById('feedback-title');
    const elFbBody = document.getElementById('feedback-body');

    const numPad = String(q.n).padStart(2, '0');
    if (elNum) elNum.textContent = `Questão ${numPad} / 80`;
    if (elDisc) elDisc.textContent = q.d;

    const mGridLabel = document.getElementById('m-grid-label');
    if (mGridLabel) mGridLabel.textContent = `Q${numPad}/80`;

    if (elCorresp) {
      const c = CORRESPONDENCE[q.n];
      elCorresp.textContent = c ? `Tipo 2: Q${c[0]} · Tipo 3: Q${c[1]} · Tipo 4: Q${c[2]}` : '';
    }

    if (elTag) {
      if (q.k === '*') {
        elTag.textContent = 'Anulada (*) · +1 pt';
        elTag.className = 'status-badge is-progress';
      } else if (isRev && userAns) {
        const ok = userAns === q.k;
        elTag.textContent = ok ? 'Acerto' : 'Erro';
        elTag.className = ok ? 'status-badge is-pass' : 'status-badge is-fail';
      } else if (isRev) {
        elTag.textContent = `Gabarito: ${q.k}`;
        elTag.className = 'status-badge is-progress';
      } else if (userAns) {
        elTag.textContent = `Marcada: ${userAns}`;
        elTag.className = 'status-badge';
      } else {
        elTag.textContent = 'Pendente';
        elTag.className = 'status-badge';
      }
    }

    if (elNote) {
      if (q.excerptNote) {
        elNote.textContent = q.excerptNote;
        elNote.hidden = false;
      } else {
        elNote.hidden = true;
      }
    }

    if (elStem) elStem.textContent = q.s;

    if (elOpts) {
      let html = '';
      for (let i = 0; i < 4; i++) {
        const letter = LETTERS[i];
        let cls = 'option-btn';
        let tag = '';
        if (isRev) {
          if (q.k === letter) {
            cls += ' is-correct';
            tag = userAns === letter ? 'Sua resposta · Gabarito' : 'Gabarito Oficial';
          } else if (userAns === letter && q.k !== '*') {
            cls += ' is-wrong';
            tag = 'Sua marcação';
          } else if (userAns === letter && q.k === '*') {
            cls += ' is-selected';
            tag = 'Marcada (Anulada)';
          }
        } else if (userAns === letter) {
          cls += ' is-selected';
          tag = 'Selecionada';
        }
        html += `<button type="button" class="${cls}" role="radio" aria-checked="${userAns === letter}" data-letter="${letter}">`
          + `<span class="option-letter">${letter}</span>`
          + `<span class="option-text">${escapeHtml(q.o[i])}</span>`
          + `<span class="option-tag">${escapeHtml(tag)}</span>`
          + `</button>`;
      }
      elOpts.innerHTML = html;
    }

    if (elFb && elFbTitle && elFbBody) {
      if (isRev) {
        elFb.hidden = false;
        if (q.k === '*') {
          elFb.className = 'feedback-box is-annulled';
          elFbTitle.className = 'feedback-title is-annulled';
          elFbTitle.textContent = 'Gabarito Oficial: * (Questão Anulada)';
        } else if (userAns === q.k) {
          elFb.className = 'feedback-box';
          elFbTitle.className = 'feedback-title is-correct';
          elFbTitle.textContent = `Resposta Correta — Gabarito Oficial: ${q.k}`;
        } else {
          elFb.className = 'feedback-box is-wrong';
          elFbTitle.className = 'feedback-title is-wrong';
          elFbTitle.textContent = userAns
            ? `Resposta Incorreta (Você marcou ${userAns}) — Gabarito Oficial: ${q.k}`
            : `Gabarito Oficial: ${q.k}`;
        }
        elFbBody.textContent = q.e;
      } else {
        elFb.hidden = true;
      }
    }

    const btnCheck = document.getElementById('btn-check');
    if (btnCheck) {
      btnCheck.disabled = isRev;
      btnCheck.textContent = isRev ? 'Conferido' : 'Conferir Gabarito';
    }
    const mBtnCheck = document.getElementById('m-btn-check');
    const mCheckLabel = document.getElementById('m-check-label');
    if (mBtnCheck) mBtnCheck.disabled = isRev;
    if (mCheckLabel) mCheckLabel.textContent = isRev ? 'Conferido' : 'Conferir';

    const btnClear = document.getElementById('btn-clear-q');
    if (btnClear) btnClear.disabled = !userAns && !appState.revealed[key];
  }

  function renderNavGrid() {
    const grid = document.getElementById('nav-grid');
    const countLabel = document.getElementById('grid-count-label');
    if (!grid) return;
    const visible = getFilteredNumbers();
    if (countLabel) countLabel.textContent = `${visible.length} exibidas`;

    let html = '';
    for (let i = 0; i < QUESTIONS.length; i++) {
      const q = QUESTIONS[i];
      const st = getQuestionStatus(q);
      const isCurrent = q.n === appState.currentN;
      const inFilter = visible.indexOf(q.n) !== -1;
      let cls = 'q-tile';
      if (q.k === '*') cls += ' is-annulled';
      else if (st === 'CORRECT') cls += ' is-correct';
      else if (st === 'WRONG') cls += ' is-wrong';
      else if (st === 'ANSWERED') cls += ' is-answered';
      if (isCurrent) cls += ' is-current';
      if (!inFilter) cls += ' is-dimmed';
      html += `<button type="button" class="${cls}" title="Questão ${q.n} — ${escapeHtml(q.d)}" data-jump="${q.n}">${q.n}</button>`;
    }
    grid.innerHTML = html;
  }

  function renderDisciplineBreakdown() {
    const container = document.getElementById('disc-list');
    if (!container) return;
    const discs = getDisciplines();
    let html = '';
    for (let i = 0; i < discs.length; i++) {
      const d = discs[i];
      const qs = QUESTIONS.filter(function (q) { return q.d === d; });
      let hits = 0;
      for (let j = 0; j < qs.length; j++) {
        const q = qs[j];
        if (q.k === '*') { hits++; continue; }
        const key = String(q.n);
        if (appState.revealed[key] && appState.answers[key] === q.k) hits++;
      }
      const isActive = appState.filterDiscipline === d ? ' is-active' : '';
      html += `<button type="button" class="disc-row${isActive}" data-disc="${escapeHtml(d)}">`
        + `<span class="disc-name">${escapeHtml(d)}</span>`
        + `<span class="disc-stat">${hits}/${qs.length}</span>`
        + `</button>`;
    }
    container.innerHTML = html;
  }

  function renderStatusChips() {
    const chips = document.querySelectorAll('.chip[data-status]');
    for (let i = 0; i < chips.length; i++) {
      const c = chips[i];
      if (c.dataset.status === appState.filterStatus) c.classList.add('active');
      else c.classList.remove('active');
    }
  }

  function renderAll() {
    renderMetrics();
    renderQuestion();
    renderNavGrid();
    renderDisciplineBreakdown();
    renderStatusChips();
  }

  function scrollQuestionTop() {
    const panel = document.getElementById('question-panel');
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    if (rect.top < 0 || rect.top > 180) {
      window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - 108), behavior: 'smooth' });
    }
  }

  function selectOption(letter) {
    const key = String(appState.currentN);
    appState.answers[key] = letter;
    if (appState.mode === 'study') {
      appState.revealed[key] = true;
    }
    renderAll();
    persistState(`Q${appState.currentN} salva (${letter})`);
  }

  function checkCurrentQuestion() {
    const key = String(appState.currentN);
    appState.revealed[key] = true;
    renderAll();
    persistState(`Gabarito Q${appState.currentN} conferido`);
  }

  function clearCurrentAnswer() {
    const key = String(appState.currentN);
    delete appState.answers[key];
    delete appState.revealed[key];
    renderAll();
    persistState(`Marcação Q${appState.currentN} limpa`);
  }

  function jumpTo(n, shouldScroll) {
    if (n < 1 || n > QUESTIONS.length) return;
    appState.currentN = n;
    renderAll();
    persistState();
    if (shouldScroll) scrollQuestionTop();
  }

  function stepQuestion(delta) {
    const visible = getFilteredNumbers();
    if (visible.length === 0) {
      showToast('Nenhuma questão corresponde ao filtro atual.');
      return;
    }
    const idx = visible.indexOf(appState.currentN);
    if (idx === -1) {
      jumpTo(visible[0], true);
      return;
    }
    const nextIdx = (idx + delta + visible.length) % visible.length;
    jumpTo(visible[nextIdx], true);
  }

  function setDisciplineFilter(val) {
    appState.filterDiscipline = val;
    const sel = document.getElementById('filter-discipline');
    if (sel) sel.value = val;
    const visible = getFilteredNumbers();
    if (visible.length > 0 && visible.indexOf(appState.currentN) === -1) {
      appState.currentN = visible[0];
    }
    renderAll();
    persistState();
  }

  function setStatusFilter(val) {
    appState.filterStatus = val;
    const visible = getFilteredNumbers();
    if (visible.length > 0 && visible.indexOf(appState.currentN) === -1) {
      appState.currentN = visible[0];
    }
    renderAll();
    persistState();
  }

  function toggleMode() {
    appState.mode = appState.mode === 'study' ? 'exam' : 'study';
    renderMetrics();
    persistState('Modo alterado');
    showToast(appState.mode === 'study' ? 'Modo Conferência Imediata ativado' : 'Modo Prova Simulada ativado');
  }

  function revealAll() {
    for (let i = 1; i <= QUESTIONS.length; i++) {
      appState.revealed[String(i)] = true;
    }
    renderAll();
    persistState('Prova corrigida');
    showToast('Todas as questões foram conferidas!');
  }

  function toggleTimer() {
    appState.timerRunning = !appState.timerRunning;
    if (appState.timerRunning) startTimerLoop();
    else stopTimerLoop();
    renderMetrics();
    persistState();
  }

  function startTimerLoop() {
    stopTimerLoop();
    timerInterval = setInterval(function () {
      if (appState.elapsedSeconds < TOTAL_SECONDS) {
        appState.elapsedSeconds++;
        const lbl = document.getElementById('timer-label');
        if (lbl) lbl.textContent = `⏸ ${formatClock(appState.elapsedSeconds)}`;
        if (appState.elapsedSeconds % 15 === 0) persistState();
      } else {
        appState.timerRunning = false;
        stopTimerLoop();
        renderMetrics();
        persistState('Tempo esgotado');
        showToast('Tempo de 5 horas esgotado!');
      }
    }, 1000);
  }

  function stopTimerLoop() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function handleReset(btn) {
    if (btn.dataset.armed !== 'true') {
      btn.dataset.armed = 'true';
      btn.classList.add('btn-armed');
      btn.textContent = 'Confirmar?';
      setTimeout(function () {
        if (btn.dataset.armed === 'true') {
          btn.dataset.armed = 'false';
          btn.classList.remove('btn-armed');
          btn.textContent = 'Reiniciar';
        }
      }, 4000);
      return;
    }
    btn.dataset.armed = 'false';
    btn.classList.remove('btn-armed');
    btn.textContent = 'Reiniciar';
    stopTimerLoop();
    const currentFont = appState.fontScale;
    appState = {
      currentN: 1,
      mode: 'study',
      answers: {},
      revealed: {},
      filterDiscipline: 'ALL',
      filterStatus: 'ALL',
      elapsedSeconds: 0,
      timerRunning: false,
      fontScale: currentFont
    };
    const sel = document.getElementById('filter-discipline');
    if (sel) sel.value = 'ALL';
    renderAll();
    persistState('Simulado reiniciado');
    showToast('Simulado reiniciado.');
  }

  function exportSummary() {
    const m = computeMetrics();
    const lines = [
      'RELATÓRIO DO SIMULADO - 47º EXAME DE ORDEM UNIFICADO (OAB)',
      'Caderno: Tipo 1 - Branca | Gabarito Definitivo (06/09/2026)',
      '----------------------------------------------------------',
      `Pontuação total (inclui Q47 anulada): ${m.correct} / 80`,
      `Acertos em questões válidas: ${m.validCorrect}`,
      `Erros: ${m.wrong}`,
      `Questões marcadas: ${m.answered} / 80`,
      `Aproveitamento sobre válidas conferidas: ${m.pct}%`,
      `Tempo decorrido: ${formatClock(TOTAL_SECONDS - appState.elapsedSeconds)}`,
      `Status 1ª Fase (corte 40/80): ${m.correct >= 40 ? 'APROVADO' : 'EM PROGRESSO'}`,
      '',
      'DESEMPENHO POR DISCIPLINA:'
    ];

    const discs = getDisciplines();
    for (let i = 0; i < discs.length; i++) {
      const d = discs[i];
      const qs = QUESTIONS.filter(function (q) { return q.d === d; });
      let hits = 0;
      for (let j = 0; j < qs.length; j++) {
        const q = qs[j];
        if (q.k === '*') { hits++; continue; }
        if (appState.revealed[String(q.n)] && appState.answers[String(q.n)] === q.k) hits++;
      }
      lines.push(`- ${d}: ${hits}/${qs.length}`);
    }

    lines.push('', 'FOLHA DE RESPOSTAS:');
    for (let i = 0; i < QUESTIONS.length; i++) {
      const q = QUESTIONS[i];
      const a = appState.answers[String(q.n)] || '-';
      lines.push(`Q${String(q.n).padStart(2, '0')} (${q.d}): Marcada=${a} | Oficial=${q.k}`);
    }

    const content = lines.join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'relatorio-simulado-oab-47.txt';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('Relatório exportado (.txt)!');
  }

  /* ===================== DRAWER MOBILE ===================== */
  function openDrawer() {
    const drawer = document.getElementById('sidebar-drawer');
    const backdrop = document.getElementById('drawer-backdrop');
    const btn = document.getElementById('btn-open-drawer');
    if (drawer) drawer.classList.add('is-open');
    if (backdrop) backdrop.hidden = false;
    if (btn) btn.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer() {
    const drawer = document.getElementById('sidebar-drawer');
    const backdrop = document.getElementById('drawer-backdrop');
    const btn = document.getElementById('btn-open-drawer');
    if (drawer) drawer.classList.remove('is-open');
    if (backdrop) backdrop.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  }

  /* ===================== TOUCH SWIPE (MOBILE) ===================== */
  function setupSwipe() {
    const panel = document.getElementById('question-panel');
    if (!panel) return;
    let startX = 0;
    let startY = 0;

    panel.addEventListener('touchstart', function (ev) {
      if (ev.touches.length !== 1) return;
      startX = ev.touches[0].clientX;
      startY = ev.touches[0].clientY;
    }, { passive: true });

    panel.addEventListener('touchend', function (ev) {
      if (ev.changedTouches.length !== 1) return;
      const dx = ev.changedTouches[0].clientX - startX;
      const dy = ev.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 75 && Math.abs(dx) > Math.abs(dy) * 1.8) {
        if (dx < 0) stepQuestion(1);
        else stepQuestion(-1);
      }
    }, { passive: true });
  }

  /* ===================== ONLINE / OFFLINE & PWA ===================== */
  function updateNetworkStatus() {
    const pill = document.getElementById('offline-pill');
    if (!pill) return;
    if (navigator.onLine) {
      pill.textContent = 'Online';
      pill.classList.remove('is-offline');
    } else {
      pill.textContent = 'Offline';
      pill.classList.add('is-offline');
    }
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {
          // Registro falha silenciosamente em file://
        });
      });
    }
  }

  function setupInstallPrompt() {
    const btnInstall = document.getElementById('btn-install');
    window.addEventListener('beforeinstallprompt', function (ev) {
      ev.preventDefault();
      deferredInstallPrompt = ev;
      if (btnInstall) btnInstall.hidden = false;
    });

    if (btnInstall) {
      btnInstall.addEventListener('click', async function () {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        const result = await deferredInstallPrompt.userChoice;
        if (result && result.outcome === 'accepted') {
          showToast('Aplicativo instalado!');
        }
        deferredInstallPrompt = null;
        btnInstall.hidden = true;
      });
    }

    window.addEventListener('appinstalled', function () {
      if (btnInstall) btnInstall.hidden = true;
      deferredInstallPrompt = null;
    });
  }

  /* ===================== EVENT BINDING ===================== */
  function bindEvents() {
    const on = function (id, evt, fn) {
      const el = document.getElementById(id);
      if (el) el.addEventListener(evt, fn);
    };

    on('btn-timer', 'click', toggleTimer);
    on('btn-mode', 'click', toggleMode);
    on('btn-grade-all', 'click', function () {
      revealAll();
      closeDrawer();
    });
    on('btn-export', 'click', exportSummary);
    on('btn-reset', 'click', function (ev) { handleReset(ev.currentTarget); });

    on('btn-prev', 'click', function () { stepQuestion(-1); });
    on('btn-next', 'click', function () { stepQuestion(1); });
    on('btn-check', 'click', checkCurrentQuestion);
    on('btn-clear-q', 'click', clearCurrentAnswer);

    // Mobile bottom bar
    on('m-btn-prev', 'click', function () { stepQuestion(-1); });
    on('m-btn-next', 'click', function () { stepQuestion(1); });
    on('m-btn-check', 'click', checkCurrentQuestion);
    on('m-btn-grid', 'click', openDrawer);

    // Drawer & HUD toggle
    on('btn-open-drawer', 'click', openDrawer);
    on('btn-close-drawer', 'click', closeDrawer);
    on('drawer-backdrop', 'click', closeDrawer);

    on('btn-toggle-hud', 'click', function (ev) {
      const hud = document.getElementById('hud-section');
      if (!hud) return;
      const open = hud.classList.toggle('is-open');
      ev.currentTarget.setAttribute('aria-expanded', String(open));
    });

    // Font size controls
    on('btn-font-dec', 'click', function () {
      appState.fontScale -= 0.08;
      applyFontScale();
      persistState();
    });
    on('btn-font-inc', 'click', function () {
      appState.fontScale += 0.08;
      applyFontScale();
      persistState();
    });

    // Filter select
    on('filter-discipline', 'change', function (ev) {
      setDisciplineFilter(ev.target.value);
    });

    // Delegated clicks: options
    const optsEl = document.getElementById('options-list');
    if (optsEl) {
      optsEl.addEventListener('click', function (ev) {
        const btn = ev.target.closest('button[data-letter]');
        if (!btn) return;
        selectOption(btn.dataset.letter);
      });
    }

    // Delegated clicks: nav grid
    const gridEl = document.getElementById('nav-grid');
    if (gridEl) {
      gridEl.addEventListener('click', function (ev) {
        const btn = ev.target.closest('button[data-jump]');
        if (!btn) return;
        jumpTo(Number(btn.dataset.jump), true);
        closeDrawer();
      });
    }

    // Delegated clicks: discipline breakdown
    const discEl = document.getElementById('disc-list');
    if (discEl) {
      discEl.addEventListener('click', function (ev) {
        const btn = ev.target.closest('button[data-disc]');
        if (!btn) return;
        const target = btn.dataset.disc;
        setDisciplineFilter(appState.filterDiscipline === target ? 'ALL' : target);
        closeDrawer();
      });
    }

    // Status chips
    const chips = document.querySelectorAll('.chip[data-status]');
    for (let i = 0; i < chips.length; i++) {
      chips[i].addEventListener('click', function (ev) {
        setStatusFilter(ev.currentTarget.dataset.status);
      });
    }

    // Keyboard shortcuts (ignoring Ctrl/Alt/Meta combos)
    document.addEventListener('keydown', function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key === 'Escape') {
        closeDrawer();
        return;
      }
      const tag = ev.target ? ev.target.tagName : '';
      if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (ev.key === 'ArrowRight') {
        ev.preventDefault();
        stepQuestion(1);
      } else if (ev.key === 'ArrowLeft') {
        ev.preventDefault();
        stepQuestion(-1);
      } else if (ev.key === 'Enter' && tag !== 'BUTTON') {
        checkCurrentQuestion();
      } else {
        const upper = ev.key.toUpperCase();
        if (LETTERS.indexOf(upper) !== -1) {
          selectOption(upper);
        }
      }
    });

    // Pause timer automatically if user leaves tab
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && appState.timerRunning) {
        appState.timerRunning = false;
        stopTimerLoop();
        renderMetrics();
        persistState('Cronômetro pausado');
      }
    });

    window.addEventListener('online', updateNetworkStatus);
    window.addEventListener('offline', updateNetworkStatus);
  }

  function initApp() {
    loadState();
    applyFontScale();
    populateDisciplineSelect();
    bindEvents();
    setupSwipe();
    updateNetworkStatus();
    setupInstallPrompt();
    registerServiceWorker();
    renderAll();
  }

  initApp();
})();
