// dot-matrix.js 纯逻辑单元测试（零依赖，直接 node 运行）
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadLibrary() {
  const source = fs.readFileSync(path.join(__dirname, "..", "dot-matrix.js"), "utf8");
  const sandbox = {
    Path2D: class Path2DStub {
      constructor(data) { this.data = data; }
    },
    document: {
      createElement() { throw new Error("单元测试环境没有 DOM"); },
    },
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(source + "\n;globalThis.DotMatrix = DotMatrix;", sandbox, { filename: "dot-matrix.js" });
  return sandbox.DotMatrix;
}

const DotMatrix = loadLibrary();
const image = (width, height) => ({ naturalWidth: width, naturalHeight: height });
const results = [];

function test(name, run) {
  try {
    run();
    results.push({ name, ok: true });
  } catch (error) {
    results.push({ name, ok: false, error });
  }
}

// ---------- layoutFor ----------

test("自由间距：超长边限制在 4096", () => {
  const layout = DotMatrix.layoutFor(image(8000, 4000), { layout: "free", spacing: 14 });
  assert.equal(layout.width, 4096);
  assert.equal(layout.height, 2048);
  assert.equal(layout.pitch, 14);
  assert.equal(layout.columns, Math.ceil(4096 / 14));
  assert.equal(layout.rows, Math.ceil(2048 / 14));
});

test("自由间距：小图放大到最短边 256", () => {
  const layout = DotMatrix.layoutFor(image(100, 50), { layout: "free", spacing: 14 });
  assert.equal(layout.width, 256);
  assert.equal(layout.height, 128);
  assert.equal(layout.columns, Math.ceil(256 / 14));
  assert.equal(layout.rows, Math.ceil(128 / 14));
});

test("固定网格：按行列与图片长边推导间距", () => {
  const layout = DotMatrix.layoutFor(image(1000, 500), { layout: "fixed", columns: 10, rows: 5 });
  assert.equal(layout.pitch, 100);
  assert.equal(layout.width, 1000);
  assert.equal(layout.height, 500);
  assert.equal(layout.columns, 10);
  assert.equal(layout.rows, 5);
});

test("固定网格：非法行列抛 RangeError", () => {
  assert.throws(
    () => DotMatrix.layoutFor(image(1000, 500), { layout: "fixed", columns: 0, rows: 5 }),
    (error) => error.name === "RangeError" && /行数和列数/.test(error.message),
  );
  assert.throws(
    () => DotMatrix.layoutFor(image(1000, 500), { layout: "fixed", columns: 10, rows: 4097 }),
    (error) => error.name === "RangeError",
  );
});

test("网格超过 100000 格时抛 RangeError", () => {
  assert.throws(
    () => DotMatrix.layoutFor(image(4096, 4096), { layout: "free", spacing: 1 }),
    (error) => error.name === "RangeError" && /100,000/.test(error.message),
  );
});

test("开启 fitSpacing 时自动加大间距直到落在 100000 格内", () => {
  const layout = DotMatrix.layoutFor(image(4096, 4096), { layout: "free", spacing: 1, fitSpacing: true });
  assert.ok(layout.pitch > 1, "间距应被自动调大");
  assert.ok(layout.columns * layout.rows <= 100000, "格数应不超过上限");
  assert.equal(layout.pitch, 13);
});

// ---------- compileCustomShape ----------

test("自定义图形：合法路径可编译", () => {
  const shape = DotMatrix.compileCustomShape({ name: "方形", data: "M 0 0 H 1 V 1 Z" });
  assert.equal(shape.name, "方形");
  assert.equal(shape.data, "M 0 0 H 1 V 1 Z");
  assert.ok(shape.path, "应生成 Path2D");
});

test("自定义图形：非法路径被拒绝", () => {
  assert.throws(() => DotMatrix.compileCustomShape({ name: "坏", data: "circle" }), /无法读取自定义图形/);
  assert.throws(() => DotMatrix.compileCustomShape(null), /无法读取自定义图形/);
});

// ---------- svg ----------

function circleScene() {
  return {
    width: 40,
    height: 20,
    columns: 2,
    cells: [
      { x: 5, y: 5, size: 4, color: "#FF0000", strength: 1 },
      { x: 15, y: 5, size: 4, color: "#00FF00", strength: 0 },
    ],
    shape: "circle",
    customShape: null,
    background: { type: "solid", color: "#000000" },
    trail: [],
  };
}

test("SVG：输出画布尺寸、背景与点阵", () => {
  const output = DotMatrix.svg(circleScene(), null, null);
  assert.ok(output.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"'), "根标签应带尺寸");
  assert.ok(output.includes('<rect width="40" height="20" fill="#000000"/>'), "应包含纯色背景");
  assert.ok(output.includes('<circle cx="5" cy="5" r="2" fill="#FF0000"/>'), "应包含第一颗圆点");
  assert.ok(output.endsWith("</svg>"), "应以闭合标签结尾");
  assert.equal(output.split("<circle").length - 1, 1, "强度为 0 的格子不应输出");
});

test("SVG：方形点形走 path", () => {
  const scene = circleScene();
  scene.shape = "square";
  const output = DotMatrix.svg(scene, null, null);
  assert.ok(output.includes('<path d="M -.5 -.5 H .5 V .5 H -.5 Z"'), "应使用方形路径");
});

test("SVG：自定义点形带 defs 定义", () => {
  const scene = circleScene();
  scene.shape = "custom";
  scene.customShape = { data: "M 0 0 H 1 V 1 Z" };
  const output = DotMatrix.svg(scene, null, null);
  assert.ok(output.includes('<defs><path id="matrix-custom-shape" d="M 0 0 H 1 V 1 Z"/></defs>'));
  assert.ok(output.includes('<use href="#matrix-custom-shape" transform="translate(5 5) scale(4)"'));
});

test("SVG：拖尾时包一层裁剪分组", () => {
  const scene = circleScene();
  scene.trail = [{ x: 3, y: 4, opacity: 0.5 }];
  const output = DotMatrix.svg(scene, null, null);
  assert.ok(output.includes('<clipPath id="artwork-bounds">'), "应定义裁剪区域");
  assert.ok(output.includes('<use href="#matrix-artwork" x="3" y="4" opacity="0.5"/>'), "应输出拖尾层");
  assert.ok(output.includes('<g id="matrix-artwork"'), "应包一层分组");
});

// ---------- csv ----------

function csvScene() {
  return {
    columns: 2,
    cells: [
      { strength: 0.9, rgb: [255, 0, 0] },
      { strength: 0.2, rgb: [0, 255, 0] },
      { strength: 0.5, rgb: [0, 0, 255] },
      { strength: 1, rgb: [255, 255, 255] },
    ],
  };
}

test("CSV：开关模式按 0.5 阈值二值化", () => {
  assert.equal(DotMatrix.csv(csvScene(), "switch"), "1,0\r\n1,1");
});

test("CSV：灰度模式输出 0–255", () => {
  assert.equal(DotMatrix.csv(csvScene(), "gray"), "230,51\r\n128,255");
});

test("CSV：RGB 模式按强度缩放并输出大写十六进制", () => {
  assert.equal(DotMatrix.csv(csvScene(), "rgb"), "#E60000,#003300\r\n#000080,#FFFFFF");
});

test("CSV：行数等于格子数除以列数", () => {
  const scene = circleScene();
  scene.cells = new Array(6).fill(null).map((_, index) => ({ strength: index / 5, rgb: [0, 0, 0] }));
  scene.columns = 3;
  const rows = DotMatrix.csv(scene, "gray").split("\r\n");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].split(",").length, 3);
});

// ---------- 汇总 ----------

let failed = 0;
for (const result of results) {
  if (result.ok) {
    console.log(`  PASS  ${result.name}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${result.name}`);
    console.log(`        ${result.error && result.error.message}`);
  }
}
console.log("");
console.log(`${results.length - failed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
