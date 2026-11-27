document.addEventListener("DOMContentLoaded", () => {
  const root = document.documentElement;
  const byId = id => document.getElementById(id);
  const theme = root.dataset.visual;
  if (!theme) return;

  const looks = {
    signal: { floor:"#172127", guide:"#4b5b61", ink:"#ffca69", tip:"#ffe29b", ghost:null },
    violet: { floor:"#1c1329", guide:"#674887", ink:"#aa83e9", tip:"#ffd0ed", ghost:"#8578cf" },
    print: { floor:"#f5e4d0", guide:"#bb8c73", ink:"#912d21", tip:"#ce4430", ghost:"#d07c59" },
  };
  const look = looks[theme];
  const tau = Math.PI * 2;

  function surface(width,height) {
    const layer = document.createElement("canvas");
    layer.width = width;
    layer.height = height;
    return layer;
  }

  function drawSource(width,height) {
    const canvas = surface(width,height);
    const context = canvas.getContext("2d",{willReadFrequently:true});
    const scale = Math.min(width * 0.335,height * 0.30);
    const stacks = 90;
    const slices = 128;
    const mesh = [];
    const faces = [];

    // Project a fluted shell with a slight tilt so the same contour reads in each ink treatment.
    for (let row=0; row<=stacks; row++) {
      const v = row / stacks * Math.PI;
      const vertices = [];
      for (let col=0; col<=slices; col++) {
        const u = col / slices * tau;
        const profile = Math.sin(v) ** 0.82;
        const folds = 0.13 * Math.cos(9 * u + v * 3.9) + 0.035 * Math.cos(18 * u + v * 7.8);
        const radius = profile * (1.02 + folds);
        const x = radius * Math.cos(u) + 0.15 * Math.cos(v);
        const z = radius * Math.sin(u);
        const y = 1.13 * Math.cos(v);
        const inclinedY = y * 0.88 - z * 0.48;
        const depth = y * 0.48 + z * 0.88;
        const perspective = 1 + depth * 0.085;
        vertices.push({
          x:width / 2 + scale * (x * .87 + inclinedY * .49) * perspective,
          y:height / 2 + scale * (-x * .49 + inclinedY * .87) * perspective,
          depth,
        });
      }
      mesh.push(vertices);
    }
    for (let row=0; row<stacks; row++) {
      const v = (row + 0.5) / stacks * Math.PI;
      for (let col=0; col<slices; col++) {
        const u = (col + 0.5) / slices * tau;
        const points = [mesh[row][col],mesh[row][col+1],mesh[row+1][col+1],mesh[row+1][col]];
        const depth = points.reduce((sum,p) => sum + p.depth,0) * .25;
        const fold = Math.sin(9 * u + v * 3.9);
        const light = Math.max(0,0.52 + 0.24 * Math.cos(u + 1.3) + 0.23 * Math.cos(v + 0.25) + 0.26 * fold);
        const glow = 25 * Math.max(0,Math.sin(u + 0.7)) ** 6;
        const value = Math.min(255,Math.round(19 + 221 * light + glow));
        const color = "rgb(" + [Math.min(255,value + 10),value,Math.max(0,value - 10)].join(",") + ")";
        faces.push({points,depth,color});
      }
    }
    faces.sort((a,b) => a.depth - b.depth);
    context.lineWidth = 0.75;
    for (const {points,color} of faces) {
      context.beginPath();
      context.moveTo(points[0].x,points[0].y);
      for (const p of points.slice(1)) context.lineTo(p.x,p.y);
      context.closePath();
      context.fillStyle = context.strokeStyle = color;
      context.fill();
      context.stroke();
    }
    return canvas;
  }

  const settings = {
    mode:"shade", pattern:"dots", shape:"circle", colorMode:"gradient", gradientType:"linear",
    gradientStart:look.ink, gradientEnd:look.tip, gradientAngle:70,
    monoColor:look.ink, darkColor:look.ink, lightColor:look.tip, contrast:100,
    background:{type:"transparent"},
  };

  function renderPattern(destination,source,pitch,overrides={}) {
    const {width,height} = source;
    const layout = {width,height,pitch,columns:Math.ceil(width / pitch),rows:Math.ceil(height / pitch)};
    const data = source.getContext("2d").getImageData(0,0,width,height).data;
    const samples = DotMatrix.sampleCells({left:0,top:0,right:width,bottom:height,data},layout);
    DotMatrix.draw(destination,DotMatrix.createScene(layout,samples,{...settings,pointSize:pitch * .88,...overrides}));
    return layout;
  }

  function artwork(target,source,pitch,full=false) {
    const {width,height} = source;
    const layer = surface(width,height);
    const layout = renderPattern(layer,source,pitch);
    const ink = target.getContext("2d");
    ink.fillStyle = look.floor;
    ink.fillRect(0,0,width,height);
    if (!full) {
      ink.lineWidth = 1;
      ink.strokeStyle = look.guide;
      const inset = 22;
      const marker = 13;
      for (const [x,y,sx,sy] of [[inset,inset,1,1],[width-inset,inset,-1,1],[inset,height-inset,1,-1],[width-inset,height-inset,-1,-1]]) {
        ink.beginPath();
        ink.moveTo(x + sx * marker,y);
        ink.lineTo(x,y);
        ink.lineTo(x,y + sy * marker);
        ink.stroke();
      }
      ink.globalAlpha = theme === "signal" ? .56 : .33;
      if (theme === "signal") {
        for (let y=84;y<height-65;y+=43) {
          ink.beginPath();
          ink.moveTo(inset + 10,y);
          ink.lineTo(width - inset - 10,y);
          ink.stroke();
        }
      } else if (theme === "violet") {
        ink.setLineDash([3,6]);
        ink.beginPath();
        ink.ellipse(width * .5,height * .5,width * .40,height * .22,-.65,0,tau);
        ink.stroke();
        ink.setLineDash([]);
      } else {
        ink.beginPath();
        ink.moveTo(width / 2,29);
        ink.lineTo(width / 2,height - 29);
        ink.stroke();
      }
      ink.globalAlpha = 1;
    }
    if (look.ghost && !full) {
      const echo = surface(width,height);
      const ghost = echo.getContext("2d");
      ghost.drawImage(layer,0,0);
      ghost.globalCompositeOperation = "source-in";
      ghost.fillStyle = look.ghost;
      ghost.fillRect(0,0,width,height);
      ink.globalAlpha = theme === "print" ? .51 : .26;
      ink.drawImage(echo,theme === "print" ? 3 : -9,theme === "print" ? 2 : 12);
      ink.globalAlpha = 1;
    }
    ink.drawImage(layer,0,0);
    return layout;
  }

  const art = byId("empty-art");
  const study = drawSource(art.width,art.height);
  artwork(art,study,5);
  const tileSource = surface(192,64);
  tileSource.getContext("2d").drawImage(study,0,64,450,450,34,-28,124,124);
  const presetLooks = [
    ["halftone",3,{colorMode:"mono",monoColor:"#f2f0e6",background:{type:"solid",color:"#17191b"}}],
    ["newsprint",3,{mode:"dither",invert:true,colorMode:"mono",monoColor:"#362923",background:{type:"solid",color:"#f1e4ce"}}],
    ["etch",3,{mode:"edge",shape:"diamond",threshold:8,colorMode:"duo",darkColor:"#fb916d",lightColor:"#b1eee2",background:{type:"solid",color:"#231c27"}}],
    ["color",4,{shape:"square",gradientStart:"#c2696c",gradientEnd:"#719c9e",background:{type:"solid",color:"#212d35"}}],
    ["gradientLines",4,{pattern:"stripes",stripeDirection:"horizontal",gradientStart:"#afa3e2",gradientEnd:"#f38265",background:{type:"solid",color:"#252331"}}],
    ["mosaic",8,{pattern:"mosaic",mode:"outline",criterion:"alpha",threshold:50,gradientStart:"#526c82",gradientEnd:"#e69b6b",background:{type:"solid",color:"#282a30"}}],
  ];
  for (const [name,pitch,styles] of presetLooks) {
    const tile = surface(192,64);
    renderPattern(tile,tileSource,pitch,styles);
    const swatch = byId("preset-options").querySelector('[data-value="' + name + '"] .preset-swatch');
    swatch.style.backgroundImage = 'url("' + tile.toDataURL() + '")';
    swatch.style.backgroundSize = "cover";
    swatch.style.backgroundPosition = "center";
  }

  if (root.dataset.screen !== "adjust") return;
  byId("tab-adjust").click();
  byId("mode-options").querySelector('[data-value="shade"]').click();
  byId("color-options").querySelector('[data-value="gradient"]').click();
  for(const [id,value] of [["spacing",8],["point-size",7],["gradient-start",look.ink],["gradient-end",look.tip],["gradient-angle",70],["background-color",look.floor]]) {
    const input = byId(id);
    input.value = value;
    input.dispatchEvent(new Event("input",{bubbles:true}));
  }
  byId("empty-state").hidden = true;
  byId("preview-surface").hidden = false;
  byId("preview-frame").hidden = false;
  byId("replace-image").hidden = false;
  byId("filename").textContent = "折面样品.png";
  for (const view of byId("view-options").querySelectorAll("button")) view.disabled = false;
  const canvas = byId("matrix-canvas");
  canvas.hidden = false;
  canvas.width = 720;
  canvas.height = 544;
  const source = drawSource(canvas.width,canvas.height);
  const {columns,rows} = artwork(canvas,source,8,true);
  byId("image-size").textContent = "原图 720 × 544 px";
  byId("grid-size").textContent = columns + " 列 × " + rows + " 行";
  const viewport = byId("preview-surface");
  const frame = byId("preview-frame");
  const scale = Math.min(viewport.clientWidth / canvas.width,viewport.clientHeight / canvas.height);
  frame.style.width = canvas.width * scale + "px";
  frame.style.height = canvas.height * scale + "px";
});
