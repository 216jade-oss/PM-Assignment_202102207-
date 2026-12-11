(function () {
  "use strict";

  var STORAGE_KEY = "college_all_in_one_planner_mvp_v1";
  var MS_PER_DAY = 24 * 60 * 60 * 1000;

  var STATUS_LIST = [
    { value: "todo", label: "시작 전" },
    { value: "in_progress", label: "진행 중" },
    { value: "done", label: "완료" }
  ];

  var ALLOWED_DEDUCTIONS = [0, 0.5, 1];
  var ALLOWED_STATUSES = ["todo", "in_progress", "done"];
  var WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

  function getTodayLocalDate() {
    var now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function parseDateString(dateStr) {
    if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return null;
    }
    var parts = dateStr.split("-");
    var year = Number(parts[0]);
    var month = Number(parts[1]);
    var day = Number(parts[2]);
    var parsed = new Date(year, month - 1, day);
    if (
      parsed.getFullYear() !== year ||
      parsed.getMonth() !== month - 1 ||
      parsed.getDate() !== day
    ) {
      return null;
    }
    return parsed;
  }

  function formatDisplayDate(dateObj) {
    var year = dateObj.getFullYear();
    var month = dateObj.getMonth() + 1;
    var day = dateObj.getDate();
    var weekday = WEEKDAYS[dateObj.getDay()];
    return year + "년 " + month + "월 " + day + "일 (" + weekday + ")";
  }

  function formatDayNumber(value) {
    var rounded = Math.round(value * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }

  function diffInDays(targetDate, baseDate) {
    return Math.round((targetDate.getTime() - baseDate.getTime()) / MS_PER_DAY);
  }

  /**
   * [REQ-03] 남은 일수 계산
   * - 일정 구분이 '개인 일정'인 경우: 다른 일정의 차감을 적용하지 않고 순수 남은 일수(D-N)로 표시한다.
   * - 그 외 일정(학업·팀 프로젝트·구분 미선택): 기본 남은 날짜 수(마감일 - 오늘)에서,
   *   오늘~해당 마감일 사이(양 끝 포함)에 잡힌 다른 일정들의 차감 일수(0 / 0.5 / 1) 합계를 뺀 가용 일수로 표시한다.
   *   (단, '개인 일정'에 설정된 차감 일수는 다른 과제의 가용 일수 계산에 정상 반영된다.)
   */
  function calculateAvailability(task, allTasks, todayDate) {
    var dueDate = parseDateString(task.dueDate);
    if (!dueDate) {
      return {
        isOverdue: false,
        isUrgent: false,
        isPureDays: false,
        baseDays: 0,
        deductedDays: 0,
        availableDays: 0,
        label: "날짜 확인 필요",
        breakdown: ""
      };
    }

    var baseDays = diffInDays(dueDate, todayDate);
    var isPersonal = task.category === "개인 일정";

    if (isPersonal) {
      if (baseDays < 0) {
        return {
          isOverdue: true,
          isUrgent: false,
          isPureDays: true,
          baseDays: baseDays,
          deductedDays: 0,
          availableDays: 0,
          label: "일정 지남 (" + Math.abs(baseDays) + "일 경과)",
          breakdown: ""
        };
      }

      if (baseDays === 0) {
        return {
          isOverdue: false,
          isUrgent: true,
          isPureDays: true,
          baseDays: 0,
          deductedDays: 0,
          availableDays: 0,
          label: "D-Day (오늘)",
          breakdown: ""
        };
      }

      return {
        isOverdue: false,
        isUrgent: baseDays <= 1,
        isPureDays: true,
        baseDays: baseDays,
        deductedDays: 0,
        availableDays: baseDays,
        label: "D-" + baseDays + " (" + baseDays + "일 남음)",
        breakdown: ""
      };
    }

    if (baseDays < 0) {
      return {
        isOverdue: true,
        isUrgent: false,
        isPureDays: false,
        baseDays: baseDays,
        deductedDays: 0,
        availableDays: 0,
        label: "마감 지남 (" + Math.abs(baseDays) + "일 경과)",
        breakdown: ""
      };
    }

    var todayTime = todayDate.getTime();
    var dueTime = dueDate.getTime();
    var deductedDays = 0;

    for (var i = 0; i < allTasks.length; i++) {
      var other = allTasks[i];
      if (other.id === task.id) {
        continue;
      }
      var otherDeduction = Number(other.deductionDays);
      if (!otherDeduction || otherDeduction <= 0) {
        continue;
      }
      var otherDate = parseDateString(other.dueDate);
      if (!otherDate) {
        continue;
      }
      var otherTime = otherDate.getTime();
      if (otherTime >= todayTime && otherTime <= dueTime) {
        deductedDays += otherDeduction;
      }
    }

    deductedDays = Math.round(deductedDays * 10) / 10;
    var availableDays = Math.max(0, Math.round((baseDays - deductedDays) * 10) / 10);

    var label;
    if (baseDays === 0) {
      label = "오늘 마감 (가용 0일)";
    } else if (availableDays === 0) {
      label = "가용 0일 남음 (여유 없음)";
    } else {
      label = "가용 " + formatDayNumber(availableDays) + "일 남음";
    }

    var breakdown = "";
    if (deductedDays > 0) {
      breakdown = "기본 " + formatDayNumber(baseDays) + "일 − 다른 일정 차감 " + formatDayNumber(deductedDays) + "일";
    }

    var isUrgent = baseDays === 0 || availableDays <= 1;

    return {
      isOverdue: false,
      isUrgent: isUrgent,
      isPureDays: false,
      baseDays: baseDays,
      deductedDays: deductedDays,
      availableDays: availableDays,
      label: label,
      breakdown: breakdown
    };
  }

  /**
   * [REQ-02] 마감일이 가까운 순서대로 자동 정렬 (동일 마감일이면 먼저 등록한 순서 유지)
   */
  function sortTasksByDueDate(tasks) {
    return tasks.slice().sort(function (a, b) {
      if (a.dueDate < b.dueDate) {
        return -1;
      }
      if (a.dueDate > b.dueDate) {
        return 1;
      }
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
  }

  /**
   * [REQ-01] 필수 입력 검증
   */
  function validateTaskInput(title, dueDate) {
    var trimmedTitle = typeof title === "string" ? title.trim() : "";
    var trimmedDate = typeof dueDate === "string" ? dueDate.trim() : "";

    if (!trimmedTitle && !trimmedDate) {
      return "할 일 이름과 마감일을 모두 입력해 주세요.";
    }
    if (!trimmedTitle) {
      return "할 일 이름을 입력해 주세요.";
    }
    if (!trimmedDate || !parseDateString(trimmedDate)) {
      return "마감일을 선택해 주세요.";
    }
    return "";
  }

  function normalizeTask(raw) {
    if (!raw || typeof raw !== "object") {
      return null;
    }
    var title = typeof raw.title === "string" ? raw.title.trim() : "";
    var dueDate = typeof raw.dueDate === "string" ? raw.dueDate.trim() : "";
    if (!title || !parseDateString(dueDate)) {
      return null;
    }
    var category = typeof raw.category === "string" ? raw.category.trim() : "";
    var deduction = Number(raw.deductionDays);
    if (ALLOWED_DEDUCTIONS.indexOf(deduction) === -1) {
      deduction = 0;
    }
    var status = ALLOWED_STATUSES.indexOf(raw.status) !== -1 ? raw.status : "todo";
    var createdAt = typeof raw.createdAt === "number" ? raw.createdAt : Date.now();
    var id = typeof raw.id === "string" && raw.id ? raw.id : String(createdAt) + "_" + Math.random().toString(36).slice(2, 8);

    return {
      id: id,
      title: title,
      dueDate: dueDate,
      category: category,
      deductionDays: deduction,
      status: status,
      createdAt: createdAt
    };
  }

  function loadTasks() {
    try {
      var stored = window.localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        return [];
      }
      var parsed = JSON.parse(stored);
      if (!Array.isArray(parsed)) {
        return [];
      }
      var valid = [];
      for (var i = 0; i < parsed.length; i++) {
        var item = normalizeTask(parsed[i]);
        if (item) {
          valid.push(item);
        }
      }
      return valid;
    } catch (error) {
      return [];
    }
  }

  function saveTasks(tasks) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch (error) {
      // 브라우저 저장소 사용이 제한된 환경에서는 현재 세션에서만 동작
    }
  }

  function removeTaskById(tasks, taskId) {
    var next = [];
    for (var i = 0; i < tasks.length; i++) {
      if (tasks[i].id !== taskId) {
        next.push(tasks[i]);
      }
    }
    return next;
  }

  function getStatusLabel(statusValue) {
    for (var i = 0; i < STATUS_LIST.length; i++) {
      if (STATUS_LIST[i].value === statusValue) {
        return STATUS_LIST[i].label;
      }
    }
    return "시작 전";
  }

  function initApp() {
    var todayDisplayEl = document.getElementById("today-display");
    var formEl = document.getElementById("task-form");
    var titleInputEl = document.getElementById("task-title");
    var dueDateInputEl = document.getElementById("task-due-date");
    var categorySelectEl = document.getElementById("task-category");
    var errorEl = document.getElementById("form-error");
    var emptyStateEl = document.getElementById("empty-state");
    var taskListEl = document.getElementById("task-list");
    var deleteModalEl = document.getElementById("delete-modal");
    var deleteModalMessageEl = document.getElementById("delete-modal-message");
    var deleteModalNoteEl = document.getElementById("delete-modal-note");
    var cancelDeleteBtn = document.getElementById("cancel-delete-btn");
    var confirmDeleteBtn = document.getElementById("confirm-delete-btn");

    var tasks = loadTasks();
    var pendingDeleteId = null;

    function findTaskById(taskId) {
      for (var i = 0; i < tasks.length; i++) {
        if (tasks[i].id === taskId) {
          return tasks[i];
        }
      }
      return null;
    }

    function openDeleteModal(task) {
      pendingDeleteId = task.id;
      deleteModalMessageEl.textContent = '"' + task.title + '" 일정을 삭제하면 되돌릴 수 없습니다.';
      if (task.deductionDays > 0) {
        deleteModalNoteEl.textContent =
          "이 일정의 차감 일수(" +
          formatDayNumber(task.deductionDays) +
          "일)가 해제되면서 다른 과제의 남은 가용 일수가 다시 계산됩니다.";
        deleteModalNoteEl.hidden = false;
      } else {
        deleteModalNoteEl.textContent = "";
        deleteModalNoteEl.hidden = true;
      }
      deleteModalEl.hidden = false;
      cancelDeleteBtn.focus();
    }

    function closeDeleteModal() {
      pendingDeleteId = null;
      deleteModalEl.hidden = true;
    }

    function showError(message) {
      if (!message) {
        errorEl.textContent = "";
        errorEl.hidden = true;
        return;
      }
      errorEl.textContent = message;
      errorEl.hidden = false;
    }

    function getSelectedDeduction() {
      var checked = formEl.querySelector('input[name="deductionDays"]:checked');
      var value = checked ? Number(checked.value) : 0;
      return ALLOWED_DEDUCTIONS.indexOf(value) !== -1 ? value : 0;
    }

    function resetFormInputs() {
      titleInputEl.value = "";
      dueDateInputEl.value = "";
      categorySelectEl.value = "";
      var defaultRadio = formEl.querySelector('input[name="deductionDays"][value="0"]');
      if (defaultRadio) {
        defaultRadio.checked = true;
      }
      showError("");
      titleInputEl.focus();
    }

    function render() {
      var todayDate = getTodayLocalDate();
      todayDisplayEl.textContent = formatDisplayDate(todayDate);

      var sortedTasks = sortTasksByDueDate(tasks);
      taskListEl.innerHTML = "";

      if (sortedTasks.length === 0) {
        emptyStateEl.hidden = false;
        return;
      }

      emptyStateEl.hidden = true;

      for (var i = 0; i < sortedTasks.length; i++) {
        var task = sortedTasks[i];
        var availability = calculateAvailability(task, sortedTasks, todayDate);
        var dueObj = parseDateString(task.dueDate);

        var li = document.createElement("li");
        li.className = "task-item status-" + task.status;
        if (task.status !== "done") {
          if (availability.isOverdue) {
            li.className += " is-overdue";
          } else if (availability.isUrgent) {
            li.className += " is-urgent";
          }
        }

        var mainDiv = document.createElement("div");
        mainDiv.className = "task-main";

        var topLine = document.createElement("div");
        topLine.className = "task-top-line";

        var statusBadge = document.createElement("span");
        statusBadge.className = "badge badge-status-" + task.status;
        statusBadge.textContent = getStatusLabel(task.status);
        topLine.appendChild(statusBadge);

        var titleEl = document.createElement("h3");
        titleEl.className = "task-title";
        titleEl.textContent = task.title;
        topLine.appendChild(titleEl);

        if (task.category) {
          var categoryBadge = document.createElement("span");
          categoryBadge.className = "badge badge-category";
          categoryBadge.textContent = task.category;
          topLine.appendChild(categoryBadge);
        }

        if (task.deductionDays > 0) {
          var deductionBadge = document.createElement("span");
          deductionBadge.className = "badge badge-deduction";
          deductionBadge.textContent = formatDayNumber(task.deductionDays) + "일 차감";
          topLine.appendChild(deductionBadge);
        }

        mainDiv.appendChild(topLine);

        var metaDiv = document.createElement("div");
        metaDiv.className = "task-meta";

        var dueText = document.createElement("span");
        dueText.className = "due-date-text";
        dueText.textContent = "마감일: " + (dueObj ? formatDisplayDate(dueObj) : task.dueDate);
        metaDiv.appendChild(dueText);

        var daysPill = document.createElement("span");
        daysPill.className = "days-pill";
        if (availability.isOverdue) {
          daysPill.className += " is-overdue";
        } else if (availability.isUrgent) {
          daysPill.className += " is-urgent";
        } else if (availability.isPureDays) {
          daysPill.className += " is-pure";
        }
        daysPill.textContent = availability.label;
        metaDiv.appendChild(daysPill);

        if (availability.breakdown) {
          var breakdownEl = document.createElement("span");
          breakdownEl.className = "days-breakdown";
          breakdownEl.textContent = "(" + availability.breakdown + ")";
          metaDiv.appendChild(breakdownEl);
        }

        mainDiv.appendChild(metaDiv);
        li.appendChild(mainDiv);

        var sideDiv = document.createElement("div");
        sideDiv.className = "task-side";

        var deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "delete-btn";
        deleteBtn.dataset.taskId = task.id;
        deleteBtn.setAttribute("aria-label", task.title + " 삭제");
        deleteBtn.title = "일정 삭제";
        deleteBtn.textContent = "×";
        sideDiv.appendChild(deleteBtn);

        var controlsDiv = document.createElement("div");
        controlsDiv.className = "status-controls";
        controlsDiv.setAttribute("role", "group");
        controlsDiv.setAttribute("aria-label", task.title + " 진행 상태 변경");

        for (var j = 0; j < STATUS_LIST.length; j++) {
          var statusOption = STATUS_LIST[j];
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "status-btn" + (task.status === statusOption.value ? " active" : "");
          btn.dataset.taskId = task.id;
          btn.dataset.status = statusOption.value;
          btn.setAttribute("aria-pressed", task.status === statusOption.value ? "true" : "false");
          btn.textContent = statusOption.label;
          controlsDiv.appendChild(btn);
        }

        sideDiv.appendChild(controlsDiv);
        li.appendChild(sideDiv);
        taskListEl.appendChild(li);
      }
    }

    formEl.addEventListener("submit", function (event) {
      event.preventDefault();

      var title = titleInputEl.value;
      var dueDate = dueDateInputEl.value;
      var errorMessage = validateTaskInput(title, dueDate);

      if (errorMessage) {
        showError(errorMessage);
        return;
      }

      var newTask = {
        id: String(Date.now()) + "_" + Math.random().toString(36).slice(2, 8),
        title: title.trim(),
        dueDate: dueDate.trim(),
        category: categorySelectEl.value.trim(),
        deductionDays: getSelectedDeduction(),
        status: "todo",
        createdAt: Date.now()
      };

      tasks.push(newTask);
      saveTasks(tasks);
      resetFormInputs();
      render();
    });

    taskListEl.addEventListener("click", function (event) {
      var target = event.target;
      if (!target || !target.classList) {
        return;
      }

      if (target.classList.contains("delete-btn")) {
        var deleteId = target.dataset.taskId;
        var taskToDelete = deleteId ? findTaskById(deleteId) : null;
        if (taskToDelete) {
          openDeleteModal(taskToDelete);
        }
        return;
      }

      if (!target.classList.contains("status-btn")) {
        return;
      }
      var taskId = target.dataset.taskId;
      var nextStatus = target.dataset.status;
      if (!taskId || ALLOWED_STATUSES.indexOf(nextStatus) === -1) {
        return;
      }

      for (var i = 0; i < tasks.length; i++) {
        if (tasks[i].id === taskId) {
          if (tasks[i].status !== nextStatus) {
            tasks[i].status = nextStatus;
            saveTasks(tasks);
            render();
          }
          break;
        }
      }
    });

    cancelDeleteBtn.addEventListener("click", closeDeleteModal);

    confirmDeleteBtn.addEventListener("click", function () {
      if (!pendingDeleteId) {
        closeDeleteModal();
        return;
      }
      tasks = removeTaskById(tasks, pendingDeleteId);
      saveTasks(tasks);
      closeDeleteModal();
      render();
    });

    deleteModalEl.addEventListener("click", function (event) {
      if (event.target === deleteModalEl) {
        closeDeleteModal();
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !deleteModalEl.hidden) {
        closeDeleteModal();
      }
    });

    render();
  }

  if (typeof window !== "undefined" && typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", initApp);
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      parseDateString: parseDateString,
      calculateAvailability: calculateAvailability,
      sortTasksByDueDate: sortTasksByDueDate,
      validateTaskInput: validateTaskInput,
      normalizeTask: normalizeTask,
      removeTaskById: removeTaskById
    };
  }
})();
