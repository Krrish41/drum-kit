// Draws the kit with WebGL. What has landed goes into a picture of its own and stays there.

import { FADE, GRAIN, KIT, POINT, WHOLE } from "./shaders.js";

const FIELDS = 8;
const MOST_POINTS = 40000;

// Some browsers draw WebGL on the processor if there is no graphics card. The drums would stutter.
function drawsOnProcessor(gl) {
  const names = gl.getExtension("WEBGL_debug_renderer_info");
  const name = gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(name);
}

export function createPicture(canvas, colors) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
  if (!gl || drawsOnProcessor(gl)) throw new Error("no WebGL with a graphics card");

  const kit = createProgram(gl, WHOLE, KIT);
  const points = createProgram(gl, POINT, GRAIN);
  const fade = createProgram(gl, WHOLE, FADE);
  const empty = gl.createVertexArray();
  const data = new Float32Array(MOST_POINTS * FIELDS);
  const buffer = gl.createBuffer();
  const list = gl.createVertexArray();
  gl.bindVertexArray(list);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  for (const place of [0, 1]) {
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, 4, gl.FLOAT, false, FIELDS * 4, place * 16);
  }
  gl.enable(gl.BLEND);

  let size = [1, 1];
  let ratio = 1;
  let stains = createStains(1, 1);

  function createStains(width, height) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    for (const way of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, way, gl.LINEAR);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { texture, frame, width, height };
  }

  // The stains stay when the window changes, only stretched.
  function resize(width, height, pixelRatio) {
    size = [width, height];
    ratio = pixelRatio;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const old = stains;
    stains = createStains(canvas.width, canvas.height);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, old.frame);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, stains.frame);
    gl.blitFramebuffer(0, 0, old.width, old.height, 0, 0, stains.width, stains.height, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    gl.deleteFramebuffer(old.frame);
    gl.deleteTexture(old.texture);
  }

  // Runs for every grain in every picture, so it creates no objects.
  function write(things, scale, alpha) {
    const count = Math.min(things.length, MOST_POINTS);
    for (let i = 0; i < count; i += 1) {
      const at = i * FIELDS;
      const thing = things[i];
      const color = colors[thing.drum];
      const light = 0.78 + thing.shade * 0.42;
      data[at] = thing.x;
      data[at + 1] = thing.y;
      data[at + 2] = thing.z ?? 0;
      const extra = thing.shade > 0.86 ? 0.12 : 0;
      data[at + 3] = thing.size * scale;
      data[at + 4] = Math.min(1, color[0] * light + extra);
      data[at + 5] = Math.min(1, color[1] * light + extra);
      data[at + 6] = Math.min(1, color[2] * light + extra);
      data[at + 7] = alpha ?? thing.alpha;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * FIELDS);
    return count;
  }

  function drawPoints(count, target, { shadow = 0, soft = 0 } = {}) {
    if (!count) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.frame ?? null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(list);
    points.use({ uSize: size, uRatio: ratio, uShadow: shadow, uSoft: soft, uUp: -1 });
    gl.drawArrays(gl.POINTS, 0, count);
  }

  function stain(landed) {
    drawPoints(write(landed, 2.3, 0.88), stains);
  }

  function draw({ drums, line, hits, grains, dust, clouds, grainSize }) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.blendFunc(gl.ONE, gl.ZERO);
    gl.bindVertexArray(empty);
    gl.bindTexture(gl.TEXTURE_2D, stains.texture);
    kit.use({ uSize: size, uRatio: ratio, uLine: line, uDrums: drums, uColors: colors.flatMap((color) => [...color, 1]), uHits: hits, uStains: 0 });
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    for (const [things, scale] of [[grains, grainSize], [dust, 2.6]]) {
      const count = write(things, scale, 1);
      drawPoints(count, null, { shadow: 1 });
      drawPoints(count, null);
    }
    drawPoints(write(clouds, 1), null, { soft: 1 });
  }

  // Takes a part of the stains away, a few times in a row they are gone.
  function wipe(isLast) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, stains.frame);
    gl.viewport(0, 0, stains.width, stains.height);
    if (isLast) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }
    gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(empty);
    fade.use({});
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Reading a pixel waits until the picture is finished. The first one also prepares everything.
  function isTooSlow(view) {
    const pixel = new Uint8Array(4);
    const times = [0, 1, 2, 3].map(() => {
      const start = performance.now();
      draw(view);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return performance.now() - start;
    });
    return Math.min(...times.slice(1)) >= 80;
  }

  return { resize, stain, draw, wipe, isTooSlow };
}

function createProgram(gl, vertex, fragment) {
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error([gl.getProgramInfoLog(program), ...gl.getAttachedShaders(program).map((shader) => gl.getShaderInfoLog(shader))].join(" "));
  }
  const uniforms = new Map();
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i += 1) {
    const { name, type } = gl.getActiveUniform(program, i);
    uniforms.set(name.replace("[0]", ""), { at: gl.getUniformLocation(program, name), type });
  }
  const setters = { [gl.FLOAT]: "uniform1f", [gl.FLOAT_VEC2]: "uniform2fv", [gl.FLOAT_VEC4]: "uniform4fv", [gl.SAMPLER_2D]: "uniform1i" };
  return {
    use(values) {
      gl.useProgram(program);
      for (const [name, value] of Object.entries(values)) {
        const uniform = uniforms.get(name);
        if (uniform) gl[setters[uniform.type]](uniform.at, value);
      }
    },
  };
}
