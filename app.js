(() => {
  const STORAGE_KEY = "theology3_mock_exam_v1";
  const baseParts = window.THEOLOGY_PARTS || [];
  const allQuestions = baseParts.flatMap((p) => p.questions);
  const allInOnePart = {
    id: "all",
    shortTitle: "All-in-One: Full Exam",
    title: "All-in-One: Complete Master Finals Mock Exam (Parts 1–4)",
    description: `All ${allQuestions.length} questions from Parts 1–4 combined into a single continuous examination. Answers remain hidden until you submit.`,
    questions: allQuestions,
    isAllInOne: true
  };
  const parts = [...baseParts, allInOnePart];

  const state = loadState();
  let activePartId = state.activePartId || (parts[0] && parts[0].id);

  // DOM Elements
  const partTabsEl = document.getElementById("part-tabs");
  const examBannerEl = document.getElementById("exam-banner");
  const questionsEl = document.getElementById("questions-container");
  const partFooterEl = document.getElementById("part-footer");
  const overallBadgeEl = document.getElementById("overall-badge");
  const btnTranscript = document.getElementById("btn-transcript");
  const btnResetAll = document.getElementById("btn-reset-all");
  const toggleRulesBtn = document.getElementById("toggle-rules");
  const rulesListEl = document.getElementById("rules-list");
  const modalEl = document.getElementById("transcript-modal");
  const modalBackdropEl = document.getElementById("modal-backdrop");
  const closeModalBtn = document.getElementById("close-modal");
  const transcriptBodyEl = document.getElementById("transcript-body");

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { activePartId: null, answers: {}, submitted: {} };
  }

  function saveState() {
    state.activePartId = activePartId;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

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

  function scoreQuestion(q) {
    const ans = state.answers[q.id];
    if (q.type === "mcq") {
      return ans === q.answer ? 1 : 0;
    }
    if (q.type === "identification") {
      return isIdentificationCorrect(q, ans) ? 1 : 0;
    }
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
      if (state.submitted[part.id]) {
        earned += scoreQuestion(q);
      }
    }
    return { earned, total };
  }

  function countAnsweredInPart(part) {
    let answered = 0;
    for (const q of part.questions) {
      const val = state.answers[q.id];
      if (q.type === "mcq" && typeof val === "number") answered++;
      else if (q.type === "identification" && String(val || "").trim().length > 0) answered++;
      else if (q.type === "matching" && val && typeof val === "object") {
        const allPicked = q.items.every((item) => Boolean(val[item.id]));
        if (allPicked) answered++;
      }
    }
    return answered;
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

  function renderTabs() {
    partTabsEl.innerHTML = "";
    for (const p of parts) {
      const isSubmitted = Boolean(state.submitted[p.id]);
      const { earned, total } = scorePart(p);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `part-tab ${p.id === activePartId ? "active" : ""}`;
      btn.innerHTML = `
        <span class="tab-title">${p.shortTitle}</span>
        <span class="tab-meta">${
          isSubmitted ? `Graded: ${earned}/${total}` : `${p.questions.length} items (${total} pts)`
        }</span>
      `;
      btn.addEventListener("click", () => {
        activePartId = p.id;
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
        <h2>${part.title}</h2>
        <p>${part.description}</p>
      </div>
      <div class="score-pill">
        ${
          isSubmitted
            ? `Score: ${earned} / ${total} (${pct}%)`
            : `Total Points: ${total}`
        }
      </div>
    `;
  }

  function formatTypeLabel(type) {
    if (type === "mcq") return "Multiple Choice";
    if (type === "matching") return "Matching Type";
    return "Identification (Latin Title)";
  }

  function renderQuestions(part) {
    const isSubmitted = Boolean(state.submitted[part.id]);
    questionsEl.innerHTML = "";

    part.questions.forEach((q, idx) => {
      const card = document.createElement("article");
      card.className = "question-card";

      const maxPts = getQuestionMaxPoints(q);
      const earnedPts = isSubmitted ? scoreQuestion(q) : 0;

      if (isSubmitted) {
        if (earnedPts === maxPts) card.classList.add("is-correct");
        else if (earnedPts === 0) card.classList.add("is-wrong");
        else card.classList.add("is-partial");
      }

      const headerHtml = `
        <div class="q-header">
          <span class="q-num">Question ${idx + 1} (${maxPts} ${maxPts === 1 ? "pt" : "pts"})</span>
          <div class="q-tags">
            <span class="q-doc-tag">${q.docTag}</span>
            <span class="q-type-tag">${formatTypeLabel(q.type)}</span>
          </div>
        </div>
        <p class="q-prompt">${q.prompt}</p>
      `;
      card.innerHTML = headerHtml;

      if (q.type === "mcq") {
        const list = document.createElement("div");
        list.className = "options-list";
        const current = state.answers[q.id];

        q.options.forEach((optText, optIdx) => {
          const label = document.createElement("label");
          label.className = "option-label";
          if (!isSubmitted && current === optIdx) label.classList.add("selected");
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
            renderQuestions(part);
            renderFooter(part);
          });

          const span = document.createElement("span");
          span.textContent = optText;

          label.appendChild(radio);
          label.appendChild(span);
          list.appendChild(label);
        });
        card.appendChild(list);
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
          renderFooter(part);
        });

        const hint = document.createElement("span");
        hint.className = "id-hint";
        hint.textContent = "Strict Rule: Answer must be the exact Latin title of one of the 14 Church documents.";

        wrap.appendChild(input);
        wrap.appendChild(hint);
        card.appendChild(wrap);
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
          defaultOpt.textContent = "-- Select match --";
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
        card.appendChild(grid);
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
          <div><strong>Professor's Rationale:</strong> ${q.rationale}</div>
        `;
        card.appendChild(rat);
      }

      questionsEl.appendChild(card);
    });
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
      status.textContent = `Progress: ${answeredCount} of ${totalItems} questions answered. Answers stay hidden until submission.`;
    }

    const actions = document.createElement("div");
    actions.className = "footer-actions";

    if (!isSubmitted) {
      const submitBtn = document.createElement("button");
      submitBtn.type = "button";
      submitBtn.className = "btn btn-primary";
      submitBtn.textContent = "Submit Part for Grading";
      submitBtn.addEventListener("click", () => {
        if (answeredCount < totalItems) {
          const proceed = confirm(
            `You have answered ${answeredCount} of ${totalItems} questions in this part. Submit anyway for strict grading?`
          );
          if (!proceed) return;
        }
        state.submitted[part.id] = true;
        saveState();
        renderAll();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      actions.appendChild(submitBtn);
    } else {
      const retakeBtn = document.createElement("button");
      retakeBtn.type = "button";
      retakeBtn.className = "btn btn-secondary";
      retakeBtn.textContent = "Retake This Part";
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

      if (nextPart) {
        const nextBtn = document.createElement("button");
        nextBtn.type = "button";
        nextBtn.className = "btn btn-primary";
        nextBtn.textContent = `Proceed to ${nextPart.shortTitle} →`;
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
      <p style="font-size:0.86rem;color:#5f5850;margin:0;">
        Your progress is saved locally in your browser. Submit all 4 parts to unlock your complete Theology 3 Finals standing.
      </p>
    `;
  }

  function renderAll() {
    const part = parts.find((p) => p.id === activePartId) || parts[0];
    if (!part) return;
    activePartId = part.id;
    renderTabs();
    renderBanner(part);
    renderQuestions(part);
    renderFooter(part);
    updateOverallBadge();
  }

  toggleRulesBtn.addEventListener("click", () => {
    const hidden = rulesListEl.classList.toggle("hidden");
    toggleRulesBtn.textContent = hidden ? "Show" : "Hide";
  });

  btnTranscript.addEventListener("click", () => {
    renderTranscript();
    modalEl.classList.remove("hidden");
  });

  closeModalBtn.addEventListener("click", () => modalEl.classList.add("hidden"));
  modalBackdropEl.addEventListener("click", () => modalEl.classList.add("hidden"));

  btnResetAll.addEventListener("click", () => {
    if (!confirm("Reset all saved answers and scores across all 4 parts?")) return;
    state.answers = {};
    state.submitted = {};
    activePartId = parts[0] && parts[0].id;
    saveState();
    renderAll();
  });

  renderAll();
})();
