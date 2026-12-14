(() => {
  const STORAGE_KEY = "theology3_mock_exam_v2";
  const baseParts = window.THEOLOGY_PARTS || [];
  const allQuestions = baseParts.flatMap((p) => p.questions);
  const allInOnePart = {
    id: "all",
    shortTitle: "All-in-One: Full Exam",
    title: "All-in-One: Master Finals Mock Exam (Parts 1–4)",
    description: `Complete ${allQuestions.length}-question examination covering all 14 Church documents (1891–2015). Answers remain hidden until submission.`,
    questions: allQuestions,
    isAllInOne: true
  };
  const parts = [...baseParts, allInOnePart];

  const state = loadState();
  let activePartId = state.activePartId || (parts[0] && parts[0].id);
  let filterPinnedOnly = false;
  let elapsedSeconds = state.elapsedSeconds || 0;

  // DOM Elements
  const partTabsEl = document.getElementById("part-tabs");
  const topbarPartNameEl = document.getElementById("topbar-part-name");
  const examBannerEl = document.getElementById("exam-banner");
  const questionsEl = document.getElementById("questions-container");
  const partFooterEl = document.getElementById("part-footer");
  const overallBadgeEl = document.getElementById("overall-badge");
  const railEl = document.getElementById("left-rail");
  const railNumbersEl = document.getElementById("rail-numbers");
  const btnExpandRail = document.getElementById("btn-expand-rail");
  const btnFilterPinned = document.getElementById("btn-filter-pinned");
  const btnRailParts = document.getElementById("btn-rail-parts");
  const btnRailRules = document.getElementById("btn-rail-rules");
  const rulesBoxEl = document.getElementById("rules-box");
  const btnTopSubmit = document.getElementById("btn-top-submit");
  const timerDisplayEl = document.getElementById("timer-display");
  const btnToggleTimer = document.getElementById("btn-toggle-timer");
  const btnTranscript = document.getElementById("btn-transcript");
  const btnResetAll = document.getElementById("btn-reset-all");
  const modalEl = document.getElementById("transcript-modal");
  const modalBackdropEl = document.getElementById("modal-backdrop");
  const closeModalBtn = document.getElementById("close-modal");
  const transcriptBodyEl = document.getElementById("transcript-body");

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          activePartId: parsed.activePartId || null,
          answers: parsed.answers || {},
          submitted: parsed.submitted || {},
          pinned: parsed.pinned || {},
          elapsedSeconds: parsed.elapsedSeconds || 0
        };
      }
    } catch (_) {}
    return { activePartId: null, answers: {}, submitted: {}, pinned: {}, elapsedSeconds: 0 };
  }

  function saveState() {
    state.activePartId = activePartId;
    state.elapsedSeconds = elapsedSeconds;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  // Live Elapsed Timer (Canvas style)
  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  timerDisplayEl.textContent = formatTime(elapsedSeconds);
  setInterval(() => {
    elapsedSeconds++;
    timerDisplayEl.textContent = formatTime(elapsedSeconds);
    if (elapsedSeconds % 5 === 0) saveState();
  }, 1000);

  btnToggleTimer.addEventListener("click", () => {
    const block = timerDisplayEl.parentElement;
    const isHidden = block.classList.toggle("hidden");
    btnToggleTimer.style.transform = isHidden ? "rotate(180deg)" : "";
  });

  function normalizeLatinTitle(str) {
    return String(str || "")
      .trim()
      .toLowerCase()
      .replace(/['’`]/g, "")
      .replace(/\s+/g, " ");
  }

  function isIdentificationCorrect(q, userVal) {
    const norm = normalizeLatinTitle(userVal);
    if (!norm) return false;
    const accepted = q.acceptedAnswers || [q.answer];
    return accepted.some((ans) => normalizeLatinTitle(ans) === norm);
  }

  function getQuestionMaxPoints(q) {
    if (q.type === "matching") return q.items.length;
    return 1;
  }

  function isQuestionAnswered(q) {
    const val = state.answers[q.id];
    if (q.type === "mcq") return typeof val === "number";
    if (q.type === "identification") return String(val || "").trim().length > 0;
    if (q.type === "matching") {
      return Boolean(val && typeof val === "object" && q.items.every((item) => Boolean(val[item.id])));
    }
    return false;
  }

  function scoreQuestion(q) {
    const ans = state.answers[q.id];
    if (q.type === "mcq") return ans === q.answer ? 1 : 0;
    if (q.type === "identification") return isIdentificationCorrect(q, ans) ? 1 : 0;
    if (q.type === "matching") {
      if (!ans || typeof ans !== "object") return 0;
      return q.items.reduce((sum, item) => sum + (ans[item.id] === item.answer ? 1 : 0), 0);
    }
    return 0;
  }

  function scorePart(part) {
    let earned = 0;
    let total = 0;
    for (const q of part.questions) {
      total += getQuestionMaxPoints(q);
      if (state.submitted[part.id]) earned += scoreQuestion(q);
    }
    return { earned, total };
  }

  function countAnsweredInPart(part) {
    return part.questions.filter(isQuestionAnswered).length;
  }

  function updateOverallBadge() {
    if (state.submitted["all"]) {
      const s = scorePart(allInOnePart);
      const pct = s.total ? Math.round((s.earned / s.total) * 100) : 0;
      overallBadgeEl.textContent = `${pct}%`;
      return;
    }
    let totalEarned = 0;
    let totalPossible = 0;
    for (const p of baseParts) {
      const s = scorePart(p);
      totalPossible += s.total;
      if (state.submitted[p.id]) totalEarned += s.earned;
    }
    const pct = totalPossible ? Math.round((totalEarned / totalPossible) * 100) : 0;
    overallBadgeEl.textContent = `${pct}%`;
  }

  function renderTabs(activePart) {
    partTabsEl.innerHTML = "";
    topbarPartNameEl.textContent = activePart.shortTitle;

    for (const p of parts) {
      const isSubmitted = Boolean(state.submitted[p.id]);
      const { earned, total } = scorePart(p);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `part-pill ${p.id === activePartId ? "active" : ""}`;
      btn.innerHTML = `
        <span>${p.shortTitle}</span>
        <span class="pill-score">${isSubmitted ? `${earned}/${total}` : `${total} pts`}</span>
      `;
      btn.addEventListener("click", () => {
        activePartId = p.id;
        filterPinnedOnly = false;
        btnFilterPinned.classList.remove("active-filter");
        saveState();
        renderAll();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      partTabsEl.appendChild(btn);
    }
  }

  function renderBanner(part) {
    const isSubmitted = Boolean(state.submitted[part.id]);
    const { earned, total } = scorePart(part);
    const pct = total ? Math.round((earned / total) * 100) : 0;

    examBannerEl.innerHTML = `
      <div>
        <h1>${part.title}</h1>
        <p>${part.description}</p>
      </div>
      <div class="quiz-score-box">
        ${isSubmitted ? `Score: ${earned} / ${total} (${pct}%)` : `${total} Points`}
      </div>
    `;

    btnTopSubmit.textContent = isSubmitted ? "Graded" : "Submit";
    btnTopSubmit.disabled = isSubmitted;
    btnTopSubmit.style.opacity = isSubmitted ? "0.6" : "1";
  }

  function renderRail(part) {
    const isSubmitted = Boolean(state.submitted[part.id]);
    railNumbersEl.innerHTML = "";

    part.questions.forEach((q, idx) => {
      const isPinned = Boolean(state.pinned[q.id]);
      if (filterPinnedOnly && !isPinned) return;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rail-num-btn";
      if (isQuestionAnswered(q)) btn.classList.add("is-answered");
      if (isPinned) btn.classList.add("is-pinned");

      if (isSubmitted) {
        const maxPts = getQuestionMaxPoints(q);
        const earned = scoreQuestion(q);
        btn.classList.add(earned === maxPts ? "is-correct" : "is-wrong");
      }

      btn.innerHTML = `
        <span>${idx + 1}</span>
        <span class="rail-num-label">${q.docTag}</span>
      `;
      btn.addEventListener("click", () => {
        const target = document.getElementById(`q-block-${q.id}`);
        if (target) {
          const y = target.getBoundingClientRect().top + window.scrollY - 72;
          window.scrollTo({ top: y, behavior: "smooth" });
        }
      });
      railNumbersEl.appendChild(btn);
    });
  }

  function formatTypeLabel(type) {
    if (type === "mcq") return "Multiple Choice";
    if (type === "matching") return "Matching";
    return "Identification";
  }

  function renderQuestions(part) {
    const isSubmitted = Boolean(state.submitted[part.id]);
    questionsEl.innerHTML = "";

    const visibleQuestions = filterPinnedOnly
      ? part.questions.filter((q) => Boolean(state.pinned[q.id]))
      : part.questions;

    if (visibleQuestions.length === 0) {
      questionsEl.innerHTML = `
        <div class="question-block">
          <p class="q-prompt" style="margin:0;color:#6b7780;">
            No pinned questions in this part. Click the pin icon on any question to flag it, or toggle the pin filter off.
          </p>
        </div>
      `;
      return;
    }

    part.questions.forEach((q, idx) => {
      if (filterPinnedOnly && !state.pinned[q.id]) return;

      const block = document.createElement("article");
      block.className = "question-block";
      block.id = `q-block-${q.id}`;

      const maxPts = getQuestionMaxPoints(q);
      const earnedPts = isSubmitted ? scoreQuestion(q) : 0;
      const isPinned = Boolean(state.pinned[q.id]);

      if (isSubmitted) {
        if (earnedPts === maxPts) block.classList.add("is-correct");
        else if (earnedPts === 0) block.classList.add("is-wrong");
      }

      const topRow = document.createElement("div");
      topRow.className = "q-top-row";
      topRow.innerHTML = `
        <div class="q-left-meta">
          <span class="q-num-badge">${idx + 1}</span>
          <span class="q-points">${maxPts} ${maxPts === 1 ? "point" : "points"}</span>
          <span class="q-meta-tag">${q.docTag}</span>
          <span class="q-meta-tag">${formatTypeLabel(q.type)}</span>
        </div>
      `;

      const pinBtn = document.createElement("button");
      pinBtn.type = "button";
      pinBtn.className = `pin-btn ${isPinned ? "pinned" : ""}`;
      pinBtn.title = isPinned ? "Unpin question" : "Pin question for review";
      pinBtn.innerHTML = `
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M12 17v5"></path>
          <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"></path>
        </svg>
      `;
      pinBtn.addEventListener("click", () => {
        state.pinned[q.id] = !state.pinned[q.id];
        saveState();
        renderQuestions(part);
        renderRail(part);
      });
      topRow.appendChild(pinBtn);
      block.appendChild(topRow);

      const promptP = document.createElement("p");
      promptP.className = "q-prompt";
      promptP.textContent = q.prompt;
      block.appendChild(promptP);

      if (q.type === "mcq") {
        const list = document.createElement("div");
        list.className = "options-list";
        const current = state.answers[q.id];

        q.options.forEach((optText, optIdx) => {
          const label = document.createElement("label");
          label.className = "option-label";
          if (isSubmitted) {
            if (optIdx === q.answer) label.classList.add("correct-choice");
            else if (current === optIdx && current !== q.answer) label.classList.add("wrong-choice");
          }

          const radio = document.createElement("input");
          radio.type = "radio";
          radio.name = q.id;
          radio.value = optIdx;
          radio.checked = current === optIdx;
          radio.disabled = isSubmitted;
          radio.addEventListener("change", () => {
            state.answers[q.id] = optIdx;
            saveState();
            renderRail(part);
            renderFooter(part);
          });

          const span = document.createElement("span");
          span.textContent = optText;

          label.appendChild(radio);
          label.appendChild(span);
          list.appendChild(label);
        });
        block.appendChild(list);
      } else if (q.type === "identification") {
        const wrap = document.createElement("div");
        wrap.className = "id-input-wrap";

        const input = document.createElement("input");
        input.type = "text";
        input.className = "id-input";
        input.placeholder = "Type exact Latin title (e.g., Rerum Novarum)...";
        input.value = state.answers[q.id] || "";
        input.disabled = isSubmitted;
        input.addEventListener("input", (e) => {
          state.answers[q.id] = e.target.value;
          saveState();
          renderRail(part);
          renderFooter(part);
        });

        const hint = document.createElement("span");
        hint.className = "id-hint";
        hint.textContent = "Strict Rule: Answer must be the exact Latin title of one of the 14 Church documents.";

        wrap.appendChild(input);
        wrap.appendChild(hint);
        block.appendChild(wrap);
      } else if (q.type === "matching") {
        const grid = document.createElement("div");
        grid.className = "matching-grid";
        const currentMap = state.answers[q.id] || {};

        q.items.forEach((item) => {
          const row = document.createElement("div");
          row.className = "match-row";
          const picked = currentMap[item.id] || "";
          const isMatchCorrect = picked === item.answer;

          if (isSubmitted) {
            row.classList.add(isMatchCorrect ? "match-correct" : "match-wrong");
          }

          const promptDiv = document.createElement("div");
          promptDiv.className = "match-prompt";
          promptDiv.textContent = item.text;

          const select = document.createElement("select");
          select.className = "match-select";
          select.disabled = isSubmitted;

          const defaultOpt = document.createElement("option");
          defaultOpt.value = "";
          defaultOpt.textContent = "-- Select --";
          select.appendChild(defaultOpt);

          q.choices.forEach((choice) => {
            const opt = document.createElement("option");
            opt.value = choice;
            opt.textContent = choice;
            if (picked === choice) opt.selected = true;
            select.appendChild(opt);
          });

          select.addEventListener("change", (e) => {
            if (!state.answers[q.id] || typeof state.answers[q.id] !== "object") {
              state.answers[q.id] = {};
            }
            state.answers[q.id][item.id] = e.target.value;
            saveState();
            renderRail(part);
            renderFooter(part);
          });

          row.appendChild(promptDiv);
          row.appendChild(select);

          if (isSubmitted && !isMatchCorrect) {
            const note = document.createElement("div");
            note.className = "match-answer-note";
            note.textContent = `Correct match: ${item.answer}`;
            row.appendChild(note);
          }

          grid.appendChild(row);
        });
        block.appendChild(grid);
      }

      if (isSubmitted) {
        const rat = document.createElement("div");
        rat.className = "rationale-box";
        const ok = earnedPts === maxPts;
        let verdictText = ok
          ? `Correct (${earnedPts}/${maxPts})`
          : `Earned ${earnedPts}/${maxPts}`;
        if (q.type === "identification" && !ok) {
          verdictText += ` — Expected: ${q.answer}`;
        }
        rat.innerHTML = `
          <div class="verdict ${ok ? "ok" : "no"}">${verdictText}</div>
          <div><strong>Rationale:</strong> ${q.rationale}</div>
        `;
        block.appendChild(rat);
      }

      questionsEl.appendChild(block);
    });
  }

  function submitCurrentPart() {
    const part = parts.find((p) => p.id === activePartId) || parts[0];
    if (!part || state.submitted[part.id]) return;

    const answeredCount = countAnsweredInPart(part);
    const totalItems = part.questions.length;
    if (answeredCount < totalItems) {
      const proceed = confirm(
        `You have answered ${answeredCount} of ${totalItems} questions. Submit anyway?`
      );
      if (!proceed) return;
    }
    state.submitted[part.id] = true;
    filterPinnedOnly = false;
    btnFilterPinned.classList.remove("active-filter");
    saveState();
    renderAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderFooter(part) {
    const isSubmitted = Boolean(state.submitted[part.id]);
    const answeredCount = countAnsweredInPart(part);
    const totalItems = part.questions.length;
    const partIdx = parts.findIndex((p) => p.id === part.id);
    const nextPart = parts[partIdx + 1];

    partFooterEl.innerHTML = "";

    const status = document.createElement("div");
    status.className = "footer-status";
    if (isSubmitted) {
      const { earned, total } = scorePart(part);
      status.textContent = `Submitted & Graded: ${earned} / ${total} points.`;
    } else {
      status.textContent = `${answeredCount} of ${totalItems} questions answered.`;
    }

    const actions = document.createElement("div");
    actions.className = "footer-actions";

    if (!isSubmitted) {
      const submitBtn = document.createElement("button");
      submitBtn.type = "button";
      submitBtn.className = "c-btn c-btn-blue";
      submitBtn.textContent = "Submit";
      submitBtn.addEventListener("click", submitCurrentPart);
      actions.appendChild(submitBtn);
    } else {
      const retakeBtn = document.createElement("button");
      retakeBtn.type = "button";
      retakeBtn.className = "c-btn c-btn-light";
      retakeBtn.textContent = "Retake";
      retakeBtn.addEventListener("click", () => {
        delete state.submitted[part.id];
        for (const q of part.questions) {
          delete state.answers[q.id];
        }
        saveState();
        renderAll();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      actions.appendChild(retakeBtn);

      if (nextPart && !part.isAllInOne) {
        const nextBtn = document.createElement("button");
        nextBtn.type = "button";
        nextBtn.className = "c-btn c-btn-blue";
        nextBtn.textContent = `Next: ${nextPart.shortTitle}`;
        nextBtn.addEventListener("click", () => {
          activePartId = nextPart.id;
          saveState();
          renderAll();
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
        actions.appendChild(nextBtn);
      }
    }

    partFooterEl.appendChild(status);
    partFooterEl.appendChild(actions);
  }

  function renderTranscript() {
    let totalEarned = 0;
    let totalPossible = 0;
    let rowsHtml = "";

    for (const p of baseParts) {
      const { earned, total } = scorePart(p);
      const isSub = Boolean(state.submitted[p.id]);
      totalPossible += total;
      if (isSub) totalEarned += earned;
      const pct = total ? Math.round((earned / total) * 100) : 0;

      rowsHtml += `
        <tr>
          <td><strong>${p.shortTitle}</strong></td>
          <td>${isSub ? "Graded" : "Not Submitted"}</td>
          <td>${isSub ? `${earned} / ${total}` : `— / ${total}`}</td>
          <td>${isSub ? `${pct}%` : "—"}</td>
        </tr>
      `;
    }

    if (state.submitted["all"]) {
      const allS = scorePart(allInOnePart);
      const allPct = allS.total ? Math.round((allS.earned / allS.total) * 100) : 0;
      rowsHtml += `
        <tr>
          <td><strong>${allInOnePart.shortTitle}</strong></td>
          <td>Graded (Full Exam)</td>
          <td>${allS.earned} / ${allS.total}</td>
          <td>${allPct}%</td>
        </tr>
      `;
      totalEarned = allS.earned;
      totalPossible = allS.total;
    }

    const overallPct = totalPossible ? Math.round((totalEarned / totalPossible) * 100) : 0;
    let standing = "In Progress";
    if (state.submitted["all"] || baseParts.every((p) => state.submitted[p.id])) {
      if (overallPct >= 90) standing = "Summa Cum Laude Mastery";
      else if (overallPct >= 75) standing = "Passed — Proficient";
      else standing = "Needs Further Review";
    }

    transcriptBodyEl.innerHTML = `
      <table class="transcript-table">
        <thead>
          <tr>
            <th>Exam Part</th>
            <th>Status</th>
            <th>Points</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
        <tfoot>
          <tr>
            <th>Cumulative Total</th>
            <th>${standing}</th>
            <th>${totalEarned} / ${totalPossible}</th>
            <th>${overallPct}%</th>
          </tr>
        </tfoot>
      </table>
      <p style="font-size:0.84rem;color:#6b7780;margin:0;">
        Progress is saved locally in your browser.
      </p>
    `;
  }

  function renderAll() {
    const part = parts.find((p) => p.id === activePartId) || parts[0];
    if (!part) return;
    activePartId = part.id;
    renderTabs(part);
    renderBanner(part);
    renderRail(part);
    renderQuestions(part);
    renderFooter(part);
    updateOverallBadge();
  }

  btnTopSubmit.addEventListener("click", submitCurrentPart);

  btnExpandRail.addEventListener("click", () => {
    railEl.classList.toggle("expanded");
  });

  btnFilterPinned.addEventListener("click", () => {
    filterPinnedOnly = !filterPinnedOnly;
    btnFilterPinned.classList.toggle("active-filter", filterPinnedOnly);
    const part = parts.find((p) => p.id === activePartId) || parts[0];
    renderRail(part);
    renderQuestions(part);
  });

  btnRailParts.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  btnRailRules.addEventListener("click", () => {
    rulesBoxEl.classList.toggle("hidden");
  });

  btnTranscript.addEventListener("click", () => {
    renderTranscript();
    modalEl.classList.remove("hidden");
  });

  closeModalBtn.addEventListener("click", () => modalEl.classList.add("hidden"));
  modalBackdropEl.addEventListener("click", () => modalEl.classList.add("hidden"));

  btnResetAll.addEventListener("click", () => {
    if (!confirm("Reset all saved answers, pins, and scores across all parts?")) return;
    state.answers = {};
    state.submitted = {};
    state.pinned = {};
    elapsedSeconds = 0;
    timerDisplayEl.textContent = "00:00";
    activePartId = parts[0] && parts[0].id;
    saveState();
    renderAll();
  });

  renderAll();
})();
