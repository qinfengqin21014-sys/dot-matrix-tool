function createShapeEditor(getShape, applyShape) {
  const byId = id => document.getElementById(id);
  const dialog = byId("shape-editor");
  const brushStage = byId("brush-stage");
  const pixelStage = byId("pixel-stage");
  const canvas = byId("drawing-canvas");
  const pixelCanvas = byId("pixel-canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const pixelContext = pixelCanvas.getContext("2d", { willReadFrequently: true });
  const pixelOverlay = byId("pixel-overlay");
  const overlayContext = pixelOverlay.getContext("2d");
  const cursor = byId("drawing-cursor");
  const widthInput = byId("drawing-width");
  const gridSelect = byId("pixel-grid");
  const gridControl = byId("pixel-grid-control");
  const help = byId("drawing-help");
  const undo = byId("drawing-undo");
  const clear = byId("drawing-clear");
  const use = byId("drawing-apply");
  const errorOutput = byId("drawing-error");
  const modes = byId("drawing-modes");
  const tools = byId("drawing-tools");

  const history = { brush: [], pixel: [] };
  const helpText = {
    pixel: "点击方块点亮，拖动可连续绘制；方向键移动、空格切换。切换到「画笔」可自由绘制。",
    brush: "拖动绘制，可调笔宽与工具；方向键移动、空格落笔。切换到「像素网格」按方块编辑。",
  };
  let mode = "pixel";
  let activeTool = "brush";
  let initialShape = null;
  let pixels = new Uint8Array(16 * 16);
  let pixelLetter = 16;
  let preferredGrid = 16;
  let stroke = null;
  let pointer = null;
  let previousPoint = null;
  let keyCell = { x: 8, y: 8 };
  let brushCursor = { x: canvas.width / 2, y: canvas.height / 2 };

  function gridSize() {
    return Math.max(4, Math.min(32, Math.round(Number(gridSelect.value) || 16)));
  }

  function cellSize() {
    return pixelCanvas.width / pixelLetter;
  }

  function brushSize() {
    return Math.min(Number(widthInput.max), Math.max(Number(widthInput.min), widthInput.valueAsNumber || Number(widthInput.defaultValue)));
  }

  function filledCells() {
    return pixels.some(value => value);
  }

  function hasContent() {
    if (mode === "pixel") return filledCells();
    return context.getImageData(0, 0, canvas.width, canvas.height).data.some((value, index) => index % 4 === 3 && value > 0);
  }

  function updateActions() {
    const has = hasContent();
    clear.disabled = use.disabled = !has;
    undo.disabled = !history[mode].length;
    errorOutput.hidden = true;
  }

  function selectTool(name) {
    activeTool = name;
    for (const button of tools.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.tool === name));
    }
  }

  function selectMode(name) {
    if (name === mode) return;
    if (name === "brush") pixelsToBrush();
    else brushToPixels();
    mode = name;
    for (const button of modes.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.mode === name));
    }
    brushStage.hidden = name !== "brush";
    pixelStage.hidden = name !== "pixel";
    widthInput.closest(".drawing-width").hidden = name !== "brush";
    gridControl.hidden = name !== "pixel";
    help.textContent = helpText[name];
    selectTool("brush");
    updateToolLabels();
    if (name === "pixel") renderPixels();
    updateActions();
  }

  function updateToolLabels() {
    const labels = mode === "pixel" ? ["点亮", "擦除"] : ["画笔", "橡皮擦"];
    tools.querySelector('[data-tool="brush"]').textContent = labels[0];
    tools.querySelector('[data-tool="eraser"]').textContent = labels[1];
  }

  // ---------- 像素网格 ----------

  function renderPixels() {
    const size = pixelLetter;
    const edge = size * 16;
    pixelCanvas.width = edge;
    pixelCanvas.height = edge;
    pixelOverlay.width = edge;
    pixelOverlay.height = edge;
    const cell = edge / size;
    pixelContext.clearRect(0, 0, edge, edge);
    pixelContext.fillStyle = "#ffffff";
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (pixels[y * size + x]) pixelContext.fillRect(x * cell, y * cell, cell, cell);
      }
    }

    overlayContext.clearRect(0, 0, edge, edge);
    overlayContext.strokeStyle = "rgba(255, 255, 255, .16)";
    overlayContext.lineWidth = 1;
    for (let index = 0; index <= size; index += 1) {
      const offset = Math.round(index * cell) + .5;
      overlayContext.beginPath();
      overlayContext.moveTo(offset, 0);
      overlayContext.lineTo(offset, edge);
      overlayContext.stroke();
      overlayContext.beginPath();
      overlayContext.moveTo(0, offset);
      overlayContext.lineTo(edge, offset);
      overlayContext.stroke();
    }
    overlayContext.strokeStyle = "rgba(12, 14, 16, .5)";
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (!pixels[y * size + x]) continue;
        overlayContext.strokeRect(x * cell + .5, y * cell + .5, cell - 1, cell - 1);
      }
    }
    if (document.activeElement === pixelCanvas) {
      overlayContext.strokeStyle = "#ff5b53";
      overlayContext.lineWidth = 2;
      overlayContext.strokeRect(keyCell.x * cell + 1, keyCell.y * cell + 1, cell - 2, cell - 2);
    }
  }
  function pixelPoint(event) {
    const rect = pixelCanvas.getBoundingClientRect();
    const scale = pixelCanvas.width / rect.width;
    const x = Math.floor((event.clientX - rect.left) * scale / cellSize());
    const y = Math.floor((event.clientY - rect.top) * scale / cellSize());
    return { x, y };
  }

  function inGrid(point) {
    return point.x >= 0 && point.y >= 0 && point.x < pixelLetter && point.y < pixelLetter;
  }

  function setCell(point, value) {
    if (!inGrid(point)) return false;
    const index = point.y * pixelLetter + point.x;
    if (pixels[index] === value) return false;
    pixels[index] = value;
    return true;
  }

  function rememberPixels() {
    history.pixel.push(pixels.slice());
    if (history.pixel.length > 24) history.pixel.shift();
  }

  function sampleBrushIntoPixels() {
    const size = pixelLetter;
    const image = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const next = new Uint8Array(size * size);
    const cellWidth = canvas.width / size;
    const cellHeight = canvas.height / size;
    for (let y = 0; y < size; y += 1) {
      const startY = Math.floor(y * cellHeight);
      const endY = Math.max(startY + 1, Math.min(canvas.height, Math.floor((y + 1) * cellHeight)));
      for (let x = 0; x < size; x += 1) {
        const startX = Math.floor(x * cellWidth);
        const endX = Math.max(startX + 1, Math.min(canvas.width, Math.floor((x + 1) * cellWidth)));
        let covered = false;
        for (let py = startY; py < endY && !covered; py += 1) {
          for (let px = startX; px < endX; px += 1) {
            if (image[(py * canvas.width + px) * 4 + 3] >= 8) { covered = true; break; }
          }
        }
        if (covered) next[y * size + x] = 1;
      }
    }
    pixels = next;
  }

  function pixelsToBrush() {
    renderPixels();
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingEnabled = false;
    context.drawImage(pixelCanvas, 0, 0, canvas.width, canvas.height);
    context.imageSmoothingEnabled = true;
  }

  function brushToPixels() {
    sampleBrushIntoPixels();
    renderPixels();
  }

  function resizeGrid(nextSize) {
    const previous = pixelLetter;
    const next = new Uint8Array(nextSize * nextSize);
    for (let y = 0; y < nextSize; y += 1) {
      for (let x = 0; x < nextSize; x += 1) {
        const sourceX = Math.min(previous - 1, Math.floor(x * previous / nextSize));
        const sourceY = Math.min(previous - 1, Math.floor(y * previous / nextSize));
        if (pixels[sourceY * previous + sourceX]) next[y * nextSize + x] = 1;
      }
    }
    pixels = next;
    pixelLetter = nextSize;
    keyCell = { x: Math.min(keyCell.x, nextSize - 1), y: Math.min(keyCell.y, nextSize - 1) };
    renderPixels();
  }

  // ---------- 画笔 ----------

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
    return {
      x: (event.clientX - rect.left) * canvas.width / rect.width,
      y: (event.clientY - rect.top) * canvas.height / rect.height,
    };
  }

  function showCursor() {
    cursor.style.setProperty("--cursor-x", `${brushCursor.x * 100 / canvas.width}%`);
    cursor.style.setProperty("--cursor-y", `${brushCursor.y * 100 / canvas.height}%`);
    cursor.style.setProperty("--cursor-width", `${brushSize() * 100 / canvas.width}%`);
  }

  // ---------- 事件 ----------

  modes.addEventListener("click", event => {
    const button = event.target.closest("button[data-mode]");
    if (button) selectMode(button.dataset.mode);
  });
  tools.addEventListener("click", event => {
    const button = event.target.closest("button[data-tool]");
    if (button) selectTool(button.dataset.tool);
  });

  widthInput.addEventListener("input", showCursor);
  widthInput.addEventListener("change", () => { widthInput.value = brushSize(); });

  gridSelect.addEventListener("change", () => {
    const next = gridSize();
    if (next === pixelLetter) return;
    rememberPixels();
    resizeGrid(next);
    preferredGrid = next;
    updateActions();
  });

  pixelCanvas.addEventListener("pointerdown", event => {
    if (mode !== "pixel" || pointer !== null) return;
    if (event.button !== 0 && event.button !== 2) return;
    event.preventDefault();
    const point = pixelPoint(event);
    if (!inGrid(point)) return;
    pointer = event.pointerId;
    pixelCanvas.setPointerCapture(pointer);
    rememberPixels();
    const index = point.y * pixelLetter + point.x;
    const erase = event.button === 2 || activeTool === "eraser";
    stroke = erase ? 0 : (pixels[index] ? 0 : 1);
    setCell(point, stroke);
    keyCell = { x: point.x, y: point.y };
    renderPixels();
  });
  pixelCanvas.addEventListener("pointermove", event => {
    if (event.pointerId !== pointer) return;
    const point = pixelPoint(event);
    if (setCell(point, stroke)) {
      keyCell = { x: Math.max(0, Math.min(pixelLetter - 1, point.x)), y: Math.max(0, Math.min(pixelLetter - 1, point.y)) };
      renderPixels();
    }
  });
  pixelCanvas.addEventListener("contextmenu", event => event.preventDefault());

  canvas.addEventListener("pointerdown", event => {
    if (mode !== "brush" || event.button !== 0 || pointer !== null) return;
    event.preventDefault();
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    history.brush.push(context.getImageData(0, 0, canvas.width, canvas.height));
    if (history.brush.length > 24) history.brush.shift();
    previousPoint = pointerPoint(event);
    drawTo(previousPoint);
  });
  canvas.addEventListener("pointermove", event => {
    if (mode !== "brush" || event.pointerId !== pointer) return;
    const point = pointerPoint(event);
    drawTo(point, previousPoint);
    previousPoint = point;
  });

  function stopPointer(event) {
    if (event.pointerId !== pointer) return;
    pointer = null;
    previousPoint = null;
    stroke = null;
    updateActions();
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(type, stopPointer);
    pixelCanvas.addEventListener(type, stopPointer);
  }

  pixelCanvas.addEventListener("keydown", event => {
    if (mode !== "pixel") return;
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (Object.hasOwn(directions, event.key)) {
      event.preventDefault();
      const [x, y] = directions[event.key];
      keyCell = {
        x: Math.min(pixelLetter - 1, Math.max(0, keyCell.x + x)),
        y: Math.min(pixelLetter - 1, Math.max(0, keyCell.y + y)),
      };
      renderPixels();
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      rememberPixels();
      const index = keyCell.y * pixelLetter + keyCell.x;
      pixels[index] = pixels[index] ? 0 : 1;
      renderPixels();
      updateActions();
    }
  });
  pixelCanvas.addEventListener("focus", renderPixels);
  pixelCanvas.addEventListener("blur", renderPixels);

  canvas.addEventListener("keydown", event => {
    const directions = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] };
    if (Object.hasOwn(directions, event.key)) {
      event.preventDefault();
      const [x, y] = directions[event.key];
      brushCursor.x = Math.min(canvas.width - 1, Math.max(0, brushCursor.x + x));
      brushCursor.y = Math.min(canvas.height - 1, Math.max(0, brushCursor.y + y));
      showCursor();
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      history.brush.push(context.getImageData(0, 0, canvas.width, canvas.height));
      if (history.brush.length > 24) history.brush.shift();
      drawTo(brushCursor);
      updateActions();
    }
  });

  undo.addEventListener("click", () => {
    if (mode === "pixel") {
      const snapshot = history.pixel.pop();
      if (snapshot) {
        pixels = snapshot;
        renderPixels();
      }
    } else {
      const snapshot = history.brush.pop();
      if (snapshot) context.putImageData(snapshot, 0, 0);
    }
    updateActions();
  });
  clear.addEventListener("click", () => {
    if (mode === "pixel") {
      rememberPixels();
      pixels.fill(0);
      renderPixels();
    } else {
      history.brush.push(context.getImageData(0, 0, canvas.width, canvas.height));
      if (history.brush.length > 24) history.brush.shift();
      context.clearRect(0, 0, canvas.width, canvas.height);
    }
    updateActions();
  });
  byId("drawing-cancel").addEventListener("click", () => dialog.close());
  byId("shape-editor-form").addEventListener("submit", event => {
    event.preventDefault();
    if (use.disabled) return;
    try {
      if (mode === "pixel") {
        applyShape(DotMatrix.customShapeFromGrid(pixelLetter, pixelLetter, pixels, "像素图形"));
      } else {
        applyShape(DotMatrix.customShapeFromImage(canvas, "手绘图形"));
      }
      dialog.close();
    } catch (error) {
      errorOutput.textContent = error.message;
      errorOutput.hidden = false;
    }
  });

  return () => {
    history.brush.length = 0;
    history.pixel.length = 0;
    pointer = null;
    previousPoint = null;
    stroke = null;
    initialShape = getShape();

    gridSelect.value = String(preferredGrid);
    pixelLetter = gridSize();
    pixels = new Uint8Array(pixelLetter * pixelLetter);
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (initialShape) {
      const size = canvas.width * .8;
      context.setTransform(size, 0, 0, size, canvas.width / 2, canvas.height / 2);
      context.fillStyle = "#ffffff";
      context.fill(initialShape.path);
      context.resetTransform();
    }
    // 预设里的像素图形带有原始网格，直接还原，避免重新采样造成细节漂移。
    const grid = initialShape && initialShape.grid;
    const restorable = grid && grid.columns === grid.rows && grid.columns >= 4 && grid.columns <= 32
      && Array.isArray(grid.cells) && grid.cells.length === grid.columns * grid.rows;
    if (restorable) {
      pixelLetter = grid.columns;
      preferredGrid = pixelLetter;
      gridSelect.value = String(pixelLetter);
      pixels = Uint8Array.from(grid.cells, value => (value ? 1 : 0));
    } else {
      sampleBrushIntoPixels();
    }

    mode = "pixel";
    for (const button of modes.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.mode === "pixel"));
    }
    brushStage.hidden = true;
    pixelStage.hidden = false;
    widthInput.closest(".drawing-width").hidden = true;
    gridControl.hidden = false;
    help.textContent = helpText.pixel;
    selectTool("brush");
    updateToolLabels();
    keyCell = { x: Math.floor(pixelLetter / 2), y: Math.floor(pixelLetter / 2) };
    brushCursor = { x: canvas.width / 2, y: canvas.height / 2 };
    renderPixels();
    showCursor();
    updateActions();
    dialog.showModal();
    pixelCanvas.focus({ preventScroll: true });
  };
}
