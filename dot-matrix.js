const DotMatrix = (() => {
  const MAX_EDGE = 4096;
  const MAX_CELLS = 100_000;
  const DEFAULT_PITCH = 14;
  const MIN_PREVIEW_EDGE = 256;
  const foregroundLayers = new WeakMap();
  const extensionLayers = new WeakMap();
  const MAX_EXTENSION_EDGE = 1600;
  const ditherOrder = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];

  // Unit shapes centered at (0, 0), shared by the canvas and SVG renderers.
  const paths = {
    cross: "M -.32 -.5 0 -.18 .32 -.5 .5 -.32 .18 0 .5 .32 .32 .5 0 .18 -.32 .5 -.5 .32 -.18 0 -.5 -.32 Z",
    star: "M 0 -.5 .12 -.15 .49 -.15 .2 .07 .31 .44 0 .22 -.31 .44 -.2 .07 -.49 -.15 -.12 -.15 Z",
    plus: "M -.15 -.5 H .15 V -.15 H .5 V .15 H .15 V .5 H -.15 V .15 H -.5 V -.15 H -.15 Z",
    square: "M -.5 -.5 H .5 V .5 H -.5 Z",
    diamond: "M 0 -.5 .5 0 0 .5 -.5 0 Z",
  };
  const canvasPaths = Object.fromEntries(Object.entries(paths).map(([shape, path]) => [shape, new Path2D(path)]));

  function compileCustomShape(asset) {
    const { name, data } = asset ?? {};
    if (typeof data !== "string" || !/^M[-\d. HMVZ]+$/.test(data)) throw new Error("无法读取自定义图形。");
    return { name, data, path: new Path2D(data) };
  }

  function customShapeFromImage(image, name) {
    const canvas = document.createElement("canvas");
    const sourceWidth = image.naturalWidth ?? image.width;
    const sourceHeight = image.naturalHeight ?? image.height;
    const scale = 80 / Math.max(sourceWidth, sourceHeight);
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    sizeCanvas(canvas, width, height);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, width, height);
    const { data } = context.getImageData(0, 0, width, height);
    const lightness = index => .2126 * data[index] + .7152 * data[index + 1] + .0722 * data[index + 2];
    let minAlpha = 255;
    let maxAlpha = 0;
    let minTone = 255;
    let maxTone = 0;
    let border = 0;
    let borderCount = 0;

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = (y * width + x) * 4;
        const tone = lightness(index);
        minAlpha = Math.min(minAlpha, data[index + 3]);
        maxAlpha = Math.max(maxAlpha, data[index + 3]);
        minTone = Math.min(minTone, tone);
        maxTone = Math.max(maxTone, tone);
        if (x === 0 || x === width - 1 || y === 0 || y === height - 1) {
          border += tone;
          borderCount += 1;
        }
      }
    }

    const midTone = (minTone + maxTone) / 2;
    const brightShape = border / borderCount < midTone;
    const visible = (x, y) => {
      const index = (y * width + x) * 4;
      if (minAlpha < 255) return data[index + 3] > 0 && data[index + 3] >= maxAlpha / 2;
      return maxTone - minTone < 1 || (lightness(index) >= midTone) === brightShape;
    };
    const rectangles = [];
    let previousRow = new Map();
    let left = width, right = 0, top = height, bottom = 0;

    // Combine identical spans in neighboring rows into a single filled rectangle.
    for (let y = 0; y < height; y += 1) {
      const row = new Map();
      let x = 0;
      while (x < width) {
        if (!visible(x, y)) { x += 1; continue; }
        const start = x;
        while (x < width && visible(x, y)) x += 1;
        const key = `${start}:${x}`;
        let rect = previousRow.get(key);
        if (rect) rect.bottom = y + 1;
        else {
          rect = { left: start, right: x, top: y, bottom: y + 1 };
          rectangles.push(rect);
        }
        row.set(key, rect);
        left = Math.min(left, start);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = y + 1;
      }
      previousRow = row;
    }
    if (!rectangles.length) throw new Error("没有识别到图形。请使用透明背景或明暗对比清晰的图片。");

    const edge = Math.max(right - left, bottom - top);
    const x = value => ((value - (left + right) / 2) / edge).toFixed(4);
    const y = value => ((value - (top + bottom) / 2) / edge).toFixed(4);
    const path = rectangles.map(rect => `M ${x(rect.left)} ${y(rect.top)} H ${x(rect.right)} V ${y(rect.bottom)} H ${x(rect.left)} Z`).join(" ");
    return compileCustomShape({ name, data: path });
  }

  // 由像素网格（columns × rows 的 0/1 数组）生成点形：相邻同宽的行会合并成一个矩形。
  function customShapeFromGrid(columns, rows, cells, name) {
    if (!Number.isInteger(columns) || !Number.isInteger(rows) || columns < 1 || rows < 1 || columns > 64 || rows > 64) {
      throw new Error("像素网格尺寸无效。");
    }
    if (!cells || cells.length !== columns * rows) throw new Error("像素数据与网格尺寸不一致。");

    const filled = (x, y) => (cells[y * columns + x] ? true : false);
    const rectangles = [];
    let previousRow = new Map();
    for (let y = 0; y < rows; y += 1) {
      const row = new Map();
      let x = 0;
      while (x < columns) {
        if (!filled(x, y)) { x += 1; continue; }
        const start = x;
        while (x < columns && filled(x, y)) x += 1;
        const key = `${start}:${x}`;
        let rect = previousRow.get(key);
        if (rect) rect.bottom = y + 1;
        else {
          rect = { left: start, right: x, top: y, bottom: y + 1 };
          rectangles.push(rect);
        }
        row.set(key, rect);
      }
      previousRow = row;
    }
    if (!rectangles.length) throw new Error("请先点亮至少一个方块。");

    // 和导入图片一致：按图形自身包围盒归一化，让任何大小的图形都撑满一个点。
    let left = columns, right = 0, top = rows, bottom = 0;
    for (const rect of rectangles) {
      left = Math.min(left, rect.left);
      right = Math.max(right, rect.right);
      top = Math.min(top, rect.top);
      bottom = Math.max(bottom, rect.bottom);
    }
    const edge = Math.max(right - left, bottom - top);
    const x = value => ((value - (left + right) / 2) / edge).toFixed(4);
    const y = value => ((value - (top + bottom) / 2) / edge).toFixed(4);
    const path = rectangles
      .map(rect => `M ${x(rect.left)} ${y(rect.top)} H ${x(rect.right)} V ${y(rect.bottom)} H ${x(rect.left)} Z`)
      .join(" ");
    const shape = compileCustomShape({ name, data: path });
    // 记住原始网格，保存预设后重新打开可以逐格还原，不必重新采样。
    shape.grid = { columns, rows, cells: Array.from(cells, value => (value ? 1 : 0)) };
    return shape;
  }

  function layoutFor(image, settings) {
    const naturalWidth = image.naturalWidth;
    const naturalHeight = image.naturalHeight;
    const longestEdge = Math.max(naturalWidth, naturalHeight);
    let width, height, columns, rows, pitch;

    if (settings.layout === "fixed") {
      ({ columns, rows } = settings);
      if (![columns, rows].every(value => Number.isInteger(value) && value >= 1 && value <= MAX_EDGE)) {
        throw new RangeError("行数和列数须为 1–4096 之间的整数。");
      }
      const longestGridEdge = Math.max(columns, rows);
      pitch = Math.min(Math.floor(MAX_EDGE / longestGridEdge), Math.max(DEFAULT_PITCH, Math.round(longestEdge / longestGridEdge)));
      width = columns * pitch;
      height = rows * pitch;
    } else {
      const scale = Math.min(MAX_EDGE, Math.max(MIN_PREVIEW_EDGE, longestEdge)) / longestEdge;
      width = Math.max(1, Math.round(naturalWidth * scale));
      height = Math.max(1, Math.round(naturalHeight * scale));
      pitch = settings.spacing ?? DEFAULT_PITCH;
      while (settings.fitSpacing && Math.ceil(width / pitch) * Math.ceil(height / pitch) > MAX_CELLS) pitch += 1;
      columns = Math.ceil(width / pitch);
      rows = Math.ceil(height / pitch);
    }

    if (columns * rows > MAX_CELLS) {
      throw new RangeError("网格超过 100,000 格，请调大点间距或减少行列数。");
    }

    return { width, height, columns, rows, pitch };
  }

  function rasterize(image, width, height) {
    const frame = document.createElement("canvas");
    frame.width = width;
    frame.height = height;
    const context = frame.getContext("2d", { willReadFrequently: true });
    const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const sourceWidth = Math.max(1, Math.round(image.naturalWidth * scale));
    const sourceHeight = Math.max(1, Math.round(image.naturalHeight * scale));
    const left = Math.round((width - sourceWidth) / 2);
    const top = Math.round((height - sourceHeight) / 2);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, left, top, sourceWidth, sourceHeight);
    return {
      width, height, left, top, right: left + sourceWidth, bottom: top + sourceHeight,
      data: context.getImageData(0, 0, width, height).data,
    };
  }

  function axisCells(length, count, pitch) {
    const firstCenter = (length - (count - 1) * pitch) / 2;
    return Array.from({ length: count }, (_, index) => {
      const center = firstCenter + index * pitch;
      return {
        center,
        start: index === 0 ? 0 : Math.round(center - pitch / 2),
        end: index === count - 1 ? length : Math.round(center + pitch / 2),
      };
    });
  }

  function sampleCells(frame, layout) {
    const { width, height, columns, rows, pitch } = layout;
    const xs = axisCells(width, columns, pitch);
    const ys = axisCells(height, rows, pitch);
    const cells = [];
    let hasTransparency = false;

    for (const y of ys) {
      const top = Math.max(y.start, frame.top);
      const bottom = Math.min(y.end, frame.bottom);
      for (const x of xs) {
        const left = Math.max(x.start, frame.left);
        const right = Math.min(x.end, frame.right);
        const pixels = (y.end - y.start) * (x.end - x.start);
        const sourcePixels = Math.max(0, bottom - top) * Math.max(0, right - left);
        let alphaSum = 0;
        let red = 0;
        let green = 0;
        let blue = 0;

        for (let row = top; row < bottom; row += 1) {
          let offset = (row * width + left) * 4;
          for (let column = left; column < right; column += 1, offset += 4) {
            const opacity = frame.data[offset + 3];
            alphaSum += opacity;
            red += frame.data[offset] * opacity;
            green += frame.data[offset + 1] * opacity;
            blue += frame.data[offset + 2] * opacity;
          }
        }

        if (alphaSum < sourcePixels * 255) hasTransparency = true;
        const rgb = alphaSum ? [red / alphaSum, green / alphaSum, blue / alphaSum] : null;
        const luminance = rgb ? (2126 * rgb[0] + 7152 * rgb[1] + 722 * rgb[2]) / 2_550_000 : 0;
        cells.push({
          x: x.center, y: y.center, left: x.start, top: y.start,
          width: x.end - x.start, height: y.end - y.start,
          alpha: alphaSum / (pixels * 255), coverage: sourcePixels / pixels, rgb, luminance,
        });
      }
    }

    return { cells, hasTransparency };
  }

  function fromHex(value) {
    return [1, 3, 5].map(start => Number.parseInt(value.slice(start, start + 2), 16));
  }

  function toHex(rgb, strength = 1) {
    return "#" + rgb.map(channel => Math.round(channel * strength).toString(16).padStart(2, "0")).join("").toUpperCase();
  }

  function clampTone(value) {
    return Math.min(1, Math.max(0, value));
  }

  function gradientFor(layout, settings) {
    const start = fromHex(settings.gradientStart);
    const end = fromHex(settings.gradientEnd);
    const radians = settings.gradientAngle * Math.PI / 180;
    const dx = Math.cos(radians);
    const dy = Math.sin(radians);
    const spanX = layout.pitch * (layout.columns - 1);
    const spanY = layout.pitch * (layout.rows - 1);
    const span = Math.abs(dx) * spanX + Math.abs(dy) * spanY;
    const radius = Math.hypot(spanX, spanY) / 2;
    return cell => {
      const x = cell.x - layout.width / 2;
      const y = cell.y - layout.height / 2;
      let blend;
      if (settings.gradientType === "radial") {
        blend = radius ? clampTone(Math.hypot(x, y) / radius) : 0;
      } else if (settings.gradientType === "angular") {
        // Fade back to the first color around the circle so the meeting edges have no seam.
        blend = x || y ? (1 - Math.cos(Math.atan2(y, x) - radians)) / 2 : 0.5;
      } else {
        blend = span > 1e-6 ? clampTone(0.5 + (dx * x + dy * y) / span) : 0.5;
      }
      return start.map((channel, index) => channel + (end[index] - channel) * blend);
    };
  }

  function rectangularMark(cell, pattern, strength, maxSize, direction) {
    const { left, top, width, height } = cell;
    if (pattern === "mosaic") return { x: left, y: top, width, height, opacity: strength };
    if (direction === "vertical") {
      const thickness = Math.min(maxSize, width) * strength;
      return { x: left + (width - thickness) / 2, y: top, width: thickness, height, opacity: 1 };
    }
    const thickness = Math.min(maxSize, height) * strength;
    return { x: left, y: top + (height - thickness) / 2, width, height: thickness, opacity: 1 };
  }

  function trailCopies(layout, trail) {
    if (!trail) return [];
    const radians = trail.angle * Math.PI / 180;
    const length = Math.max(1, Math.max(layout.width, layout.height) * trail.length / 100);
    const copies = new Map();
    for (let layer = 1; layer <= trail.layers; layer += 1) {
      const distance = length * layer / trail.layers;
      const x = Math.round(Math.cos(radians) * distance);
      const y = Math.round(Math.sin(radians) * distance);
      const key = `${x},${y}`;
      if ((!x && !y) || copies.has(key)) continue;
      const opacity = (1 - layer / (trail.layers + 1)) ** 1.5 * trail.opacity / 100;
      copies.set(key, { x, y, opacity });
    }
    return Array.from(copies.values()).reverse();
  }

  function sobel(channel, neighbors) {
    const [nw, n, ne, w, e, sw, s, se] = neighbors;
    const dx = channel[ne] + 2 * channel[e] + channel[se] - channel[nw] - 2 * channel[w] - channel[sw];
    const dy = channel[sw] + 2 * channel[s] + channel[se] - channel[nw] - 2 * channel[n] - channel[ne];
    return Math.hypot(dx, dy) / 4;
  }

  function detectEdges({ columns, rows }, cells) {
    const tone = cells.map(cell => cell.luminance * cell.alpha + (1 - cell.alpha));
    const opacity = cells.map(cell => cell.alpha);
    const edges = new Float32Array(cells.length);
    for (let y = 0; y < rows; y += 1) {
      const above = Math.max(0, y - 1) * columns;
      const row = y * columns;
      const below = Math.min(rows - 1, y + 1) * columns;
      for (let x = 0; x < columns; x += 1) {
        if (!opacity[row + x]) continue;
        const left = Math.max(0, x - 1);
        const right = Math.min(columns - 1, x + 1);
        const neighbors = [above + left, above + x, above + right, row + left, row + right, below + left, below + x, below + right];
        edges[row + x] = clampTone(Math.max(sobel(tone, neighbors), sobel(opacity, neighbors)));
      }
    }
    return edges;
  }

  function createScene(layout, samples, settings) {
    const rectangular = settings.pattern === "mosaic" || settings.pattern === "stripes";
    const useAlpha = settings.criterion === "alpha" || (settings.criterion === "auto" && samples.hasTransparency);
    const mono = fromHex(settings.monoColor);
    const dark = fromHex(settings.darkColor);
    const light = fromHex(settings.lightColor);
    const maxPointSize = Math.min(settings.pointSize, layout.width, layout.height);
    const threshold = settings.threshold / 100;
    const contrast = (settings.contrast ?? 100) / 100;
    const gradient = settings.colorMode === "gradient" ? gradientFor(layout, settings) : null;
    const edges = settings.mode === "edge" ? (samples.edges ??= detectEdges(layout, samples.cells)) : null;
    const cells = samples.cells.map((cell, index) => {
      let strength;
      if (settings.mode === "shade" || settings.mode === "dither") {
        const tone = clampTone((cell.luminance - 0.5) * contrast + 0.5);
        strength = cell.alpha * (settings.invert ? 1 - tone : tone);
        if (settings.mode === "dither") {
          const x = index % layout.columns;
          const y = Math.floor(index / layout.columns);
          const limit = (ditherOrder[y % 4][x % 4] + 0.5) / 16;
          strength = strength >= limit ? 1 : 0;
        }
      } else if (settings.mode === "edge") {
        const edge = cell.alpha * (settings.invert ? 1 - edges[index] : edges[index]);
        strength = edge >= threshold ? edge : 0;
      } else {
        const value = useAlpha
          ? (settings.invert ? cell.coverage - cell.alpha : cell.alpha)
          : cell.alpha * (settings.invert ? cell.luminance : 1 - cell.luminance);
        strength = value >= threshold ? 1 : 0;
      }

      let rgb = mono;
      if (settings.colorMode === "duo") rgb = cell.luminance < 0.5 ? dark : light;
      if (settings.colorMode === "source" && cell.rgb) rgb = cell.rgb;
      if (gradient) rgb = gradient(cell);
      const color = strength ? toHex(rgb) : null;
      const mark = rectangular && strength ? rectangularMark(cell, settings.pattern, strength, maxPointSize, settings.stripeDirection) : null;
      return { x: cell.x, y: cell.y, size: maxPointSize * Math.sqrt(strength), strength, rgb, color, mark };
    });

    const extension = settings.trail?.style === "light" ? settings.trail : null;
    const customShape = !rectangular && settings.shape === "custom" ? settings.customShape : null;
    return {
      ...layout, cells, shape: settings.shape, customShape, background: settings.background,
      trail: extension ? [] : trailCopies(layout, settings.trail),
      extension,
    };
  }

  function backgroundRect(image, width, height) {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const imageWidth = image.naturalWidth * scale;
    const imageHeight = image.naturalHeight * scale;
    return { x: (width - imageWidth) / 2, y: (height - imageHeight) / 2, width: imageWidth, height: imageHeight };
  }

  function sizeCanvas(canvas, width, height) {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  function drawBackground(context, { width, height, background }) {
    if (background.type === "solid") {
      context.fillStyle = background.color;
      context.fillRect(0, 0, width, height);
    } else if (background.type === "image" && background.image) {
      const image = background.image.element;
      const rect = backgroundRect(image, width, height);
      context.imageSmoothingQuality = "high";
      context.drawImage(image, rect.x, rect.y, rect.width, rect.height);
    }
  }

  function drawForeground(context, { cells, shape, customShape }) {
    const pointPath = customShape?.path ?? canvasPaths[shape];
    let previousColor;
    for (const cell of cells) {
      if (!cell.strength) continue;
      if (cell.color !== previousColor) {
        context.fillStyle = cell.color;
        previousColor = cell.color;
      }
      if (cell.mark) {
        const { x, y, width: markWidth, height: markHeight, opacity } = cell.mark;
        context.globalAlpha = opacity;
        context.fillRect(x, y, markWidth, markHeight);
      } else if (shape === "circle") {
        context.beginPath();
        context.arc(cell.x, cell.y, cell.size / 2, 0, Math.PI * 2);
        context.fill();
      } else {
        context.setTransform(cell.size, 0, 0, cell.size, cell.x, cell.y);
        context.fill(pointPath);
      }
    }
    context.globalAlpha = 1;
    context.resetTransform();
  }

  function laneSample(buffer, index, weights) {
    return buffer[index - 4] * weights[0] + buffer[index] * weights[1]
      + buffer[index + 4] * weights[2] + buffer[index + 8] * weights[3];
  }

  function extendForeground(source, output, width, height, settings) {
    const radians = settings.angle * Math.PI / 180;
    const dx = Math.cos(radians);
    const dy = Math.sin(radians);
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const along = horizontal ? dx : dy;
    const cross = (horizontal ? dy : dx) / Math.abs(along);
    const steps = horizontal ? width : height;
    const lanes = horizontal ? height : width;
    const stepStride = horizontal ? 4 : width * 4;
    const laneStride = horizontal ? width * 4 : 4;
    const direction = Math.sign(along);
    const laneOffset = Math.floor(-cross);
    const fraction = -cross - laneOffset;
    const ahead = Math.round(cross);
    const spread = (settings.spread ?? 30) / 100 * .19;
    const center = 1 - 2 * spread;
    const weights = [spread * (1 - fraction), center * (1 - fraction) + spread * fraction,
      center * fraction + spread * (1 - fraction), spread * fraction];
    const length = Math.max(1, Math.max(width, height) * settings.length / 100 * Math.abs(along));
    const decay = Math.exp(-3.3 / length);
    const opacity = settings.opacity / 100;
    const tinted = settings.palette === "film";
    let previous = new Float32Array((lanes + 6) * 4);
    let current = new Float32Array(previous.length);

    // Move the actual colors carried by the foreground edges along the chosen direction.
    for (let step = 0; step < steps; step += 1) {
      const position = direction > 0 ? step : steps - 1 - step;
      for (let lane = 0; lane < lanes; lane += 1) {
        const pixel = position * stepStride + lane * laneStride;
        const alpha = source[pixel + 3] / 255;
        const memory = (lane + 3) * 4;
        const lookup = memory + laneOffset * 4;
        const travelled = laneSample(previous, lookup, weights) * decay;
        const nextLane = lane + ahead;
        const next = pixel + direction * stepStride + ahead * laneStride;
        const hasNext = step < steps - 1 && nextLane >= 0 && nextLane < lanes;
        const nextAlpha = hasNext ? source[next + 3] / 255 : alpha;
        const difference = hasNext && nextAlpha && alpha ? Math.max(Math.abs(source[pixel] - source[next]),
          Math.abs(source[pixel + 1] - source[next + 1]), Math.abs(source[pixel + 2] - source[next + 2])) / 255 : 0;
        const edge = Math.max(0, alpha - nextAlpha, difference * Math.min(alpha, nextAlpha));

        let red = 0;
        let green = 0;
        let blue = 0;
        if (travelled > .012) {
          red = laneSample(previous, lookup + 1, weights) * decay;
          green = laneSample(previous, lookup + 2, weights) * decay;
          blue = laneSample(previous, lookup + 3, weights) * decay;
          const warm = red > 1.08 * blue;
          output[pixel] = tinted ? .78 * red / travelled + .22 * (warm ? 255 : 89) : red / travelled;
          output[pixel + 1] = tinted ? .78 * green / travelled + .22 * (warm ? 147 : 196) : green / travelled;
          output[pixel + 2] = tinted ? .78 * blue / travelled + .22 * (warm ? 85 : 236) : blue / travelled;
          output[pixel + 3] = 255 * opacity * travelled ** 1.1 * (1 - .58 * alpha);
        }

        if (edge >= travelled && edge > .012) {
          current[memory] = edge;
          current[memory + 1] = source[pixel] * edge;
          current[memory + 2] = source[pixel + 1] * edge;
          current[memory + 3] = source[pixel + 2] * edge;
        } else {
          current[memory] = travelled > .012 ? travelled : 0;
          current[memory + 1] = red;
          current[memory + 2] = green;
          current[memory + 3] = blue;
        }
      }
      [previous, current] = [current, previous];
    }
  }

  function drawExtension(target, foreground, width, height, settings) {
    let extension = extensionLayers.get(target);
    if (!extension) {
      extension = document.createElement("canvas");
      extensionLayers.set(target, extension);
    }
    const scale = Math.min(1, MAX_EXTENSION_EDGE / Math.max(width, height));
    const workWidth = Math.max(1, Math.round(width * scale));
    const workHeight = Math.max(1, Math.round(height * scale));
    sizeCanvas(extension, workWidth, workHeight);
    const context = extension.getContext("2d", { willReadFrequently: true });
    context.clearRect(0, 0, workWidth, workHeight);
    context.imageSmoothingQuality = "high";
    context.drawImage(foreground, 0, 0, workWidth, workHeight);
    const source = context.getImageData(0, 0, workWidth, workHeight);
    const result = context.createImageData(workWidth, workHeight);
    extendForeground(source.data, result.data, workWidth, workHeight, settings);
    context.putImageData(result, 0, 0);
    return extension;
  }

  function draw(canvas, scene) {
    const { width, height, trail, extension } = scene;
    sizeCanvas(canvas, width, height);
    const context = canvas.getContext("2d");
    context.clearRect(0, 0, width, height);
    drawBackground(context, scene);

    if (!extension) extensionLayers.delete(canvas);
    if (!trail.length && !extension) {
      foregroundLayers.delete(canvas);
      drawForeground(context, scene);
      return;
    }

    let foreground = foregroundLayers.get(canvas);
    if (!foreground) {
      foreground = document.createElement("canvas");
      foregroundLayers.set(canvas, foreground);
    }
    sizeCanvas(foreground, width, height);
    const layerContext = foreground.getContext("2d");
    layerContext.clearRect(0, 0, width, height);
    drawForeground(layerContext, scene);
    if (extension) {
      context.drawImage(foreground, 0, 0);
      const layer = drawExtension(canvas, foreground, width, height, extension);
      context.imageSmoothingQuality = "high";
      context.drawImage(layer, 0, 0, width, height);
      return;
    }
    for (const { x, y, opacity } of trail) {
      context.globalAlpha = opacity;
      context.drawImage(foreground, x, y);
    }
    context.globalAlpha = 1;
    context.drawImage(foreground, 0, 0);
  }

  function extensionImage(canvas) {
    return extensionLayers.get(canvas)?.toDataURL("image/png") ?? null;
  }

  function svg(scene, backgroundUrl, extensionUrl) {
    const { width, height, cells, shape, customShape, background, trail } = scene;
    const tags = [`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" overflow="hidden">`];
    if (background.type === "solid") {
      tags.push(`<rect width="${width}" height="${height}" fill="${background.color}"/>`);
    } else if (background.type === "image" && background.image) {
      const rect = backgroundRect(background.image.element, width, height);
      tags.push(`<image x="${rect.x}" y="${rect.y}" width="${rect.width}" height="${rect.height}" href="${backgroundUrl}"/>`);
    }

    if (customShape) tags.push(`<defs><path id="matrix-custom-shape" d="${customShape.data}"/></defs>`);
    if (trail.length) {
      tags.push(`<defs><clipPath id="artwork-bounds"><rect width="${width}" height="${height}"/></clipPath></defs>`);
      for (const { x, y, opacity } of trail) {
        tags.push(`<use href="#matrix-artwork" x="${x}" y="${y}" opacity="${opacity}"/>`);
      }
      tags.push('<g id="matrix-artwork" clip-path="url(#artwork-bounds)">');
    }

    for (const { x, y, size, color, mark, strength } of cells) {
      if (!strength) continue;
      if (mark) {
        const opacity = mark.opacity < 1 ? ` fill-opacity="${mark.opacity}"` : "";
        tags.push(`<rect x="${mark.x}" y="${mark.y}" width="${mark.width}" height="${mark.height}" fill="${color}"${opacity}/>`);
      } else if (shape === "circle") {
        tags.push(`<circle cx="${x}" cy="${y}" r="${size / 2}" fill="${color}"/>`);
      } else if (customShape) {
        tags.push(`<use href="#matrix-custom-shape" transform="translate(${x} ${y}) scale(${size})" fill="${color}"/>`);
      } else {
        tags.push(`<path d="${paths[shape]}" transform="translate(${x} ${y}) scale(${size})" fill="${color}"/>`);
      }
    }
    if (trail.length) tags.push("</g>");
    if (extensionUrl) {
      tags.push(`<image width="${width}" height="${height}" preserveAspectRatio="none" href="${extensionUrl}"/>`);
    }
    tags.push("</svg>");
    return tags.join("\n");
  }

  function csv(scene, type) {
    const lines = [];
    for (let index = 0; index < scene.cells.length; index += scene.columns) {
      const row = scene.cells.slice(index, index + scene.columns);
      const fields = row.map(({ strength, rgb }) => {
        if (type === "rgb") return toHex(rgb, strength);
        if (type === "gray") return Math.round(strength * 255);
        return strength >= 0.5 ? 1 : 0;
      });
      lines.push(fields.join(","));
    }
    return lines.join("\r\n");
  }

  return { layoutFor, rasterize, sampleCells, compileCustomShape, customShapeFromImage, customShapeFromGrid, createScene, draw, extensionImage, svg, csv };
})();
