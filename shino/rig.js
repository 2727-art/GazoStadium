// 鏡 志乃 v08 の一体専用。公式のWeb用Coreが準備済みの場合だけ使う。
// ArtMesh の変形・不透明度・描画順は Core に任せ、室内の背景はDOM側で合成する。
const vertex = `
  attribute vec2 position;
  attribute vec2 uv;
  uniform vec2 scale;
  uniform vec2 origin;
  varying vec2 tex;
  void main() {
    gl_Position = vec4(origin + position * scale, 0., 1.);
    tex = vec2(uv.x, 1. - uv.y);
  }`;

const fragment = `
  precision highp float;
  varying vec2 tex;
  uniform sampler2D atlas;
  uniform sampler2D clip;
  uniform vec2 pixel;
  uniform float clipMode;
  uniform float opacity;
  uniform vec3 multiply;
  uniform vec3 screenColor;
  void main() {
    vec4 color = texture2D(atlas, tex);
    color.rgb *= multiply;
    color.rgb += (color.a - color.rgb) * screenColor;
    float weight = opacity;
    if (clipMode != 0.) {
      float a = texture2D(clip, gl_FragCoord.xy * pixel).a;
      weight *= clipMode > 0. ? a : 1. - a;
    }
    gl_FragColor = color * weight;
  }`;

async function asset(file, signal) {
  const response = await fetch(new URL('assets/rig/' + file, import.meta.url), { signal, redirect: 'error' });
  if (!response.ok) throw Error('RIG_ASSET');
  return response;
}

export async function createRig(canvas, signal) {
  const core = window.Live2DCubismCore;
  if (!core?.Moc || !core.Model) throw Error('RIG_CORE');
  const [bytes, png] = await Promise.all([
    asset('Shino_IdleRig.moc3', signal).then((res) => res.arrayBuffer()),
    asset('texture_00.png', signal).then((res) => res.blob()),
  ]);
  signal?.throwIfAborted();
  const bitmap = await createImageBitmap(png, { premultiplyAlpha: 'premultiply' });
  const cleanup = [];
  function dispose() {
    signal?.removeEventListener('abort', dispose);
    while (cleanup.length) cleanup.pop()();
  }
  try {
    signal?.throwIfAborted();
    const moc = core.Moc.fromArrayBuffer(bytes);
    if (!moc) throw Error('RIG_MOC');
    cleanup.push(() => moc._release());
    const model = core.Model.fromMoc(moc);
    if (!model) throw Error('RIG_MODEL');
    cleanup.push(() => model.release());

    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, depth: false, stencil: false });
    if (!gl) throw Error('RIG_WEBGL');
    const render = renderer(gl, model, bitmap, core, cleanup);
    const p = model.parameters;
    const names = [...p.ids];
    function draw(params = {}) {
      if (!cleanup.length || gl.isContextLost()) throw Error('RIG_LOST');
      for (let i = 0; i < names.length; i++) {
        const value = params[names[i]];
        p.values[i] = Number.isFinite(value)
          ? Math.max(p.minimumValues[i], Math.min(p.maximumValues[i], value))
          : p.defaultValues[i];
      }
      model.update();
      render();
      model.drawables.resetDynamicFlags();
    }
    draw();
    if (gl.getError() !== gl.NO_ERROR) throw Error('RIG_FRAME');
    signal?.addEventListener('abort', dispose, { once: true });
    return { draw, dispose };
  } catch (e) {
    dispose();
    throw e;
  } finally {
    bitmap.close();
  }
}

