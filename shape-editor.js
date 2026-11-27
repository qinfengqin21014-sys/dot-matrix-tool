function createShapeEditor(getShape, applyShape) {
  const byId = id => document.getElementById(id);
  const dialog = byId("shape-editor");
  const canvas = byId("drawing-canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const cursor = byId("drawing-cursor");
  const width = byId("drawing-width");
  const undo = byId("drawing-undo");
  const clear = byId("drawing-clear");
  const use = byId("drawing-apply");
  const errorOutput = byId("drawing-error");
  const tools = byId("drawing-tools");
  const history = [];
  let activeTool = "brush";
  let initialShape = null;
  let pointer = null;
  let previousPoint = null;
  let keyPoint;

  function brushSize() {
    return Math.min(Number(width.max), Math.max(Number(width.min), width.valueAsNumber || Number(width.defaultValue)));
  }

  function takeSnapshot() {
    return context.getImageData(0, 0, canvas.width, canvas.height);
  }

  function remember() {
    history.push(takeSnapshot());
    if (history.length > 24) history.shift();
  }

  function updateActions() {
    const drawn = takeSnapshot().data.some((value, index) => index % 4 === 3 && value > 0);
    clear.disabled = use.disabled = !drawn;
    undo.disabled = !history.length;
    errorOutput.hidden = true;
  }

  function selectTool(name) {
    activeTool = name;
    for (const button of tools.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.tool === name));
    }
  }

  function drawTo(point, from) {
    context.globalCompositeOperation = activeTool === "brush" ? "source-over" : "destination-out";
    context.fillStyle = context.strokeStyle = "#ffffff";
    context.lineCap = "round";
    context.lineWidth = brushSize();
    context.beginPath();
    if (from) {
      context.moveTo(from.x, from.y);
      context.lineTo(point.x, point.y);
      context.stroke();
    } else {
      context.arc(point.x, point.y, context.lineWidth / 2, 0, Math.PI * 2);
      context.fill();
    }
    context.globalCompositeOperation = "source-over";
  }

  function pointerPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * canvas.width / rect.width,
      y: (event.clientY - rect.top) * canvas.height / rect.height };
  }

  function showCursor() {
    cursor.style.setProperty("--cursor-x", `${keyPoint.x * 100 / canvas.width}%`);
    cursor.style.setProperty("--cursor-y", `${keyPoint.y * 100 / canvas.height}%`);
    cursor.style.setProperty("--cursor-width", `${brushSize() * 100 / canvas.width}%`);
  }

  tools.addEventListener("click", event => {
    const button = event.target.closest("button[data-tool]");
    if (button) selectTool(button.dataset.tool);
  });
  width.addEventListener("input", showCursor);
  width.addEventListener("change", () => { width.value = brushSize(); });
  canvas.addEventListener("pointerdown", event => {
    if (event.button !== 0 || pointer !== null) return;
    event.preventDefault();
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    remember();
    previousPoint = pointerPoint(event);
    drawTo(previousPoint);
  });
  canvas.addEventListener("pointermove", event => {
    if (event.pointerId !== pointer) return;
    const point = pointerPoint(event);
    drawTo(point, previousPoint);
    previousPoint = point;
  });
  function stopDrawing(event) {
    if (event.pointerId !== pointer) return;
    pointer = null;
    previousPoint = null;
    updateActions();
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(type, stopDrawing);

  canvas.addEventListener("keydown", event => {
    const directions = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] };
    if (Object.hasOwn(directions, event.key)) {
      event.preventDefault();
      const [x, y] = directions[event.key];
      keyPoint.x = Math.min(canvas.width - 1, Math.max(0, keyPoint.x + x));
      keyPoint.y = Math.min(canvas.height - 1, Math.max(0, keyPoint.y + y));
      showCursor();
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      remember();
      drawTo(keyPoint);
      updateActions();
    }
  });

  undo.addEventListener("click", () => {
    const snapshot = history.pop();
    if (snapshot) context.putImageData(snapshot, 0, 0);
    updateActions();
  });
  clear.addEventListener("click", () => {
    remember();
    context.clearRect(0, 0, canvas.width, canvas.height);
    updateActions();
  });
  byId("drawing-cancel").addEventListener("click", () => dialog.close());
  byId("shape-editor-form").addEventListener("submit", event => {
    event.preventDefault();
    if (use.disabled) return;
    try {
      if (!initialShape || history.length) applyShape(DotMatrix.customShapeFromImage(canvas, "手绘图形"));
      dialog.close();
    } catch (error) {
      errorOutput.textContent = error.message;
      errorOutput.hidden = false;
    }
  });

  return () => {
    history.length = 0;
    pointer = null;
    previousPoint = null;
    initialShape = getShape();
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (initialShape) {
      const size = canvas.width * .8;
      context.setTransform(size, 0, 0, size, canvas.width / 2, canvas.height / 2);
      context.fillStyle = "#ffffff";
      context.fill(initialShape.path);
      context.resetTransform();
    }
    selectTool("brush");
    keyPoint = { x: canvas.width / 2, y: canvas.height / 2 };
    showCursor();
    updateActions();
    dialog.showModal();
  };
}
