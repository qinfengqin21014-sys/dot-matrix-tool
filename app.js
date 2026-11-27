(() => {
  const byId = id => document.getElementById(id);
  const canvas = byId("matrix-canvas");
  const original = byId("original-image");
  const stage = byId("stage");
  const surface = byId("preview-surface");
  const previewFrame = byId("preview-frame");
  const compareSplit = byId("compare-split");
  const compareControls = byId("compare-controls");
  const proofSplit = byId("proof-split");
  const proofArtwork = byId("proof-artwork");
  const lensControls = byId("lens-controls");
  const lensHandle = byId("lens-handle");
  const lensSizeControls = byId("lens-size-controls");
  const lensSize = byId("lens-size");
  const lensSizeValue = byId("lens-size-value");
  const stageMessage = byId("stage-message");
  const sourceFile = byId("source-file");
  const backgroundFile = byId("background-file");
  const customShapeFile = byId("custom-shape-file");
  const download = byId("download");
  const notice = byId("notice");
  const workflowTabs = [...byId("workflow-tabs").querySelectorAll('[role="tab"]')];
  const workflowContent = byId("workflow-content");
  const nextPanel = byId("next-panel");
  const savePresetButton = byId("save-preset");
  const presetDialog = byId("preset-dialog");
  const presetName = byId("preset-name");
  const savedOptions = byId("saved-options");
  const renameSavedButton = byId("rename-saved");
  const deleteSavedButton = byId("delete-saved");
  const deletePresetDialog = byId("delete-preset-dialog");
  const resetAdjustButton = byId("reset-adjust");
  const savedPresets = new Map();
  const presetFields = ["mode", "pattern", "shape", "layout", "colorMode", "background"];
  const panelScroll = new Map();
  const formatDescriptions = {
    png: "适合保留透明背景和清晰边缘。",
    svg: "导出可继续编辑的矢量图形。",
    jpg: "适合分享图片。透明区域会填充为白色。",
    csv: "逐格导出开关、灰度或 RGB，可用于屏幕和 LED 网格。",
  };

  const state = {
    view: "matrix",
    preset: null,
    mode: "outline",
    pattern: "dots",
    shape: "circle",
    layout: "free",
    colorMode: "mono",
    background: "solid",
    format: "png",
  };
  const presets = {
    halftone: {
      mode: "shade", shape: "circle", colorMode: "mono", invert: false, contrast: 110, threshold: 50,
      monoColor: "#ffffff", darkColor: "#a9f16a", lightColor: "#ffffff", background: "#101217", grid: 132, fill: 0.88,
    },
    newsprint: {
      mode: "dither", shape: "circle", colorMode: "mono", invert: true, contrast: 105, threshold: 50,
      monoColor: "#211e1b", darkColor: "#211e1b", lightColor: "#ffffff", background: "#f2ebda", grid: 122, fill: 0.8,
    },
    etch: {
      mode: "edge", shape: "diamond", colorMode: "duo", invert: false, contrast: 100, threshold: 22,
      monoColor: "#ffffff", darkColor: "#ff916e", lightColor: "#91eadb", background: "#101217", grid: 104, fill: 1,
    },
    color: {
      mode: "shade", shape: "square", colorMode: "source", invert: false, contrast: 86, threshold: 50,
      monoColor: "#ffffff", darkColor: "#a9f16a", lightColor: "#ffffff", background: "#101217", grid: 88, fill: 0.88,
    },
    gradientLines: {
      mode: "shade", pattern: "stripes", shape: "circle", colorMode: "gradient", invert: false, contrast: 100, threshold: 50,
      monoColor: "#ffffff", darkColor: "#a9f16a", lightColor: "#ffffff", background: "#101217", grid: 86, fill: 0.9,
      gradientStart: "#91aaff", gradientEnd: "#ff916e", gradientAngle: 30,
    },
    mosaic: {
      mode: "outline", pattern: "mosaic", shape: "square", criterion: "alpha", colorMode: "source", invert: false,
      contrast: 100, threshold: 50, monoColor: "#ffffff", darkColor: "#a9f16a", lightColor: "#ffffff",
      background: "#101217", grid: 48, fill: 1,
    },
  };
  const controls = {
    criterion: byId("criterion"), threshold: byId("threshold"), contrast: byId("contrast"), invert: byId("invert"),
    pointSize: byId("point-size"), spacing: byId("spacing"), columns: byId("columns"), rows: byId("rows"),
    stripeDirection: byId("stripe-direction"), gradientAngle: byId("gradient-angle"), gradientType: byId("gradient-type"),
    trailEnabled: byId("trail-enabled"), trailStyle: byId("trail-style"), trailPalette: byId("trail-palette"), trailAngle: byId("trail-angle"), trailLength: byId("trail-length"),
    trailLayers: byId("trail-layers"), trailOpacity: byId("trail-opacity"), trailSpread: byId("trail-spread"),
    monoColor: byId("mono-color"), darkColor: byId("dark-color"), lightColor: byId("light-color"),
    gradientStart: byId("gradient-start"), gradientEnd: byId("gradient-end"),
    backgroundColor: byId("background-color"), csvType: byId("csv-type"),
  };
  const groups = {
    view: byId("view-options"), preset: byId("preset-options"), mode: byId("mode-options"), pattern: byId("pattern-options"), shape: byId("shape-options"),
    layout: byId("layout-options"), colorMode: byId("color-options"),
    background: byId("background-options"), format: byId("format-options"),
  };
  const rangeEntries = Array.from(document.querySelectorAll(".range-value"), createRangeEntry);
  const controlDefaults = new Map(Object.entries(controls).map(([key, input]) => [key, input.type === "checkbox" ? input.checked : input.value]));
  const defaultState = {
    preset: null, mode: "outline", pattern: "dots", shape: "circle", layout: "free", colorMode: "mono", background: "solid",
  };

  let sourceImage = null;
  let customShape = null;
  let customShapeRequest = 0;
  let selectedSavedPreset = null;
  let presetRestoreRequest = 0;
  let presetDialogMode = "save";
  let renamingPresetId = null;
  let pendingDeleteId = null;
  let presetDatabase;
  let thumbnailUrls = [];
  let activePanel = "effects";
  let backgroundImage = null;
  let frameCache = null;
  let sampleCache = null;
  let scene = null;
  let animationFrame = null;
  let noticeTimeout;
  let exporting = false;
  let sourceRequest = 0;
  let backgroundRequest = 0;
  let dragDepth = 0;
  let lensX = 50;
  let lensY = 50;

  function createShowcaseSource(width, height) {
    const sheet = document.createElement("canvas");
    sheet.width = width;
    sheet.height = height;
    const ink = sheet.getContext("2d");
    const image = ink.createImageData(width, height);
    const radius = Math.min(width, height) * .465;
    const centerX = width / 2;
    const centerY = height / 2;

    // A grayscale ring provides both a smooth original and a meaningful range of dot sizes.
    for (let row = 0; row < height; row += 1) {
      for (let col = 0; col < width; col += 1) {
        const x = (col - centerX) / radius;
        const y = (row - centerY) / radius;
        const distance = Math.hypot(x, y);
        if (distance > 1.004) continue;
        const angle = Math.atan2(y, x);
        const outside = Math.max(0, Math.min(1, (distance - .47) / .53));
        const sheen = .79 + .18 * Math.cos(angle + 2.04) + .09 * Math.cos(angle * 2 + .48);
        const rim = Math.exp(-(((distance - .978) / .017) ** 2)) * 22;
        const groove = Math.sin(distance * 172 + 2 * Math.sin(angle * 3)) * outside * 2.1;
        const grain = ((Math.sin(col * 47.271 + row * 17.891) * 6.7) % 1) * 5;
        const tone = 7 + 237 * outside ** 1.48 * sheen + rim + groove + grain;
        const index = (row * width + col) * 4;
        image.data[index] = image.data[index + 1] = image.data[index + 2] = tone;
        image.data[index + 3] = Math.max(0, Math.min(255, (1.004 - distance) * radius * 255));
      }
    }
    ink.putImageData(image, 0, 0);
    return sheet;
  }

  function drawArcLabel(ink, label, x, y, radius, center, direction, font) {
    ink.font = font;
    ink.textAlign = "center";
    ink.textBaseline = "middle";
    const letters = [...label];
    const widths = letters.map(letter => ink.measureText(letter).width + 1.7);
    let offset = -widths.reduce((sum, width) => sum + width, 0) / 2;
    for (let index = 0; index < letters.length; index += 1) {
      const width = widths[index];
      const angle = center + direction * (offset + width / 2) / radius;
      ink.save();
      ink.translate(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
      ink.rotate(angle + direction * Math.PI / 2);
      ink.fillText(letters[index], 0, 0);
      ink.restore();
      offset += width;
    }
  }

  function drawShowcaseTile(target, source, width, height, pitch, settings) {
    const frame = document.createElement("canvas");
    frame.width = width;
    frame.height = height;
    const ink = frame.getContext("2d", { willReadFrequently: true });
    const scale = Math.min(width / source.width, height / source.height);
    const scaledWidth = source.width * scale;
    const scaledHeight = source.height * scale;
    ink.drawImage(source, (width - scaledWidth) / 2, (height - scaledHeight) / 2, scaledWidth, scaledHeight);
    const layout = { width, height, pitch, columns: Math.ceil(width / pitch), rows: Math.ceil(height / pitch) };
    const area = { left: 0, top: 0, right: width, bottom: height, data: ink.getImageData(0, 0, width, height).data };
    const samples = DotMatrix.sampleCells(area, layout);
    const scene = DotMatrix.createScene(layout, samples, settings);
    DotMatrix.draw(target, scene);
  }

  function drawShowcase() {
    const art = byId("empty-art");
    const { width, height } = art;
    const source = createShowcaseSource(width, height);
    const dots = byId("proof-result");
    drawShowcaseTile(dots, source, width, height, 5, {
      ...presets.halftone, pointSize: 4.42, monoColor: "#faf9f6",
      background: { type: "solid", color: "#0b0b0b" },
    });

    const ink = art.getContext("2d");
    ink.fillStyle = "#0b0b0b";
    ink.fillRect(0, 0, width, height);
    ink.drawImage(source, 0, 0);
    for (const layer of [ink, dots.getContext("2d")]) {
      layer.fillStyle = "#faf9f6";
      drawArcLabel(layer, "DOT MATRIX", width / 2, height / 2, 114, -Math.PI / 2, 1, "800 38px Segoe UI, Arial");
      layer.fillStyle = "#c5c5c5";
      drawArcLabel(layer, "HALFTONE STUDY", width / 2, height / 2, 116, Math.PI / 2, -1, "700 18px Segoe UI, Arial");
    }

    for (const button of groups.preset.querySelectorAll("button[data-value]")) {
      const preset = presets[button.dataset.value];
      const pitch = Math.max(3, Math.round(238 / preset.grid * 2));
      drawShowcaseTile(button.querySelector("canvas"), source, 238, 108, pitch, {
        ...preset, pointSize: pitch * preset.fill, stripeDirection: "horizontal", gradientType: "linear",
        background: { type: "solid", color: preset.background },
      });
    }
    return source;
  }

  function message(text, kind = "error") {
    clearTimeout(noticeTimeout);
    notice.dataset.kind = kind;
    notice.hidden = !text;
    notice.textContent = text;
    if (kind === "success") noticeTimeout = setTimeout(() => { notice.hidden = true; }, 3500);
  }

  function showPanel(panel, focusTab = false) {
    panelScroll.set(activePanel, workflowContent.scrollTop);
    activePanel = panel;
    for (const tab of workflowTabs) {
      const selected = tab.dataset.panel === panel;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      byId(tab.getAttribute("aria-controls")).hidden = !selected;
      if (selected && focusTab) tab.focus({ preventScroll: true });
    }
    workflowContent.scrollTop = panelScroll.get(panel) ?? 0;
    nextPanel.hidden = panel === "export";
    savePresetButton.hidden = panel !== "adjust";
    nextPanel.textContent = panel === "effects" ? "调节参数" : "选择导出格式";
    download.hidden = panel !== "export";
  }

  function createRangeEntry(readout) {
    const range = byId(readout.dataset.range);
    const unit = readout.dataset.unit;
    const editor = document.createElement("input");
    editor.type = "number";
    editor.id = `${range.id}-entry`;
    editor.className = "range-number";
    editor.inputMode = "numeric";
    editor.enterKeyHint = "done";
    editor.min = range.min;
    editor.max = range.max;
    editor.step = range.step || "1";
    editor.hidden = true;
    readout.after(editor);

    function finish(commit, returnFocus) {
      if (editor.hidden) return;
      const number = editor.valueAsNumber;
      editor.hidden = true;
      readout.hidden = false;
      if (commit && Number.isFinite(number)) {
        const previous = range.value;
        range.valueAsNumber = number;
        if (range.value !== previous) range.dispatchEvent(new Event("input", { bubbles: true }));
      }
      if (returnFocus) readout.focus({ preventScroll: true });
    }

    readout.addEventListener("click", () => {
      editor.value = range.value;
      const label = range.labels[0].textContent;
      editor.setAttribute("aria-label", `${label}输入值${unit ? `（${unit.trim()}）` : ""}`);
      readout.hidden = true;
      editor.hidden = false;
      editor.focus({ preventScroll: true });
      editor.select();
    });
    editor.addEventListener("dblclick", () => editor.select());
    editor.addEventListener("blur", () => finish(true, false));
    editor.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== "Escape") return;
      event.preventDefault();
      finish(event.key === "Enter", true);
    });
    return { range, readout, unit };
  }

  function updateControls() {
    for (const [key, group] of Object.entries(groups)) {
      for (const button of group.querySelectorAll("button[data-value]")) {
        button.setAttribute("aria-pressed", String(button.dataset.value === state[key]));
      }
    }
    byId("criterion-control").hidden = state.mode !== "outline";
    byId("trail-controls").hidden = !controls.trailEnabled.checked;
    byId("trail-layers-control").hidden = controls.trailStyle.value !== "echo";
    byId("trail-palette-control").hidden = controls.trailStyle.value !== "light";
    byId("trail-spread-control").hidden = controls.trailStyle.value !== "light";
    const adjustingTone = state.mode === "shade" || state.mode === "dither";
    byId("threshold-control").hidden = adjustingTone;
    byId("contrast-control").hidden = !adjustingTone;
    const isStripes = state.pattern === "stripes";
    byId("shape-options").hidden = state.pattern !== "dots";
    byId("custom-shape-details").hidden = state.pattern !== "dots" || state.shape !== "custom";
    byId("stripe-direction-control").hidden = !isStripes;
    byId("point-size-control").hidden = state.pattern === "mosaic";
    byId("point-size-label").textContent = isStripes ? "最大线宽" : "点大小";
    byId("spacing-label").textContent = state.pattern === "dots" ? "点间距" : "网格间距";
    byId("grid-inputs").hidden = state.layout !== "fixed";
    byId("spacing-control").hidden = state.layout !== "free";
    byId("mono-colors").hidden = state.colorMode !== "mono";
    byId("duo-colors").hidden = state.colorMode !== "duo";
    byId("gradient-colors").hidden = state.colorMode !== "gradient";
    byId("gradient-angle-control").hidden = controls.gradientType.value === "radial";
    byId("gradient-angle-label").textContent = controls.gradientType.value === "angular" ? "旋转角度" : "渐变角度";
    byId("background-color-control").hidden = state.background !== "solid";
    byId("open-background").hidden = state.background !== "image";
    byId("csv-options").hidden = state.format !== "csv";
    groups.view.querySelector('[data-value="original"]').disabled = !sourceImage;
    byId("replace-image").hidden = !sourceImage;
    updateSavedSelection();

    for (const { range, readout, unit } of rangeEntries) {
      const fill = (range.valueAsNumber - Number(range.min)) / (Number(range.max) - Number(range.min));
      range.style.setProperty("--fill", `${100 * fill}%`);
      const value = range.value + unit;
      readout.textContent = value;
      readout.setAttribute("aria-label", `${range.labels[0].textContent} ${value}，编辑数值`);
    }
    for (const [input, label] of [
      [controls.monoColor, "mono-value"], [controls.darkColor, "dark-value"],
      [controls.lightColor, "light-value"], [controls.backgroundColor, "background-value"],
      [controls.gradientStart, "gradient-start-value"], [controls.gradientEnd, "gradient-end-value"],
    ]) {
      byId(label).value = input.value.toUpperCase();
    }
    updateExport();
  }

  function restoreDefaultSettings() {
    clearSavedSelection();
    Object.assign(state, defaultState);
    for (const [key, input] of Object.entries(controls)) {
      if (key === "csvType") continue;
      const value = controlDefaults.get(key);
      if (input.type === "checkbox") input.checked = value;
      else input.value = value;
    }
    showEffectAfterEdit();
    updateControls();
    scheduleRender();
    message("参数已恢复默认。", "success");
  }

  function updateExport() {
    download.disabled = !scene || exporting || animationFrame !== null;
    download.querySelector("span").textContent = exporting ? "正在导出…" : `下载 ${state.format.toUpperCase()}`;
    byId("output-size").textContent = scene
      ? state.format === "csv" ? `${scene.columns} × ${scene.rows} 格` : `${scene.width} × ${scene.height} px`
      : "—";
    byId("format-description").textContent = formatDescriptions[state.format];
    const context = byId("export-context");
    const contextText = !sourceImage ? "导入图片后即可下载。"
      : !scene ? "请调整参数并生成预览后下载。"
      : state.format === "csv" && controls.trailEnabled.checked ? "带拖影的成品可选 PNG、SVG 或 JPG。"
      : "";
    context.hidden = !contextText;
    context.textContent = contextText;
  }

  function currentSettings() {
    return {
      ...state,
      customShape,
      criterion: controls.criterion.value,
      threshold: controls.threshold.valueAsNumber,
      contrast: controls.contrast.valueAsNumber,
      invert: controls.invert.checked,
      pointSize: controls.pointSize.valueAsNumber,
      spacing: controls.spacing.valueAsNumber,
      stripeDirection: controls.stripeDirection.value,
      columns: controls.columns.valueAsNumber,
      rows: controls.rows.valueAsNumber,
      monoColor: controls.monoColor.value,
      darkColor: controls.darkColor.value,
      lightColor: controls.lightColor.value,
      gradientStart: controls.gradientStart.value,
      gradientEnd: controls.gradientEnd.value,
      gradientAngle: controls.gradientAngle.valueAsNumber,
      gradientType: controls.gradientType.value,
      trail: controls.trailEnabled.checked ? {
        style: controls.trailStyle.value,
        palette: controls.trailPalette.value,
        angle: controls.trailAngle.valueAsNumber,
        length: controls.trailLength.valueAsNumber,
        spread: controls.trailSpread.valueAsNumber,
        layers: controls.trailLayers.valueAsNumber,
        opacity: controls.trailOpacity.valueAsNumber,
      } : null,
      background: { type: state.background, color: controls.backgroundColor.value, image: backgroundImage },
    };
  }

  function fitPresetGrid() {
    const preset = presets[state.preset];
    if (!preset) return;
    let pitch = controls.spacing.valueAsNumber;
    if (sourceImage) {
      try {
        const fixed = state.layout === "fixed";
        const layout = DotMatrix.layoutFor(sourceImage.element, fixed ? currentSettings() : { layout: "free" });
        pitch = fixed ? layout.pitch : Math.max(2, Math.round(Math.max(layout.width, layout.height) / preset.grid));
        if (!fixed) controls.spacing.value = pitch;
      } catch (error) {
        if (error instanceof RangeError) return;
        throw error;
      }
    }
    controls.pointSize.value = Math.max(1, Math.round(pitch * preset.fill));
  }

  function applyPreset(name) {
    const preset = presets[name];
    state.preset = name;
    state.mode = preset.mode;
    state.pattern = preset.pattern ?? "dots";
    state.shape = preset.shape;
    state.colorMode = preset.colorMode;
    state.background = "solid";
    controls.criterion.value = preset.criterion ?? "auto";
    controls.invert.checked = preset.invert;
    for (const key of ["contrast", "threshold", "monoColor", "darkColor", "lightColor"]) {
      controls[key].value = preset[key];
    }
    if (preset.pattern === "stripes") controls.stripeDirection.value = "horizontal";
    if (preset.colorMode === "gradient") {
      controls.gradientType.value = "linear";
      for (const key of ["gradientStart", "gradientEnd", "gradientAngle"]) controls[key].value = preset[key];
    }
    controls.backgroundColor.value = preset.background;
    fitPresetGrid();
  }

  async function withPresetStore(mode, action) {
    presetDatabase ??= new Promise((resolve, reject) => {
      const request = indexedDB.open("dot-matrix-presets", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("cards", { keyPath: "id" });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const database = await presetDatabase;
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("cards", mode);
      const request = action(transaction.objectStore("cards"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  function clearSavedSelection() {
    selectedSavedPreset = null;
    presetRestoreRequest += 1;
  }

  function updateSavedSelection() {
    for (const button of savedOptions.children) {
      button.setAttribute("aria-pressed", String(button.dataset.savedPreset === selectedSavedPreset));
    }
    const manageable = selectedSavedPreset !== null && savedPresets.has(selectedSavedPreset);
    renameSavedButton.disabled = !manageable;
    deleteSavedButton.disabled = !manageable;
  }

  function renderSavedCards() {
    thumbnailUrls.forEach(url => URL.revokeObjectURL(url));
    thumbnailUrls = [];
    const cards = [...savedPresets.values()].sort((first, second) => second.savedAt - first.savedAt);
    const buttons = cards.map(card => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.savedPreset = card.id;
      button.title = card.name;
      const swatch = document.createElement(card.thumbnail ? "img" : "i");
      swatch.className = card.thumbnail ? "preset-swatch custom" : "preset-swatch halftone";
      swatch.setAttribute("aria-hidden", "true");
      if (card.thumbnail) {
        swatch.alt = "";
        swatch.src = URL.createObjectURL(card.thumbnail);
        thumbnailUrls.push(swatch.src);
      }
      const label = document.createElement("span");
      label.className = "saved-options-label";
      label.textContent = card.name;
      button.append(swatch, label);
      return button;
    });
    savedOptions.replaceChildren(...buttons);
    byId("saved-effects").hidden = !buttons.length;
    updateSavedSelection();
  }

  function fitSavedSpacing(card) {
    if (!card || !sourceImage || state.layout !== "free") return;
    const layout = DotMatrix.layoutFor(sourceImage.element, {
      layout: "free", spacing: Number(card.values.spacing), fitSpacing: true,
    });
    controls.spacing.value = layout.pitch;
  }

  async function restoreCard(card) {
    const request = ++presetRestoreRequest;
    const backgroundVersion = ++backgroundRequest;
    customShapeRequest += 1;
    try {
      const restoredShape = card.settings.shape === "custom" ? DotMatrix.compileCustomShape(card.customShape) : null;
      if (restoredShape && card.customShape && card.customShape.grid) restoredShape.grid = card.customShape.grid;
      const asset = card.asset;
      const image = asset ? await decodeImage(new File([asset.blob], asset.name, { type: asset.blob.type })) : null;
      if (request !== presetRestoreRequest || backgroundVersion !== backgroundRequest) {
        if (image) URL.revokeObjectURL(image.url);
        return;
      }
      Object.assign(state, card.settings, { preset: null });
      if (restoredShape) setCustomShape(restoredShape);
      controls.trailStyle.value = card.values.trailStyle ?? (card.values.trailEnabled ? "echo" : "light");
      controls.trailPalette.value = card.values.trailPalette ?? "source";
      controls.trailSpread.value = card.values.trailSpread ?? controls.trailSpread.defaultValue;
      for (const [key, value] of Object.entries(card.values)) {
        const input = controls[key];
        if (input.type === "checkbox") input.checked = value;
        else input.value = value;
      }
      if (state.background === "image") setBackgroundImage(image);
      selectedSavedPreset = card.id;
      fitSavedSpacing(card);
      showEffectAfterEdit();
      message("");
      updateControls();
      scheduleRender();
    } catch (error) {
      if (request === presetRestoreRequest && backgroundVersion === backgroundRequest) message(error.message);
    }
  }

  function presetThumbnail() {
    if (!scene || animationFrame !== null) return null;
    const preview = document.createElement("canvas");
    const scale = Math.min(160 / scene.width, 100 / scene.height, 1);
    preview.width = Math.max(1, Math.round(scene.width * scale));
    preview.height = Math.max(1, Math.round(scene.height * scale));
    preview.getContext("2d").drawImage(canvas, 0, 0, preview.width, preview.height);
    return canvasBlob(preview, "image/png").catch(() => null);
  }

  async function saveCurrentCard(event) {
    event.preventDefault();
    const name = presetName.value.trim();
    const errorOutput = byId("preset-error");
    if (!name) {
      errorOutput.textContent = "请输入预设名称。";
      errorOutput.hidden = false;
      presetName.focus();
      return;
    }
    const confirm = byId("confirm-preset");
    if (confirm.disabled) return;
    confirm.disabled = byId("cancel-preset").disabled = true;
    errorOutput.hidden = true;
    presetRestoreRequest += 1;
    try {
      if (state.layout === "fixed") {
        DotMatrix.layoutFor(sourceImage?.element ?? { naturalWidth: 256, naturalHeight: 256 }, currentSettings());
      }
      const settings = Object.fromEntries(presetFields.map(key => [key, state[key]]));
      const values = Object.fromEntries(Object.entries(controls).filter(([key]) => key !== "csvType")
        .map(([key, input]) => [key, input.type === "checkbox" ? input.checked : input.value]));
      const asset = state.background === "image" && backgroundImage ? { blob: backgroundImage.blob, name: backgroundImage.name } : null;
      const shapeAsset = state.shape === "custom" && customShape
        ? {
          name: customShape.name,
          data: customShape.data,
          grid: customShape.grid
            ? { columns: customShape.grid.columns, rows: customShape.grid.rows, cells: Array.from(customShape.grid.cells) }
            : null,
        }
        : null;
      const card = { id: crypto.randomUUID(), name, settings, values, asset, customShape: shapeAsset, savedAt: Date.now(), thumbnail: await presetThumbnail() };
      await withPresetStore("readwrite", store => store.add(card));
      savedPresets.set(card.id, card);
      state.preset = null;
      selectedSavedPreset = card.id;
      renderSavedCards();
      updateControls();
      presetDialog.close();
      message("已保存到「选效果」的我的预设。", "success");
    } catch (error) {
      errorOutput.textContent = error instanceof RangeError ? error.message : "无法保存预设，请重试。";
      errorOutput.hidden = false;
    } finally {
      confirm.disabled = byId("cancel-preset").disabled = false;
    }
  }

  function openPresetDialog(mode, card = null) {
    presetDialogMode = mode;
    renamingPresetId = mode === "rename" && card ? card.id : null;
    byId("preset-dialog-title").textContent = mode === "rename" ? "重命名预设" : "保存当前效果";
    byId("confirm-preset").textContent = mode === "rename" ? "重命名" : "保存";
    presetName.value = mode === "rename" && card ? card.name : `我的预设 ${savedPresets.size + 1}`;
    byId("preset-error").hidden = true;
    if (!presetDialog.open) presetDialog.showModal();
    presetName.select();
  }

  async function renameSavedCard(event) {
    event.preventDefault();
    const card = savedPresets.get(renamingPresetId);
    const name = presetName.value.trim();
    const errorOutput = byId("preset-error");
    if (!card) {
      presetDialog.close();
      return;
    }
    if (!name) {
      errorOutput.textContent = "请输入预设名称。";
      errorOutput.hidden = false;
      presetName.focus();
      return;
    }
    const confirm = byId("confirm-preset");
    if (confirm.disabled) return;
    confirm.disabled = byId("cancel-preset").disabled = true;
    errorOutput.hidden = true;
    try {
      const updated = { ...card, name };
      await withPresetStore("readwrite", store => store.put(updated));
      savedPresets.set(card.id, updated);
      renderSavedCards();
      presetDialog.close();
      message(`已重命名为「${name}」。`, "success");
    } catch (error) {
      errorOutput.textContent = "无法重命名预设，请重试。";
      errorOutput.hidden = false;
    } finally {
      confirm.disabled = byId("cancel-preset").disabled = false;
    }
  }

  function requestDeleteSavedCard() {
    const card = savedPresets.get(selectedSavedPreset);
    if (!card) return;
    pendingDeleteId = card.id;
    byId("delete-preset-note").textContent = `将删除预设「${card.name}」，删除后无法恢复。`;
    if (!deletePresetDialog.open) deletePresetDialog.showModal();
  }

  async function deleteSavedCard(event) {
    event.preventDefault();
    const card = savedPresets.get(pendingDeleteId);
    const confirm = byId("confirm-delete");
    if (confirm.disabled) return;
    confirm.disabled = byId("cancel-delete").disabled = true;
    try {
      if (card) await withPresetStore("readwrite", store => store.delete(card.id));
      if (card) savedPresets.delete(card.id);
      pendingDeleteId = null;
      clearSavedSelection();
      renderSavedCards();
      deletePresetDialog.close();
      if (card) message(`已删除预设「${card.name}」。`, "success");
    } catch (error) {
      deletePresetDialog.close();
      message("无法删除预设，请重试。");
    } finally {
      confirm.disabled = byId("cancel-delete").disabled = false;
    }
  }

  function syncSplit(input, frame) {
    const value = `${input.value}%`;
    frame.style.setProperty("--split", value);
    input.setAttribute("aria-valuetext", value);
  }

  function updateSplit() {
    syncSplit(compareSplit, previewFrame);
  }

  function positionLens(x, y) {
    lensX = Math.min(100, Math.max(0, x));
    lensY = Math.min(100, Math.max(0, y));
    previewFrame.style.setProperty("--lens-x", `${lensX}%`);
    previewFrame.style.setProperty("--lens-y", `${lensY}%`);
  }

  function moveLensFromPointer(event) {
    const frame = lensControls.getBoundingClientRect();
    positionLens(100 * (event.clientX - frame.left) / frame.width, 100 * (event.clientY - frame.top) / frame.height);
  }

  function updateLensSize() {
    const fraction = (lensSize.valueAsNumber - Number(lensSize.min)) / (Number(lensSize.max) - Number(lensSize.min));
    lensSizeValue.textContent = `${lensSize.value}%`;
    lensSize.setAttribute("aria-valuetext", `预览短边的 ${lensSize.value}%`);
    lensSize.style.setProperty("--fill", `${fraction * 100}%`);
    fitPreview();
  }

  function fitPreview() {
    if (!sourceImage || previewFrame.hidden || surface.hidden) return;
    const isOriginal = state.view === "original";
    const width = isOriginal ? sourceImage.element.naturalWidth : canvas.width;
    const height = isOriginal ? sourceImage.element.naturalHeight : canvas.height;
    const scale = Math.min(surface.clientWidth / width, surface.clientHeight / height);
    previewFrame.style.width = `${width * scale}px`;
    previewFrame.style.height = `${height * scale}px`;
    const radius = Math.min(width, height) * scale * lensSize.valueAsNumber / 200;
    previewFrame.style.setProperty("--lens-radius", `${radius}px`);
  }

  function updatePreview() {
    const noSource = !sourceImage;
    const isOriginal = state.view === "original";
    const isComparison = state.view === "compare" && Boolean(scene);
    const isLens = state.view === "lens" && Boolean(scene);
    byId("empty-state").hidden = !noSource;
    surface.hidden = noSource;
    previewFrame.hidden = noSource || (!isOriginal && !scene);
    previewFrame.dataset.view = state.view;
    original.hidden = noSource || !(isOriginal || isComparison || isLens);
    canvas.hidden = noSource || isOriginal || !scene;
    compareControls.hidden = !isComparison;
    lensControls.hidden = !isLens;
    lensSizeControls.hidden = !isLens;
    groups.view.querySelector('[data-value="compare"]').disabled = !scene;
    groups.view.querySelector('[data-value="lens"]').disabled = !scene;
    stageMessage.hidden = noSource || isOriginal || Boolean(scene);
    fitPreview();
  }

  function showEffectAfterEdit() {
    if (sourceImage && state.view === "original") {
      state.view = "matrix";
      updatePreview();
    }
  }

  function render() {
    animationFrame = null;
    if (!sourceImage) {
      updateExport();
      return;
    }

    const settings = currentSettings();
    let error = "";
    let gridError = false;
    try {
      const layout = DotMatrix.layoutFor(sourceImage.element, settings);
      if (!frameCache || frameCache.width !== layout.width || frameCache.height !== layout.height) {
        frameCache = DotMatrix.rasterize(sourceImage.element, layout.width, layout.height);
        sampleCache = null;
      }
      if (!sampleCache || sampleCache.pitch !== layout.pitch || sampleCache.columns !== layout.columns || sampleCache.rows !== layout.rows) {
        sampleCache = { ...layout, samples: DotMatrix.sampleCells(frameCache, layout) };
      }
      const nextScene = DotMatrix.createScene(layout, sampleCache.samples, settings);
      DotMatrix.draw(canvas, nextScene);
      scene = nextScene;
    } catch (failure) {
      scene = null;
      gridError = failure instanceof RangeError && settings.layout === "fixed";
      error = failure instanceof RangeError ? failure.message : "暂时无法生成点阵，请调整设置后重试。";
    }

    controls.columns.setAttribute("aria-invalid", String(gridError));
    controls.rows.setAttribute("aria-invalid", String(gridError));
    stageMessage.textContent = error;
    const originalSize = `${sourceImage.element.naturalWidth} × ${sourceImage.element.naturalHeight} px`;
    byId("image-size").textContent = `原图 ${originalSize}`;
    byId("grid-size").textContent = scene ? `${scene.columns} 列 × ${scene.rows} 行` : "点阵未生成";
    updatePreview();
    updateExport();
  }

  function scheduleRender() {
    if (!sourceImage || animationFrame !== null) return;
    animationFrame = requestAnimationFrame(render);
    updateExport();
  }

  async function imageType(file) {
    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const startsWith = (signature, offset = 0) => signature.every((byte, index) => bytes[index + offset] === byte);
    if (startsWith([137, 80, 78, 71, 13, 10, 26, 10])) return "image/png";
    if (startsWith([255, 216, 255])) return "image/jpeg";
    if (startsWith([82, 73, 70, 70]) && startsWith([87, 69, 66, 80], 8)) return "image/webp";
    throw new Error("请选择有效的 PNG、JPG 或 WebP 图片。");
  }

  async function decodeImage(file) {
    const type = await imageType(file);
    return decodeImageBlob(file.slice(0, file.size, type), file.name);
  }

  async function decodeImageBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const element = new Image();
    element.src = url;
    try {
      await element.decode();
      if (!element.naturalWidth || !element.naturalHeight) throw new Error("图片没有可用尺寸。");
      return { element, url, blob, name };
    } catch {
      URL.revokeObjectURL(url);
      throw new Error("无法读取图片，文件可能已损坏。");
    }
  }

  function setCustomShape(shape) {
    customShape = shape;
    const name = byId("custom-shape-name");
    name.textContent = shape.name;
    name.title = shape.name;
    byId("custom-shape-path").setAttribute("d", shape.data);
    byId("custom-shape-preview").removeAttribute("hidden");
    byId("custom-shape-import-icon").setAttribute("hidden", "");
  }

  function applyCustomShape(shape) {
    customShapeRequest += 1;
    clearSavedSelection();
    state.shape = "custom";
    state.preset = null;
    setCustomShape(shape);
    showEffectAfterEdit();
    message("");
    updateControls();
    scheduleRender();
  }

  async function loadCustomShape(file) {
    if (!file) return;
    const request = ++customShapeRequest;
    try {
      let blob;
      if (/\.svg$/i.test(file.name) || file.type === "image/svg+xml") {
        const text = await file.text();
        if (/<!DOCTYPE/i.test(text)) throw new Error("请选择不含外部文档声明的 SVG 图形。");
        const root = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
        if (root.localName !== "svg" || root.namespaceURI !== "http://www.w3.org/2000/svg") {
          throw new Error("无法读取 SVG 图形，文件可能已损坏。");
        }
        blob = new Blob([text], { type: "image/svg+xml" });
      } else {
        const type = await imageType(file).catch(() => null);
        if (type !== "image/png") throw new Error("自定义图形支持 PNG 或 SVG。");
        blob = file.slice(0, file.size, type);
      }
      // Treat SVG as an image and retain only the extracted silhouette.
      const image = await decodeImageBlob(blob, file.name);
      let shape;
      try { shape = DotMatrix.customShapeFromImage(image.element, image.name); }
      finally { URL.revokeObjectURL(image.url); }
      if (request !== customShapeRequest) return;
      applyCustomShape(shape);
    } catch (error) {
      if (request === customShapeRequest) message(error.message);
    }
  }

  function setBackgroundImage(image) {
    if (backgroundImage) URL.revokeObjectURL(backgroundImage.url);
    backgroundImage = image;
    const button = byId("open-background");
    button.querySelector("span").textContent = image?.name ?? "选择背景图";
    button.title = image ? `替换背景图：${image.name}` : "";
    button.setAttribute("aria-label", image ? "替换背景图" : "选择背景图");
  }

  async function loadImage(file, isBackground = false, isSample = false) {
    if (!file) return;
    const request = isBackground ? ++backgroundRequest : ++sourceRequest;
    const currentRequest = () => isBackground ? backgroundRequest : sourceRequest;
    try {
      const image = await decodeImage(file);
      if (request !== currentRequest()) {
        URL.revokeObjectURL(image.url);
        return;
      }

      if (isBackground) {
        setBackgroundImage(image);
        clearSavedSelection();
        showEffectAfterEdit();
      } else {
        if (sourceImage) URL.revokeObjectURL(sourceImage.url);
        sourceImage = image;
        original.src = image.url;
        byId("filename").textContent = image.name;
        byId("filename").title = image.name;
        frameCache = null;
        sampleCache = null;
        if (isSample && !state.preset && !selectedSavedPreset && state.mode === "outline") applyPreset("halftone");
        state.view = isSample ? "compare" : "matrix";
        compareSplit.value = 50;
        updateSplit();
        positionLens(50, 50);
        fitPresetGrid();
        fitSavedSpacing(savedPresets.get(selectedSavedPreset));
      }
      message("");
      updateControls();
      scheduleRender();
    } catch (error) {
      if (request === currentRequest()) message(error.message);
    }
  }

  function readAsDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function canvasBlob(target, type, quality) {
    return new Promise((resolve, reject) => {
      target.toBlob(blob => {
        if (blob?.type === type) resolve(blob);
        else reject(new Error("图片编码失败。"));
      }, type, quality);
    });
  }

  async function exportFile() {
    if (download.disabled) return;
    const result = scene;
    const { format } = state;
    const stem = sourceImage.name.replace(/\.[^.]+$/, "").trim() || "图片";
    exporting = true;
    message("");
    updateExport();

    try {
      let blob;
      if (format === "csv") {
        blob = new Blob([DotMatrix.csv(result, controls.csvType.value)], { type: "text/csv;charset=utf-8" });
      } else if (format === "svg") {
        const { background } = result;
        const extensionUrl = result.extension ? DotMatrix.extensionImage(canvas) : null;
        const dataUrl = background.type === "image" && background.image ? await readAsDataUrl(background.image.blob) : null;
        blob = new Blob([DotMatrix.svg(result, dataUrl, extensionUrl)], { type: "image/svg+xml;charset=utf-8" });
      } else if (format === "jpg") {
        const flat = document.createElement("canvas");
        flat.width = result.width;
        flat.height = result.height;
        const context = flat.getContext("2d");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, flat.width, flat.height);
        context.drawImage(canvas, 0, 0);
        blob = await canvasBlob(flat, "image/jpeg", 0.94);
      } else {
        blob = await canvasBlob(canvas, "image/png");
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${stem}-点阵.${format}`;
      document.body.append(link);
      try {
        link.click();
      } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 15_000);
      }
      message(`已发起 ${format.toUpperCase()} 下载。`, "success");
    } catch {
      message("导出失败，请重试。");
    } finally {
      exporting = false;
      updateExport();
    }
  }

  for (const [key, group] of Object.entries(groups)) {
    group.addEventListener("click", event => {
      const button = event.target.closest("button[data-value]");
      if (!button || state[key] === button.dataset.value) return;
      if (key === "shape" && button.dataset.value === "custom" && !customShape) {
        customShapeFile.click();
        return;
      }
      if (key === "shape" || key === "preset") customShapeRequest += 1;
      if (key !== "view" && key !== "format") clearSavedSelection();
      if (key === "preset") {
        applyPreset(button.dataset.value);
      } else {
        state[key] = button.dataset.value;
        if (key === "layout") fitPresetGrid();
        else if (key !== "view" && key !== "format") state.preset = null;
      }
      if (key !== "view" && key !== "format") showEffectAfterEdit();
      updateControls();
      if (key === "view") updatePreview();
      else if (key !== "format") scheduleRender();
    });
  }

  for (const [key, input] of Object.entries(controls)) {
    input.addEventListener("input", () => {
      if (key !== "csvType") clearSavedSelection();
      if (key === "columns" || key === "rows") fitPresetGrid();
      else if (key !== "csvType" && !key.startsWith("trail")) state.preset = null;
      if (key !== "csvType") showEffectAfterEdit();
      updateControls();
      if (key !== "csvType") scheduleRender();
    });
  }

  for (const tab of workflowTabs) {
    tab.addEventListener("click", () => showPanel(tab.dataset.panel));
    tab.addEventListener("keydown", event => {
      const index = workflowTabs.indexOf(tab);
      const positions = {
        ArrowLeft: (index - 1 + workflowTabs.length) % workflowTabs.length,
        ArrowRight: (index + 1) % workflowTabs.length,
        Home: 0,
        End: workflowTabs.length - 1,
      };
      if (!Object.hasOwn(positions, event.key)) return;
      event.preventDefault();
      showPanel(workflowTabs[positions[event.key]].dataset.panel, true);
    });
  }
  nextPanel.addEventListener("click", () => showPanel(activePanel === "effects" ? "adjust" : "export", true));
  compareSplit.addEventListener("input", updateSplit);
  proofSplit.addEventListener("input", () => syncSplit(proofSplit, proofArtwork));
  lensSize.addEventListener("input", updateLensSize);
  updateLensSize();
  lensControls.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    moveLensFromPointer(event);
    lensControls.setPointerCapture(event.pointerId);
  });
  lensControls.addEventListener("pointermove", event => {
    if (lensControls.hasPointerCapture(event.pointerId)) moveLensFromPointer(event);
  });
  lensHandle.addEventListener("keydown", event => {
    const movement = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!movement) return;
    event.preventDefault();
    const step = event.shiftKey ? 2 : 6;
    positionLens(lensX + movement[0] * step, lensY + movement[1] * step);
  });
  lensHandle.addEventListener("click", event => { if (event.detail === 0) positionLens(50, 50); });
  savePresetButton.addEventListener("click", () => openPresetDialog("save"));
  byId("preset-form").addEventListener("submit", event => {
    if (presetDialogMode === "rename") renameSavedCard(event);
    else saveCurrentCard(event);
  });
  byId("cancel-preset").addEventListener("click", () => presetDialog.close());
  presetDialog.addEventListener("cancel", event => {
    if (byId("confirm-preset").disabled) event.preventDefault();
  });
  renameSavedButton.addEventListener("click", () => {
    const card = savedPresets.get(selectedSavedPreset);
    if (card) openPresetDialog("rename", card);
  });
  deleteSavedButton.addEventListener("click", requestDeleteSavedCard);
  byId("delete-preset-form").addEventListener("submit", deleteSavedCard);
  byId("cancel-delete").addEventListener("click", () => deletePresetDialog.close());
  deletePresetDialog.addEventListener("cancel", event => {
    if (byId("confirm-delete").disabled) event.preventDefault();
  });
  resetAdjustButton.addEventListener("click", restoreDefaultSettings);
  savedOptions.addEventListener("click", event => {
    const button = event.target.closest("button[data-saved-preset]");
    if (button) restoreCard(savedPresets.get(button.dataset.savedPreset));
  });

  byId("open-image").addEventListener("click", () => sourceFile.click());
  byId("replace-image").addEventListener("click", () => sourceFile.click());
  byId("try-sample").addEventListener("click", async event => {
    const button = event.currentTarget;
    const pendingSource = sourceRequest;
    button.disabled = true;
    try {
      const sample = await canvasBlob(showcaseSource, "image/png");
      if (pendingSource !== sourceRequest) return;
      await loadImage(new File([sample], "灰度环面.png", { type: sample.type }), false, true);
      if (sourceRequest === pendingSource + 1 && document.activeElement === document.body) {
        byId("replace-image").focus({ preventScroll: true });
      }
    } catch (error) {
      if (pendingSource === sourceRequest) message(error.message);
    } finally {
      button.disabled = false;
    }
  });
  byId("open-background").addEventListener("click", () => backgroundFile.click());
  byId("replace-shape").addEventListener("click", () => customShapeFile.click());
  byId("draw-shape").addEventListener("click", createShapeEditor(
    () => state.shape === "custom" ? customShape : null, applyCustomShape,
  ));
  customShapeFile.addEventListener("change", () => {
    loadCustomShape(customShapeFile.files[0]);
    customShapeFile.value = "";
  });
  for (const input of [sourceFile, backgroundFile]) {
    input.addEventListener("change", () => {
      loadImage(input.files[0], input === backgroundFile);
      input.value = "";
    });
  }

  const overlay = byId("drop-overlay");
  stage.addEventListener("dragenter", event => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    dragDepth += 1;
    overlay.hidden = false;
  });
  stage.addEventListener("dragover", event => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  });
  stage.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    overlay.hidden = dragDepth === 0;
  });
  stage.addEventListener("drop", event => {
    event.preventDefault();
    dragDepth = 0;
    overlay.hidden = true;
    loadImage(event.dataTransfer.files[0]);
  });
  // A file dropped beside the stage should never replace the page itself.
  for (const type of ["dragover", "drop"]) {
    window.addEventListener(type, event => {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    });
  }

  download.addEventListener("click", exportFile);
  new ResizeObserver(fitPreview).observe(surface);
  const showcaseSource = drawShowcase();
  showPanel("effects");
  updateSplit();
  syncSplit(proofSplit, proofArtwork);
  updateControls();
  updatePreview();
  withPresetStore("readonly", store => store.getAll()).then(cards => {
    for (const card of cards) savedPresets.set(card.id, card);
    renderSavedCards();
  }).catch(() => {
    // The save dialog reports a storage failure if the user attempts to create a card.
  });
})();