function renderer(gl, model, image, core, cleanup) {
  function resource(kind, ...args) {
    const value = gl['create' + kind](...args);
    if (!value) throw Error('RIG_' + kind.toUpperCase());
    cleanup.push(() => gl['delete' + kind](value));
    return value;
  }
  const program = resource('Program');
  for (const [type, code] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = resource('Shader', type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('RIG_SHADER');
  gl.useProgram(program);
  cleanup.push(() => gl.useProgram(null));
  const uniform = (name) => gl.getUniformLocation(program, name);
  const opacity = uniform('opacity'),
    clipMode = uniform('clipMode');
  const multiply = uniform('multiply'),
    screen = uniform('screenColor');
  const position = gl.getAttribLocation(program, 'position'),
    uv = gl.getAttribLocation(program, 'uv');
  gl.enableVertexAttribArray(position);
  gl.enableVertexAttribArray(uv);
  gl.uniform1i(uniform('atlas'), 0);
  gl.uniform1i(uniform('clip'), 1);
  const meta = model.canvasinfo;
  const { CanvasWidth: w, CanvasHeight: h, PixelsPerUnit: unit } = meta;
  // Match the v08 animation camera. The 1600×900 rig has overscan around the desk.
  const framing = 1.18;
  gl.uniform2f(uniform('scale'), (2 * unit * framing) / w, (2 * unit * framing) / h);
  gl.uniform2f(
    uniform('origin'),
    (2 * (meta.CanvasOriginX ?? w / 2)) / w - 1,
    1 - (2 * (meta.CanvasOriginY ?? h / 2)) / h - 0.034,
  );

  function texture() {
    const t = resource('Texture');
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  gl.activeTexture(gl.TEXTURE0);
  const atlas = texture();
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.activeTexture(gl.TEXTURE1);
  const mask = texture();
  const target = resource('Framebuffer');
  let width = 0,
    height = 0;
  function resize() {
    width = gl.drawingBufferWidth;
    height = gl.drawingBufferHeight;
    gl.viewport(0, 0, width, height);
    gl.uniform2f(uniform('pixel'), 1 / width, 1 / height);
    gl.bindTexture(gl.TEXTURE_2D, mask);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mask, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('RIG_MASK');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  const d = model.drawables;
  function buffer(target, data, usage = gl.STATIC_DRAW) {
    const b = resource('Buffer');
    gl.bindBuffer(target, b);
    gl.bufferData(target, data, usage);
    return b;
  }
  const order = Array.from({ length: d.count }, (_, i) => i);
  const meshes = order.map((i) => {
    const flags = d.constantFlags[i];
    const blend = d.blendModes?.[i] & 255;
    const add = core.Utils.hasBlendAdditiveBit?.(flags) ?? blend === core.ColorBlendType_AddCompatible;
    const mul = core.Utils.hasBlendMultiplicativeBit?.(flags) ?? blend === core.ColorBlendType_MultiplyCompatible;
    const masks = Array.from(d.masks[i] || []).slice(0, d.maskCounts[i]);
    return {
      positions: buffer(gl.ARRAY_BUFFER, d.vertexPositions[i].byteLength, gl.DYNAMIC_DRAW),
      uv: buffer(gl.ARRAY_BUFFER, d.vertexUvs[i]),
      indices: buffer(gl.ELEMENT_ARRAY_BUFFER, d.indices[i]),
      masks,
      key: masks.join(','),
      invert: core.Utils.hasIsInvertedMaskBit(flags),
      add,
      mul,
    };
  });
  gl.enable(gl.BLEND);
  gl.clearColor(0, 0, 0, 0);
  function mesh(i, masking) {
    const m = meshes[i];
    gl.bindBuffer(gl.ARRAY_BUFFER, m.positions);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, d.vertexPositions[i]);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.uv);
    gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.indices);
    const j = 4 * i,
      a = d.multiplyColors,
      b = d.screenColors;
    gl.uniform3f(multiply, a[j], a[j + 1], a[j + 2]);
    gl.uniform3f(screen, b[j], b[j + 1], b[j + 2]);
    gl.uniform1f(opacity, masking ? 1 : d.opacities[i]);
    gl.uniform1f(clipMode, masking || !m.key ? 0 : m.invert ? -1 : 1);
    if (!masking && m.add) gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    else if (!masking && m.mul) gl.blendFuncSeparate(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawElements(gl.TRIANGLES, d.indexCounts[i], gl.UNSIGNED_SHORT, 0);
  }

  return function render() {
    if (width !== gl.drawingBufferWidth || height !== gl.drawingBufferHeight) resize();
    gl.clear(gl.COLOR_BUFFER_BIT);
    const ranks = model.getRenderOrders?.() ?? d.renderOrders;
    order.sort((i, j) => ranks[i] - ranks[j]);
    let cachedMask = '';
    for (const i of order) {
      if (!core.Utils.hasIsVisibleBit(d.dynamicFlags[i]) || !d.opacities[i]) continue;
      const { key, masks } = meshes[i];
      if (key && cachedMask !== key) {
        // 白目のアルファで虹彩・瞳孔・反射を切り抜く。書き込み先を同時に読まない。
        gl.bindTexture(gl.TEXTURE_2D, atlas);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target);
        gl.clear(gl.COLOR_BUFFER_BIT);
        for (const source of masks) mesh(source, true);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindTexture(gl.TEXTURE_2D, mask);
        cachedMask = key;
      }
      mesh(i, false);
    }
  };
}
