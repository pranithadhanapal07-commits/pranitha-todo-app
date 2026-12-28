/* ==========================================================================
   PRANITHA TODO APP - Application Logic (Vanilla JavaScript)
   Features:
   - Single source of truth (`tasks` array of { id, text, done })
   - Safe LocalStorage persistence with JSON.stringify / JSON.parse & try/catch
   - Event delegation for task completion & deletion
   - Filtering (All / Active / Completed), counter, and Clear Completed
   - Safe DOM rendering using textContent (no innerHTML for user content)
   ========================================================================== */

(function () {
  "use strict";

  // Key used to store tasks in browser LocalStorage
  const STORAGE_KEY = "pranitha_todo_tasks";

  // Central application state (single source of truth)
  let tasks = [];
  let currentFilter = "all"; // "all" | "active" | "completed"
  let nextTaskId = 1;

  // DOM Element References
  const todoForm = document.getElementById("todo-form");
  const taskInput = document.getElementById("task-input");
  const validationMessage = document.getElementById("validation-message");
  const taskList = document.getElementById("task-list");
  const emptyState = document.getElementById("empty-state");
  const emptyTitle = document.getElementById("empty-title");
  const emptySubtitle = document.getElementById("empty-subtitle");
  const taskCounter = document.getElementById("task-counter");
  const clearCompletedBtn = document.getElementById("clear-completed-btn");
  const filterButtons = document.querySelectorAll(".filter-btn");
  const countAll = document.getElementById("count-all");
  const countActive = document.getElementById("count-active");
  const countCompleted = document.getElementById("count-completed");
  const progressValue = document.getElementById("progress-value");
  const progressFill = document.getElementById("progress-fill");

  // SVG namespace for creating crisp inline icons safely without innerHTML
  const SVG_NS = "http://www.w3.org/2000/svg";

  /* --------------------------------------------------------------------------
     LocalStorage Helpers
     -------------------------------------------------------------------------- */

  /**
   * Loads saved tasks from LocalStorage safely.
   * Uses try/catch so invalid or corrupted JSON never crashes the app.
   */
  function loadTasks() {
    try {
      const savedData = localStorage.getItem(STORAGE_KEY);
      if (!savedData) {
        return [];
      }

      const parsed = JSON.parse(savedData);

      // Ensure parsed value is actually an array
      if (!Array.isArray(parsed)) {
        return [];
      }

      // Validate each stored task object and remove duplicates / malformed entries
      const seenIds = new Set();
      const validTasks = [];

      for (const item of parsed) {
        if (!item || typeof item !== "object") {
          continue;
        }

        const hasValidId =
          typeof item.id === "number" && Number.isFinite(item.id) && item.id > 0;
        const text = typeof item.text === "string" ? item.text.trim() : "";

        if (!text) {
          continue;
        }

        // Assign a fallback unique numeric ID if the stored ID is missing or duplicated
        const id =
          hasValidId && !seenIds.has(item.id)
            ? Math.floor(item.id)
            : generateUniqueId(seenIds);

        seenIds.add(id);

        validTasks.push({
          id: id,
          text: text,
          done: Boolean(item.done),
        });
      }

      return validTasks;
    } catch (error) {
      // Handle corrupted JSON or blocked storage gracefully without crashing
      console.warn("Could not load saved tasks from LocalStorage. Starting fresh.");
      return [];
    }
  }

  /**
   * Saves the central tasks array to LocalStorage as a JSON string.
   */
  function saveTasks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch (error) {
      // Fail gracefully if storage is full or disabled (e.g., strict private browsing)
      console.warn("Could not save tasks to LocalStorage.");
    }
  }

  /**
   * Generates a unique numeric ID that is not in the provided Set.
   */
  function generateUniqueId(usedIds) {
    let candidate = nextTaskId;
    while (usedIds.has(candidate)) {
      candidate += 1;
    }
    nextTaskId = candidate + 1;
    return candidate;
  }

  /**
   * Ensures nextTaskId is always higher than any existing task ID.
   */
  function syncNextTaskId() {
    let maxId = 0;
    for (const task of tasks) {
      if (typeof task.id === "number" && task.id > maxId) {
        maxId = task.id;
      }
    }
    nextTaskId = maxId + 1;
  }

  /* --------------------------------------------------------------------------
     SVG Icon Builders (DOM APIs only — no innerHTML)
     -------------------------------------------------------------------------- */

  function createSvgElement(width, height, strokeWidth) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", String(strokeWidth));
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    return svg;
  }

  function createCheckIcon() {
    const svg = createSvgElement(14, 14, 3);
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", "M20 6L9 17l-5-5");
    svg.appendChild(path);
    return svg;
  }

  function createTrashIcon() {
    const svg = createSvgElement(17, 17, 2);

    const topLine = document.createElementNS(SVG_NS, "polyline");
    topLine.setAttribute("points", "3 6 5 6 21 6");

    const body = document.createElementNS(SVG_NS, "path");
    body.setAttribute("d", "M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6");

    const lid = document.createElementNS(SVG_NS, "path");
    lid.setAttribute("d", "M10 11v6M14 11v6");

    const handle = document.createElementNS(SVG_NS, "path");
    handle.setAttribute("d", "M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2");

    svg.appendChild(topLine);
    svg.appendChild(body);
    svg.appendChild(lid);
    svg.appendChild(handle);
    return svg;
  }

  /* --------------------------------------------------------------------------
     Validation Helpers
     -------------------------------------------------------------------------- */

  function showValidationError(message) {
    validationMessage.textContent = message;
    taskInput.classList.add("input-error");
  }

  function clearValidationError() {
    validationMessage.textContent = "";
    taskInput.classList.remove("input-error");
  }

  /* --------------------------------------------------------------------------
     Task State Operations
     -------------------------------------------------------------------------- */

  /**
   * Adds a new task to the central tasks array after validating input.
   */
  function addTask(rawText) {
    const trimmedText = rawText.trim();

    if (!trimmedText) {
      showValidationError("Please enter a task before adding it.");
      taskInput.focus();
      return false;
    }

    const newTask = {
      id: nextTaskId++,
      text: trimmedText,
      done: false,
    };

    tasks.push(newTask);
    saveTasks();
    clearValidationError();
    taskInput.value = "";
    taskInput.focus();
    renderApp();
    return true;
  }

  /**
   * Toggles a task's completion status (done: true/false) using array.find().
   */
  function toggleTask(taskId) {
    const targetTask = tasks.find(function (task) {
      return task.id === taskId;
    });

    if (!targetTask) {
      return;
    }

    targetTask.done = !targetTask.done;
    saveTasks();
    renderApp();
  }

  /**
   * Deletes an individual task by ID using array.filter().
   */
  function deleteTask(taskId) {
    tasks = tasks.filter(function (task) {
      return task.id !== taskId;
    });

    saveTasks();
    renderApp();
  }

  /**
   * Removes all completed tasks while keeping active tasks unchanged.
   */
  function clearCompletedTasks() {
    tasks = tasks.filter(function (task) {
      return !task.done;
    });

    saveTasks();
    renderApp();
  }

  /**
   * Updates the active filter ("all", "active", or "completed") and re-renders.
   */
  function setFilter(filterName) {
    if (filterName !== "all" && filterName !== "active" && filterName !== "completed") {
      return;
    }
    currentFilter = filterName;
    renderApp();
  }

  /**
   * Returns the tasks that match the currently selected filter.
   */
  function getFilteredTasks() {
    if (currentFilter === "active") {
      return tasks.filter(function (task) {
        return !task.done;
      });
    }

    if (currentFilter === "completed") {
      return tasks.filter(function (task) {
        return task.done;
      });
    }

    return tasks;
  }

  /* --------------------------------------------------------------------------
     UI Rendering Functions
     -------------------------------------------------------------------------- */

  /**
   * Builds a single <li> element for a task using safe DOM methods and textContent.
   */
  function createTaskElement(task) {
    const li = document.createElement("li");
    li.className = task.done ? "task-item completed" : "task-item";
    li.dataset.id = String(task.id);

    const checkboxId = "task-check-" + task.id;

    // Checkbox wrapper label
    const checkboxLabel = document.createElement("label");
    checkboxLabel.className = "task-checkbox-label";
    checkboxLabel.setAttribute("for", checkboxId);

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.id = checkboxId;
    checkbox.className = "task-checkbox";
    checkbox.checked = task.done;
    checkbox.setAttribute(
      "aria-label",
      task.done
        ? "Mark \"" + task.text + "\" as active"
        : "Mark \"" + task.text + "\" as completed"
    );

    const customBox = document.createElement("span");
    customBox.className = "custom-checkbox";
    customBox.appendChild(createCheckIcon());

    checkboxLabel.appendChild(checkbox);
    checkboxLabel.appendChild(customBox);

    // Task text label (uses textContent to safely render user input)
    const textLabel = document.createElement("label");
    textLabel.className = "task-text";
    textLabel.setAttribute("for", checkboxId);
    textLabel.textContent = task.text;

    // Individual delete button
    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "delete-btn";
    deleteBtn.setAttribute("aria-label", "Delete task \"" + task.text + "\"");
    deleteBtn.title = "Delete task";
    deleteBtn.appendChild(createTrashIcon());

    li.appendChild(checkboxLabel);
    li.appendChild(textLabel);
    li.appendChild(deleteBtn);

    return li;
  }

  /**
   * Renders the visible task list and updates the empty-state banner.
   */
  function renderTasks() {
    const filteredTasks = getFilteredTasks();
    const fragment = document.createDocumentFragment();

    // Clear previous list contents safely
    taskList.textContent = "";

    if (filteredTasks.length === 0) {
      updateEmptyState();
      emptyState.hidden = false;
      return;
    }

    emptyState.hidden = true;

    for (const task of filteredTasks) {
      fragment.appendChild(createTaskElement(task));
    }

    taskList.appendChild(fragment);
  }

  /**
   * Displays a friendly empty-state message based on the active filter.
   */
  function updateEmptyState() {
    if (tasks.length === 0) {
      emptyTitle.textContent = "No tasks yet";
      emptySubtitle.textContent = "Add your first task above to get started.";
      return;
    }

    if (currentFilter === "active") {
      emptyTitle.textContent = "All caught up!";
      emptySubtitle.textContent = "You have no active tasks remaining.";
      return;
    }

    emptyTitle.textContent = "No completed tasks yet";
    emptySubtitle.textContent = "Check off a task to see it appear here.";
  }

  /**
   * Updates task counter, filter badges, progress bar, and Clear Completed button.
   */
  function updateSummaryAndControls() {
    const totalCount = tasks.length;
    const activeCount = tasks.filter(function (task) {
      return !task.done;
    }).length;
    const completedCount = totalCount - activeCount;

    // Update remaining active tasks counter
    taskCounter.textContent =
      activeCount === 1 ? "1 task left" : activeCount + " tasks left";

    // Update filter count badges
    countAll.textContent = String(totalCount);
    countActive.textContent = String(activeCount);
    countCompleted.textContent = String(completedCount);

    // Highlight the active filter button
    filterButtons.forEach(function (button) {
      const isSelected = button.dataset.filter === currentFilter;
      button.classList.toggle("active", isSelected);
      button.setAttribute("aria-pressed", String(isSelected));
    });

    // Update progress badge and top progress bar
    progressValue.textContent = completedCount + " / " + totalCount;
    const percent = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);
    progressFill.style.width = percent + "%";

    // Enable or disable Clear Completed button
    clearCompletedBtn.disabled = completedCount === 0;
  }

  /**
   * Master render function: updates the entire interface from the tasks array.
   */
  function renderApp() {
    renderTasks();
    updateSummaryAndControls();
  }

  /* --------------------------------------------------------------------------
     Event Listeners
     -------------------------------------------------------------------------- */

  // Handle form submission (covers both clicking "Add Task" and pressing Enter)
  todoForm.addEventListener("submit", function (event) {
    event.preventDefault();
    addTask(taskInput.value);
  });

  // Clear validation message as soon as the user types again
  taskInput.addEventListener("input", function () {
    if (validationMessage.textContent && taskInput.value.trim()) {
      clearValidationError();
    }
  });

  // Event delegation for toggling task completion (checkbox change)
  taskList.addEventListener("change", function (event) {
    const target = event.target;
    if (!target.classList.contains("task-checkbox")) {
      return;
    }

    const taskItem = target.closest(".task-item");
    if (!taskItem) {
      return;
    }

    const taskId = Number(taskItem.dataset.id);
    toggleTask(taskId);
  });

  // Event delegation for deleting individual tasks (button click)
  taskList.addEventListener("click", function (event) {
    const deleteBtn = event.target.closest(".delete-btn");
    if (!deleteBtn) {
      return;
    }

    const taskItem = deleteBtn.closest(".task-item");
    if (!taskItem) {
      return;
    }

    const taskId = Number(taskItem.dataset.id);
    deleteTask(taskId);
  });

  // Filter button click handlers
  filterButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      setFilter(button.dataset.filter);
    });
  });

  // Clear Completed button click handler
  clearCompletedBtn.addEventListener("click", function () {
    clearCompletedTasks();
  });

  /* --------------------------------------------------------------------------
     Application Initialisation
     -------------------------------------------------------------------------- */

  function init() {
    tasks = loadTasks();
    syncNextTaskId();
    renderApp();
  }

  init();
})();
