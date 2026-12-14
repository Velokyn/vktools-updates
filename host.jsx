var VK_VERSION = "1.21.0";
function vk_version() { return VK_VERSION; }
function vk_comp() { var c = app.project.activeItem; return (c && c instanceof CompItem) ? c : null; }
function vk_compName() { var c = vk_comp(); return c ? c.name : ""; }

function vk_sourcePath() {
  var c = vk_comp(); if (!c) return "ERR:Open a comp first.";
  var l = c.selectedLayers[0]; if (!l) return "ERR:Select a video or audio layer.";
  if (!l.source || !l.source.file) return "ERR:That layer isn't a file. Pick footage or audio.";
  return l.source.file.fsName;
}

/* Renders what the open comp sounds like, so captions match the finished edit. */
function vk_compAudio(dir) {
  var c = vk_comp(); if (!c) return "ERR:Open a comp first.";
  var rq = app.project.renderQueue, i, heard = false, held = [], item = null, result = "";
  for (i = 1; i <= c.numLayers; i++) if (c.layer(i).hasAudio && c.layer(i).audioEnabled) { heard = true; break; }
  if (!heard) return "ERR:This comp has no sound to caption.";
  if (rq.rendering) return "ERR:Wait for the current render to finish.";
  try {
    /* hold back anything else waiting in the Render Queue */
    for (i = 1; i <= rq.numItems; i++) if (rq.item(i).status === RQItemStatus.QUEUED) { rq.item(i).render = false; held.push(rq.item(i)); }
    item = rq.items.add(c);
    item.timeSpanStart = 0; item.timeSpanDuration = c.duration;
    var om = item.outputModule(1), list = om.templates, small = null;
    for (i = 0; i < list.length; i++) if (/aiff|wav/i.test(list[i]) && list[i].indexOf("_HIDDEN") !== 0) { small = list[i]; break; }
    if (small) om.applyTemplate(small);
    else try { item.setSettings({ "Resolution": "Quarter" }); } catch (e1) {}
    om = item.outputModule(1);
    var ext = /\.[a-z0-9]+$/i.exec(om.file ? om.file.name : "");
    var target = new File(dir + "/vk_comp_" + new Date().getTime() + (ext ? ext[0] : ".avi"));
    om.file = target;
    rq.render();
    var made = item.outputModule(1).file;
    result = made && made.exists ? "OK:" + c.id + "|" + made.fsName : "ERR:The audio render made no file.";
  } catch (e) { result = "ERR:Audio render failed: " + e.toString(); }
  try { if (item) item.remove(); } catch (e2) {}
  for (i = 0; i < held.length; i++) try { held[i].render = true; } catch (e3) {}
  try { c.openInViewer(); } catch (e4) {}
  return result;
}

/* Can this property take a bezier ease? (skips paths, text, markers, etc.) */
function vk_easeable(p) {
  if (!(p instanceof Property) || p.numKeys < 2) return false;
  var t = p.propertyValueType;
  return t === PropertyValueType.OneD || t === PropertyValueType.TwoD || t === PropertyValueType.ThreeD ||
    t === PropertyValueType.TwoD_SPATIAL || t === PropertyValueType.ThreeD_SPATIAL || t === PropertyValueType.COLOR;
}
function vk_collect(grp, out) {
  for (var i = 1; i <= grp.numProperties; i++) {
    var p = grp.property(i);
    if (p.propertyType === PropertyType.PROPERTY) { if (vk_easeable(p)) out.push(p); }
    else vk_collect(p, out);
  }
}
/* What to ease:
   1. keyframes you selected (2+ on a property)
   2. a selected layer with no keyframes selected -> every keyframe on the properties you
      picked, or on the whole layer when no property is picked */
function vk_easeTargets(c) {
  var out = [], hasKeys = {}, i, j, k, p, L;
  var sp = c.selectedProperties;
  for (i = 0; i < sp.length; i++) {
    p = sp[i]; if (!(p instanceof Property)) continue;
    var sk = p.selectedKeys; if (!sk || !sk.length) continue;
    hasKeys[vk_layerOf(p).index] = true;
    if (sk.length >= 2 && vk_easeable(p)) out.push({ p: p, keys: sk });
  }
  var ls = c.selectedLayers;
  for (i = 0; i < ls.length; i++) {
    L = ls[i]; if (hasKeys[L.index]) continue;
    var mine = [], pick = L.selectedProperties;
    for (j = 0; j < pick.length; j++) {
      if (pick[j].propertyType === PropertyType.PROPERTY) { if (vk_easeable(pick[j])) mine.push(pick[j]); }
      else vk_collect(pick[j], mine);
    }
    if (!mine.length) vk_collect(L, mine);
    for (j = 0; j < mine.length; j++) {
      var all = []; for (k = 1; k <= mine[j].numKeys; k++) all.push(k);
      out.push({ p: mine[j], keys: all });
    }
  }
  return out;
}
function vk_easePair(pr, k1, k2, x1, y1, x2, y2) {
  var dt = pr.keyTime(k2) - pr.keyTime(k1); if (dt <= 0) return false;
  var v1 = pr.keyValue(k1), v2 = pr.keyValue(k2);
  /* Speeds in After Effects carry a sign: a value that drops (opacity 100 -> 0) needs a negative speed,
     otherwise the curve comes out upside down. Only spatial paths (one ease for x/y/z) use the plain distance. */
  var n = pr.keyOutTemporalEase(k1).length, diffs = [], d;
  if (v1 instanceof Array) {
    if (n === 1) { var s = 0; for (d = 0; d < v1.length; d++) s += Math.pow(v2[d] - v1[d], 2); diffs.push(Math.sqrt(s)); }
    else for (d = 0; d < n; d++) diffs.push(v2[d] - v1[d]);
  } else diffs.push(v2 - v1);
  var outE = [], inE = [];
  var ix1 = Math.max(0.1, Math.min(100, x1 * 100)), ix2 = Math.max(0.1, Math.min(100, (1 - x2) * 100));
  for (var j = 0; j < n; j++) {
    var avg = diffs[j] / dt;
    outE.push(new KeyframeEase(x1 > 0.001 ? (y1 / x1) * avg : 0, ix1));
    inE.push(new KeyframeEase(x2 < 0.999 ? ((1 - y2) / (1 - x2)) * avg : 0, ix2));
  }
  pr.setInterpolationTypeAtKey(k1, pr.keyInInterpolationType(k1), KeyframeInterpolationType.BEZIER);
  pr.setInterpolationTypeAtKey(k2, KeyframeInterpolationType.BEZIER, pr.keyOutInterpolationType(k2));
  pr.setTemporalEaseAtKey(k1, pr.keyInTemporalEase(k1), outE);
  pr.setTemporalEaseAtKey(k2, inE, pr.keyOutTemporalEase(k2));
  return true;
}
function vk_applyEase(x1, y1, x2, y2) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  var done = 0, props = 0, t, i, k;
  app.beginUndoGroup("VK Flow ease");
  try {
    var targets = vk_easeTargets(c);
    for (t = 0; t < targets.length; t++) {
      var pr = targets[t].p, keys = targets[t].keys, before = done;
      for (k = 0; k < keys.length - 1; k++) if (vk_easePair(pr, keys[k], keys[k + 1], x1, y1, x2, y2)) done++;
      if (done > before) props++;
    }
  } finally { app.endUndoGroup(); }
  return done ? "Flow applied to " + done + " key pair(s) on " + props + " propert" + (props === 1 ? "y" : "ies")
    : "Select a layer with keyframes, or 2+ keyframes, first.";
}

/* ---------- Community downloads ---------- */
function vk_importFile(p) {
  try {
    var f = new File(p); if (!f.exists) return "ERR:That file is gone. Download it again.";
    app.beginUndoGroup("VK Community import");
    app.project.importFile(new ImportOptions(f));
    app.endUndoGroup();
    return "Imported " + f.name + " into the project";
  } catch (e) { try { app.endUndoGroup(); } catch (e2) {} return "ERR:" + e.toString(); }
}
function vk_applyFFXFile(p) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  var f = new File(p); if (!f.exists) return "ERR:That file is gone. Download it again.";
  var sel = c.selectedLayers, i, n = 0; if (!sel.length) return "Select a layer first.";
  app.beginUndoGroup("VK Community preset");
  try { for (i = 0; i < sel.length; i++) { sel[i].applyPreset(f); n++; } }
  catch (e) { app.endUndoGroup(); return "ERR:" + e.toString(); }
  app.endUndoGroup();
  return "Preset applied to " + n + " layer" + (n === 1 ? "" : "s");
}

function vk_addSubs(json, optsJson) {
  var o = typeof optsJson === "number" ? { size: optsJson } : (optsJson ? eval("(" + optsJson + ")") : {});
  var c = vk_comp(), n;
  /* captions go into the comp that was transcribed, even if another one was opened meanwhile */
  if (o.compId) { c = null; for (n = 1; n <= app.project.numItems; n++) if (app.project.item(n).id === o.compId) c = app.project.item(n); }
  if (!c) return "Open a comp first.";
  var caps = eval("(" + json + ")");
  var size = o.size || 80, place = o.place || "keep", ffx = o.ffx || [], src = o.compId ? null : c.selectedLayers[0], an = o.anim && o.anim.on ? o.anim : null, animBad = 0, animErr = "", invBad = 0;
  var off = o.test ? c.time : (src ? src.startTime : 0), t0 = c.time, i, j, made = 0, bad = 0, note = "", cache = {}, tpl = null;
  app.beginUndoGroup("VK Subtitles");
  app.beginSuppressDialogs();
  try {
    if (o.tpl && o.tpl.path) { tpl = vk_tplResolve(o.tpl.path, o.tpl.pick); if (!tpl) note = ". Couldn't find the text in your project, so plain text was used"; }
    var needSel = ffx.length > 0;
    for (i = 0; i < caps.length; i++) if (/\.ffx$/i.test(caps[i].f || "")) needSel = true;
    if (needSel) { try { c.openInViewer(); } catch (e0) {} for (j = 1; j <= c.numLayers; j++) c.layer(j).selected = false; }
    for (i = caps.length - 1; i >= 0; i--) {
      var cap = caps[i], f = cap.f || "", l = null;
      if (cap.e <= cap.s) cap.e = cap.s + c.frameDuration * 4;
      var spanLen = cap.e - cap.s;
      if (an && an.over > 0 && !o.test) cap.e += an.over;
      if (/\.aep$/i.test(f)) { if (cache[f] === undefined) cache[f] = vk_tplResolve(f, null); if (cache[f]) l = vk_copyTpl(c, cache[f], cap, off, o); }
      if (!l && tpl) l = vk_copyTpl(c, tpl, cap, off, o);
      if (!l) l = vk_plainSub(c, cap, off, size, o);
      l.name = o.test ? "VK test caption" : "SUB " + (i + 1);
      var list = /\.ffx$/i.test(f) ? [f].concat(ffx) : ffx;
      if (list.length) bad += vk_applyFFX(c, l, list, cap.t);
      if (o.invert) { try { l.blendingMode = BlendingMode.DIFFERENCE; } catch (e3) { invBad++; } }
      if (an) { try { vk_animText(l, an.kind, an.by, Math.min(an.secs, spanLen * 0.8), an.order, an.out, an.fade, (an.sync && cap.w) ? vk_unitTimes(cap.t, cap.w, an.by, off, cap.s, cap.e, an.secs) : null); } catch (e4) { animBad++; if (!animErr) animErr = e4.toString(); } }
      made++;
    }
  } catch (e) { note += ". Stopped early: " + e.toString(); }
  c.time = t0;
  if (src) try { for (j = 1; j <= c.numLayers; j++) c.layer(j).selected = false; src.selected = true; } catch (e2) {}
  app.endSuppressDialogs(false);
  app.endUndoGroup();
  if (o.test) return made ? "Test caption added at the playhead" + note : "Test failed" + note;
  return "Added " + made + " subtitle layers" + (bad ? ", " + bad + " FFX couldn't be applied" : "") + (animBad ? ", " + animBad + " reveals couldn't be added (" + animErr + ")" : "") + (invBad ? ", inverted text couldn't be applied" : "") + note;
}

function vk_plainSub(c, cap, off, size, o) {
  o = o || {};
  var h = o.h || "center", nudge = o.nudge || 0, place = o.place || "keep";
  var t = c.layers.addText(cap.t), doc = t.property("Source Text").value;
  var stroke = o.stroke !== false && !o.invert;
  doc.fontSize = size; doc.fillColor = o.invert ? [1, 1, 1] : (o.color || [0.95, 0.9, 0.83]);
  doc.justification = h === "left" ? ParagraphJustification.LEFT_JUSTIFY : (h === "right" ? ParagraphJustification.RIGHT_JUSTIFY : ParagraphJustification.CENTER_JUSTIFY);
  doc.applyStroke = stroke;
  if (stroke) { doc.strokeColor = [0.07, 0.05, 0.04]; doc.strokeWidth = size / 12; doc.strokeOverFill = false; }
  if (o.track) { try { doc.tracking = o.track; } catch (e0) {} }
  t.property("Source Text").setValue(doc);
  t.inPoint = off + cap.s; t.outPoint = off + cap.e;
  if (place === "keep" && h === "center" && !nudge) t.property("Position").setValue([c.width / 2, c.height * 0.78]);
  else vk_placeSub(c, t, place === "keep" ? "bottom" : place, h, nudge);
  return t;
}

/* ---------- FFX presets on captions ---------- */
function vk_applyFFX(c, l, list, text) {
  var bad = 0, sel = c.selectedLayers, k;
  for (k = 0; k < sel.length; k++) sel[k].selected = false;
  c.time = Math.max(0, l.inPoint);
  l.selected = true;
  for (k = 0; k < list.length; k++) {
    var f = new File(list[k]);
    if (!f.exists) { bad++; continue; }
    try { l.applyPreset(f); } catch (e) { bad++; }
  }
  l.selected = false;
  if (text !== undefined) try { vk_setText(l, text); } catch (e2) {}
  return bad;
}
function vk_ffxExisting(listJson) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  var list = eval("(" + listJson + ")"), subs = [], i, bad = 0, t0 = c.time;
  if (!list.length) return "No FFX turned on. Add one first.";
  for (i = 1; i <= c.numLayers; i++) { var L = c.layer(i); if (L instanceof TextLayer && L.name.indexOf("SUB ") === 0) subs.push(L); }
  if (!subs.length) return "No subtitles in this comp yet. Make some first.";
  app.beginUndoGroup("VK Subtitle FFX");
  try { c.openInViewer(); } catch (e0) {}
  for (i = 1; i <= c.numLayers; i++) c.layer(i).selected = false;
  for (i = 0; i < subs.length; i++) { var lk = subs[i].locked; subs[i].locked = false; bad += vk_applyFFX(c, subs[i], list); subs[i].locked = lk; }
  c.time = t0;
  app.endUndoGroup();
  return "FFX added to " + subs.length + " subtitles" + (bad ? " (" + bad + " failed)" : "");
}

function vk_importAudio(list) {
  var c = vk_comp(), files = list.split("|"), src = c ? c.selectedLayers[0] : null, n = 0;
  app.beginUndoGroup("VK Audio split");
  for (var i = 0; i < files.length; i++) {
    var f = new File(files[i]); if (!f.exists) continue;
    var item = app.project.importFile(new ImportOptions(f)); n++;
    if (c) { var l = c.layers.add(item); if (src) { l.startTime = src.startTime; l.moveBefore(src); } }
  }
  if (src && n) src.audioEnabled = false;
  app.endUndoGroup();
  return n ? "Imported " + n + " track(s), original audio muted" : "No output files found.";
}

function vk_tool(name) {
  var c = vk_comp(), sel = c ? c.selectedLayers : [], i;
  if (!c && name !== "organize" && name !== "unused") return "Open a comp first.";
  app.beginUndoGroup("VK " + name);
  try {
    if (name === "null") { var nl = c.layers.addNull(); nl.name = "VK Control"; for (i = 0; i < sel.length; i++) sel[i].parent = nl; }
    else if (name === "adjust") { var a = c.layers.addSolid([1, 1, 1], "VK Adjust", c.width, c.height, c.pixelAspect, c.duration); a.adjustmentLayer = true; }
    else if (name === "center") for (i = 0; i < sel.length; i++) {
      var L = sel[i], r = L.sourceRectAtTime(c.time, false), ap = L.property("Anchor Point"), pos = L.property("Position");
      if (ap.numKeys || pos.numKeys) continue;
      var na = [r.left + r.width / 2, r.top + r.height / 2], old = ap.value;
      ap.setValue(na.length < old.length ? na.concat([old[2]]) : na);
      var sc = L.property("Scale").value, pv = pos.value;
      pv[0] += (na[0] - old[0]) * sc[0] / 100; pv[1] += (na[1] - old[1]) * sc[1] / 100; pos.setValue(pv);
    }
    else if (name === "sequence") { var t = sel.length ? sel[0].inPoint : 0; for (i = 0; i < sel.length; i++) { sel[i].startTime += t - sel[i].inPoint; t = sel[i].outPoint; } }
    else if (name === "trim") { var ws = c.workAreaStart, wd = c.workAreaDuration; for (i = 1; i <= c.numLayers; i++) { var lk = c.layer(i).locked; c.layer(i).locked = false; c.layer(i).startTime -= ws; c.layer(i).locked = lk; } c.duration = wd; c.workAreaStart = 0; }
    else if (name === "precomp") { var idx = []; for (i = 0; i < sel.length; i++) idx.push(sel[i].index); if (!idx.length) throw "Select layers first."; c.layers.precompose(idx, "VK Precomp", true); }
    else if (name === "shake") for (i = 0; i < sel.length; i++) sel[i].property("Position").expression = "wiggle(12, 25)";
    else if (name === "flash") { var fl = c.layers.addSolid([1, 0.96, 0.9], "VK Flash", c.width, c.height, c.pixelAspect, c.frameDuration * 6); fl.startTime = c.time; var op = fl.property("Opacity"); op.setValueAtTime(c.time, 100); op.setValueAtTime(c.time + c.frameDuration * 6, 0); }
    else if (name === "frame") {
      if (!app.project.file) throw "Save your project first, the frame goes next to it.";
      var fr = Math.round(c.time / c.frameDuration), pf = new File(app.project.file.path + "/" + c.name.replace(/[\\\/:*?"<>|]/g, "_") + "_f" + fr + ".png");
      c.saveFrameToPng(c.time, pf); app.endUndoGroup(); return "Saved " + pf.name + " next to your project";
    }
    else if (name === "labels") for (i = 1; i <= c.numLayers; i++) {
      var y = c.layer(i), lab = 9;
      if (y instanceof TextLayer) lab = 11; else if (y.nullLayer) lab = 1; else if (y.adjustmentLayer) lab = 5;
      else if (y instanceof CameraLayer || y instanceof LightLayer) lab = 4; else if (y instanceof ShapeLayer) lab = 8;
      else if (y.source instanceof CompItem) lab = 14; else if (y.hasAudio && !y.hasVideo) lab = 6;
      y.label = lab;
    }
    else if (name === "mblur") {
      var anyOff = false; for (i = 1; i <= c.numLayers; i++) if (c.layer(i).hasVideo && !c.layer(i).motionBlur) anyOff = true;
      for (i = 1; i <= c.numLayers; i++) { var mb = c.layer(i); if (mb.hasVideo && !mb.locked) try { mb.motionBlur = anyOff; } catch (x) {} }
      c.motionBlur = true; app.endUndoGroup(); return "Motion blur " + (anyOff ? "on" : "off") + " for every layer";
    }
    else if (name === "cropcomp") {
      if (!sel.length) throw "Select the layer to crop to.";
      var s0 = sel[0], rr = s0.sourceRectAtTime(c.time, false), sp = s0.property("Position").value, sa = s0.property("Anchor Point").value, ss = s0.property("Scale").value;
      var lft = sp[0] + (rr.left - sa[0]) * ss[0] / 100, tp = sp[1] + (rr.top - sa[1]) * ss[1] / 100;
      var nw = Math.max(4, Math.round(rr.width * Math.abs(ss[0]) / 100)), nh = Math.max(4, Math.round(rr.height * Math.abs(ss[1]) / 100));
      for (i = 1; i <= c.numLayers; i++) {
        var q = c.layer(i); if (q.parent || q instanceof CameraLayer || q instanceof LightLayer) continue;
        var ps = q.property("Position");
        if (ps.dimensionsSeparated) continue;
        if (ps.numKeys) for (var kk = 1; kk <= ps.numKeys; kk++) { var v = ps.keyValue(kk); v[0] -= lft; v[1] -= tp; ps.setValueAtKey(kk, v); }
        else { var pv2 = ps.value; pv2[0] -= lft; pv2[1] -= tp; ps.setValue(pv2); }
      }
      c.width = nw; c.height = nh;
    }
    else if (name === "exprerr") {
      var bad = []; for (i = 1; i <= c.numLayers; i++) { c.layer(i).selected = false; if (vk_hasExprErr(c.layer(i))) bad.push(c.layer(i)); }
      for (i = 0; i < bad.length; i++) bad[i].selected = true;
      app.endUndoGroup(); return bad.length ? "Selected " + bad.length + " layer(s) with broken expressions" : "No broken expressions in this comp";
    }
    else if (name === "fonts") {
      var seen = {}, list = [];
      for (i = 1; i <= c.numLayers; i++) if (c.layer(i) instanceof TextLayer) { var fn = c.layer(i).property("Source Text").value.font; if (!seen[fn]) { seen[fn] = 1; list.push(fn); } }
      app.endUndoGroup(); return list.length ? "CLIP:" + list.join("|") : "No text layers in this comp";
    }
    else if (name === "stagger") {
      if (sel.length < 2) throw "Select 2 or more layers.";
      var base = sel[0].inPoint; for (i = 1; i < sel.length; i++) sel[i].startTime += (base + i * 2 * c.frameDuration) - sel[i].inPoint;
    }
    else if (name === "halfframes") {
      var fd = c.frameDuration, Ls = sel.length ? sel : []; if (!Ls.length) for (i = 1; i <= c.numLayers; i++) Ls.push(c.layer(i));
      for (i = 0; i < Ls.length; i++) { var z = Ls[i]; if (z.locked) continue; z.startTime = Math.round(z.startTime / fd) * fd; z.inPoint = Math.round(z.inPoint / fd) * fd; z.outPoint = Math.round(z.outPoint / fd) * fd; }
    }
    else if (name === "vertical") {
      if (!sel.length || !sel[0].source) throw "Select a footage layer.";
      var src = sel[0].source, vc = app.project.items.addComp(src.name + " 9x16", 1080, 1920, 1, (src.duration > 0 ? src.duration : c.duration), c.frameRate);
      var vl = vc.layers.add(src), sc2 = Math.max(1080 / src.width, 1920 / src.height) * 100; vl.property("Scale").setValue([sc2, sc2]);
      vc.openInViewer(); app.endUndoGroup(); return "Made " + vc.name;
    }
    else if (name === "ghost") {
      if (!sel.length) throw "Select a layer.";
      var g = sel[0];
      for (i = 4; i >= 1; i--) { var gd = g.duplicate(); gd.name = g.name + " ghost " + i; gd.startTime += i * 2 * c.frameDuration; gd.moveAfter(g);
        gd.property("Opacity").expression = "value * " + (1 - i * 0.2).toFixed(2) + ";"; gd.label = 0; }
    }
    else if (name === "overshoot") {
      var props = c.selectedProperties, cnt = 0;
      for (i = 0; i < props.length; i++) if (props[i] instanceof Property && props[i].numKeys > 1 && props[i].canSetExpression) {
        props[i].expression = 'var amp = .06, freq = 3, decay = 7, n = 0;\nif (numKeys > 0) { n = nearestKey(time).index; if (key(n).time > time) n--; }\nif (n > 0) { var t = time - key(n).time; var v = velocityAtTime(key(n).time - thisComp.frameDuration / 10);\nvalue + v * amp * Math.sin(freq * t * 2 * Math.PI) / Math.exp(decay * t); } else value;'; cnt++; }
      if (!cnt) throw "Select a property with 2 or more keyframes.";
      app.endUndoGroup(); return "Overshoot added to " + cnt + " propert" + (cnt > 1 ? "ies" : "y");
    }
    else if (name === "fades") {
      var fc = 0;
      for (i = 0; i < sel.length; i++) if (sel[i].hasAudio) {
        var al = sel[i].property("ADBE Audio Group").property("ADBE Audio Levels"), fi = sel[i].inPoint, fo = sel[i].outPoint, fl = Math.min(0.3, (fo - fi) / 3);
        al.setValueAtTime(fi, [-48, -48]); al.setValueAtTime(fi + fl, [0, 0]); al.setValueAtTime(fo - fl, [0, 0]); al.setValueAtTime(fo, [-48, -48]); fc++; }
      if (!fc) throw "Select layers with audio.";
    }
    else if (name === "shuffle" || name === "reverse") {
      if (sel.length < 2) throw "Select 2 or more clips.";
      var ord = sel.slice(0); ord.sort(function (a, z) { return a.inPoint - z.inPoint; });
      var startAt = ord[0].inPoint;
      if (name === "reverse") ord.reverse(); else for (i = ord.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), tmp = ord[i]; ord[i] = ord[j]; ord[j] = tmp; }
      for (i = 0; i < ord.length; i++) { ord[i].startTime += startAt - ord[i].inPoint; startAt = ord[i].outPoint; }
    }
    else if (name === "organize") {
      var map = { Comps: [], Footage: [], Audio: [], Images: [], Solids: [] }, folders = {};
      for (i = 1; i <= app.project.numItems; i++) {
        var it = app.project.item(i); if (it instanceof FolderItem || it.parentFolder !== app.project.rootFolder) continue;
        if (it instanceof CompItem) map.Comps.push(it);
        else if (it.mainSource instanceof SolidSource) map.Solids.push(it);
        else if (!it.hasVideo) map.Audio.push(it);
        else if (it.mainSource.isStill) map.Images.push(it); else map.Footage.push(it);
      }
      for (var k in map) if (map[k].length) { folders[k] = app.project.items.addFolder(k); for (i = 0; i < map[k].length; i++) map[k][i].parentFolder = folders[k]; }
    }
    else if (name === "unused") { var removed = app.project.removeUnusedFootage(); app.endUndoGroup(); return "Removed " + removed + " unused item(s)"; }
  } catch (e) { app.endUndoGroup(); return String(e); }
  app.endUndoGroup();
  var names = { "null": "Null added", adjust: "Adjustment layer added", center: "Anchors centered", sequence: "Layers sequenced", trim: "Comp trimmed", precomp: "Precomposed", shake: "Shake added", flash: "Flash added", labels: "Labels colored", cropcomp: "Comp cropped", stagger: "Layers staggered", halfframes: "Snapped to frames", organize: "Project organized", ghost: "Ghost trail added", fades: "Audio fades added", shuffle: "Clips shuffled", reverse: "Clip order reversed" };
  return names[name] || "Done";
}

function vk_hasExprErr(g) {
  for (var i = 1; i <= g.numProperties; i++) {
    var p = g.property(i);
    if (p.propertyType === PropertyType.PROPERTY) { if (p.canSetExpression && p.expressionEnabled && p.expressionError) return true; }
    else if (vk_hasExprErr(p)) return true;
  }
  return false;
}

/* ---------- Beat sync (beats live as numbered comp markers on the top ruler) ---------- */
function vk_isBeat(mv) { try { var p = mv.getParameters(); if (p && p.vk === "beat") return true; } catch (e) {} return /^\d+$/.test(mv.comment); }
function vk_bp(c) { return c.markerProperty; }
function vk_beatTimes(c) { var m = vk_bp(c), r = []; for (var k = 1; k <= m.numKeys; k++) if (vk_isBeat(m.keyValue(k))) r.push(m.keyTime(k)); return r; }
function vk_setBeats(c, times) {
  var m = vk_bp(c), i;
  for (i = m.numKeys; i >= 1; i--) if (vk_isBeat(m.keyValue(i))) m.removeKey(i);
  times.sort(function (a, b) { return a - b; });
  for (i = 0; i < times.length; i++) { var mv = new MarkerValue(String(i + 1)); try { mv.setParameters({ vk: "beat" }); } catch (e) {} m.setValueAtTime(times[i], mv); }
  return times.length;
}
function vk_decayExpr(body) {
  return 'var m = thisComp.marker, t = 1e3, n = 0;\nfor (var i = 1; i <= m.numKeys; i++) { var k = m.key(i); if (k.time <= time && /^\\d+$/.test(k.comment)) { t = time - k.time; n = i; } }\n' + body;
}

function vk_beats(sens, gap) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  var L = c.selectedLayers[0]; if (!L || !L.hasAudio) return "Select a layer with audio.";
  app.beginUndoGroup("VK Find beats");
  for (var i = 1; i <= c.numLayers; i++) c.layer(i).selected = (c.layer(i) === L);
  var id = app.findMenuCommandId("Convert Audio to Keyframes"); app.executeCommand(id || 5015);
  var amp = c.layer(1); if (amp === L || !amp.property("ADBE Effect Parade").numProperties) { app.endUndoGroup(); return "ERR:Couldn't read the audio. Try precomposing it first."; }
  var sl = amp.property("ADBE Effect Parade").property(3).property(1), n = sl.numKeys, v = [], t = [], mn = 1e9, mx = -1e9;
  for (i = 1; i <= n; i++) { v.push(sl.keyValue(i)); t.push(sl.keyTime(i)); mn = Math.min(mn, v[i - 1]); mx = Math.max(mx, v[i - 1]); }
  amp.remove(); L.selected = true;
  var thr = mn + (mx - mn) * (1 - sens / 100), jump = (mx - mn) * 0.06, last = -1e9, minGap = gap * c.frameDuration, out = [];
  for (i = 3; i < n - 1; i++) {
    var low = Math.min(v[i - 1], v[i - 2], v[i - 3]);
    if (v[i] >= thr && v[i] >= v[i - 1] && v[i] >= v[i + 1] && v[i] - low > jump && t[i] - last >= minGap && t[i] >= L.inPoint && t[i] <= L.outPoint) { out.push(t[i]); last = t[i]; }
  }
  vk_setBeats(c, out); app.endUndoGroup();
  return out.length ? "Found " + out.length + " beats. They're on the top ruler." : "No beats found. Raise the sensitivity.";
}

function vk_beat(act, a1, a2, a3) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  var b = vk_beatTimes(c), sel = c.selectedLayers.slice ? c.selectedLayers.slice(0) : c.selectedLayers, i, fd = c.frameDuration;
  var noBeats = "No beats yet. Select your audio and press Find beats, or add a BPM grid.";
  app.beginUndoGroup("VK " + act);
  try {
    if (act === "bpmGrid") {
      var bpm = Number(a1); if (!(bpm > 20 && bpm < 400)) throw "Enter a BPM between 20 and 400.";
      var step = 60 / bpm, g = []; for (var tt = c.time; tt < c.duration; tt += step) g.push(Math.round(tt / fd) * fd);
      vk_setBeats(c, g); return "Added " + g.length + " beats at " + bpm + " BPM from the playhead";
    }
    if (!b.length) throw noBeats;
    if (act === "detectBpm") {
      if (b.length < 4) throw "Need at least 4 beats to guess the BPM.";
      var d = []; for (i = 1; i < b.length; i++) d.push(b[i] - b[i - 1]); d.sort(function (x, y) { return x - y; });
      var bp = 60 / d[Math.floor(d.length / 2)]; while (bp < 70) bp *= 2; while (bp > 180) bp /= 2;
      return "BPM:" + Math.round(bp);
    }
    if (act === "thin") { var keep = []; for (i = 0; i < b.length; i += Number(a1)) keep.push(b[i]); vk_setBeats(c, keep); return "Kept every " + a1 + ". beat (" + keep.length + " left)"; }
    if (act === "nudge") { for (i = 0; i < b.length; i++) b[i] = Math.max(0, b[i] + Number(a1) * fd); vk_setBeats(c, b); return "Beats moved " + (a1 > 0 ? "+" : "") + a1 + " frame"; }
    if (act === "clearBeats") { vk_setBeats(c, []); return "Beats cleared"; }
    if (act === "flashBeats") {
      var f = c.layers.addSolid([1, 0.97, 0.92], "VK Beat Flash", c.width, c.height, c.pixelAspect, c.duration);
      f.blendingMode = BlendingMode.ADD; f.moveToBeginning(); f.property("Opacity").expression = vk_decayExpr('70 * Math.exp(-t * 14);'); return "Beat flash added on top";
    }
    if (!sel.length) throw "Select the clips to use.";
    sel.sort(function (x, z) { return x.index - z.index; });
    if (act === "jumpCuts") return vk_jumpCuts(c, sel[0], b, Number(a1), a2, a3);
    if (act === "cutBeats") {
      var k = 0; while (k < b.length && b[k] < c.time - 0.001) k++;
      for (i = 0; i < sel.length && k + 1 < b.length; i++, k++) { var L = sel[i]; L.startTime += b[k] - L.inPoint; L.outPoint = b[k + 1]; }
      return "Cut " + i + " clip(s) to beats from the playhead";
    }
    if (act === "snapBeats") {
      var near = function (x) { var best = b[0]; for (var j = 1; j < b.length; j++) if (Math.abs(b[j] - x) < Math.abs(best - x)) best = b[j]; return best; };
      for (i = 0; i < sel.length; i++) { var s1 = near(sel[i].inPoint), s2 = near(sel[i].outPoint); if (s2 > s1) { sel[i].inPoint = s1; sel[i].outPoint = s2; } }
      return "Cuts snapped to beats";
    }
    if (act === "splitBeats") {
      var L0 = sel[0], cuts = 0;
      for (i = 0; i < b.length; i++) if (b[i] > L0.inPoint + 0.01 && b[i] < L0.outPoint - 0.01) { var dup = L0.duplicate(); L0.outPoint = b[i]; dup.inPoint = b[i]; L0 = dup; cuts++; }
      return cuts ? "Split into " + (cuts + 1) + " pieces" : "No beats inside that clip.";
    }
    if (act === "freezeBeats") {
      var fz = 0;
      for (i = 0; i < sel.length; i++) { if (!sel[i].canSetTimeRemapEnabled) continue; sel[i].timeRemapEnabled = true;
        sel[i].property("ADBE Time Remapping").expression = vk_decayExpr('var hold = ' + (Number(a1) || 4) + ' * thisComp.frameDuration;\nt < hold ? (time - t) - startTime : time - startTime;'); fz++; }
      return fz ? "Freeze hits added" : "Select video layers.";
    }
    var exprs = {
      zoomBeats: ["Scale", 'var p = 12 * Math.exp(-t * 9);\nvalue.length > 2 ? value + [p, p, p] : value + [p, p];', "Zoom pulse added"],
      shakeBeats: ["Position", 'var a = 35 * Math.exp(-t * 7); seedRandom(n * 7 + Math.floor(time / thisComp.frameDuration), true);\nvar o = [random(-a, a), random(-a, a)]; value.length > 2 ? value + [o[0], o[1], 0] : value + o;', "Beat shake added"],
      spinBeats: ["Rotation", 'var dir = (n % 2) ? 1 : -1;\nvalue + dir * 8 * Math.exp(-t * 10) * Math.cos(t * 30);', "Rotation kick added"],
      blinkBeats: ["Opacity", 'Math.floor(t / thisComp.frameDuration) < 2 ? 0 : value;', "Blink added"]
    };
    if (exprs[act]) { for (i = 0; i < sel.length; i++) { var pr = sel[i].property(exprs[act][0]); if (pr) pr.expression = vk_decayExpr(exprs[act][1]); } return exprs[act][2]; }
    if (act === "rampBeats") {
      for (i = 0; i < sel.length; i++) { if (!sel[i].canSetTimeRemapEnabled) continue; sel[i].timeRemapEnabled = true;
        sel[i].property("ADBE Time Remapping").expression = 'var m = thisComp.marker, extra = 0, boost = 1.6, k = 6;\nfor (var i = 1; i <= m.numKeys; i++) { var tb = m.key(i).time; if (/^\\d+$/.test(m.key(i).comment) && tb <= time && tb >= inPoint) extra += boost * (1 - Math.exp(-(time - tb) * k)) / k; }\nvar d = 1e9; try { d = source.duration - thisComp.frameDuration; } catch (e) {}\nMath.min(time - startTime + extra, d);'; }
      return "Speed bursts added";
    }
    throw "Unknown action";
  } catch (e) { return "ERR:" + e; }
  finally { app.endUndoGroup(); }
}

// Splits a long clip on every beat and jumps further into the footage at each cut.
function vk_jumpCuts(c, L, b, skip, style, onEnd) {
  if (!L.source || !(L.source.duration > 0)) throw "Select a video layer (not a still or text).";
  if (!(skip >= 0)) skip = 1;
  var D = L.source.duration, st = L.stretch / 100, origStart = L.startTime, seg = [L.inPoint], i;
  for (i = 0; i < b.length; i++) if (b[i] > L.inPoint + 0.01 && b[i] < L.outPoint - 0.01) seg.push(b[i]);
  if (seg.length < 2) throw "No beats inside that clip. Make the clip longer or move it under the beats.";
  seg.push(L.outPoint);
  var cur = L, off = 0, made = 1, stopped = false;
  for (i = 1; i < seg.length - 1; i++) {
    var jump = style === "random" ? skip * (0.4 + Math.random() * 1.2) : style === "grow" ? skip * (1 + i * 0.25) : skip;
    off += jump;
    var srcEnd = (seg[i + 1] - (origStart - off)) / st;
    if (srcEnd > D) {
      if (onEnd === "stop") { stopped = true; break; }
      off = origStart - seg[i] + 0; // loop back to the start of the footage
    }
    var n = cur.duplicate(); cur.outPoint = seg[i];
    n.startTime = origStart - off; n.inPoint = seg[i]; n.outPoint = seg[i + 1]; n.name = L.name + " cut " + (++made);
    cur = n;
  }
  if (stopped) cur.outPoint = seg[i];
  return "Made " + made + " jump cuts" + (stopped ? " (footage ran out, stopped early)" : "");
}

// Expression prefix, modelled on a reference headbop: on every beat the head SNAPS down in one frame, then eases back up
// over most of the beat. The body follows a hair later and only a fraction as far. Heads lean to alternating sides.
// Gives: n (beat number), t (seconds into the beat), len (beat length), d (+1/-1 per beat), k (head hit 1->0), kb (body hit 1->0), sw (slow sway).
function vk_beatExpr(bpm, strength, side) {
  return 'var m = thisComp.marker, t = 9, n = 0, len = 60 / ' + bpm + ';\n' +
    'if (m.numKeys > 0) { n = m.nearestKey(time).index; if (m.key(n).time > time) n--; if (n > 0) { t = time - m.key(n).time; if (n < m.numKeys) len = Math.max(0.1, m.key(n + 1).time - m.key(n).time); } }\n' +
    'else { n = Math.floor(time / len); t = time - n * len; }\n' +
    'function hit(x) { if (x < 0) return 0; var u = Math.min(x / (len * 0.92), 1); return Math.pow(1 - u, 1.35) * ' + (strength / 100) + '; }\n' +
    'var k = hit(t), kb = hit(t - 0.04), d = ' + (side < 0 ? -1 : 1) + ', sw = 0;\n';
}

// Puts the bop on a head layer (and a body layer if there is one). sway is 0-100.
function vk_applyBop(h, b, strength, bpm, sway, side) {
  if (!(sway >= 0)) sway = 50;
  var beat = vk_beatExpr(bpm, strength, side), sv = sway / 100;
  var ref = b ? Math.max(h.height, b.height) : h.height * 7;   // roughly the body height
  var drop = (ref * 0.03).toFixed(1), side = (ref * 0.008 * sv).toFixed(1), slow = (ref * 0.006 * sv).toFixed(1);
  h.property("Position").expression = beat + 'value + [d * k * ' + side + ' + sw * ' + slow + ', k * ' + drop + ']';
  h.property("Rotation").expression = beat + 'value + d * k * ' + (3 + 5 * sv).toFixed(1) + ' + sw * ' + (1.5 * sv).toFixed(1);
  if (b) {
    b.property("Position").expression = beat + 'value + [0, kb * ' + (ref * 0.006).toFixed(1) + ']';
    b.property("Rotation").expression = beat + 'value + d * kb * ' + (0.6 * sv).toFixed(2);
    try { b.property("Scale").expression = ""; } catch (e) {}
  }
}

// Finds the head and body: the selected layers if any (head = the one named head, else the first), otherwise layers named Head / Torso / Body.
function vk_findBopLayers(c) {
  var sel = c.selectedLayers, i, h = null, b = null, pool = [];
  if (sel.length > 0) pool = sel;
  else for (i = 1; i <= c.numLayers; i++) pool.push(c.layer(i));
  for (i = 0; i < pool.length; i++) {
    if (!h && /head/i.test(pool[i].name)) h = pool[i];
    else if (!b && /torso|body|chest/i.test(pool[i].name)) b = pool[i];
  }
  if (sel.length > 0) {
    if (!h) h = sel[0];
    if (!b) for (i = 0; i < sel.length; i++) if (sel[i] !== h && sel[i].name.indexOf("VK Puppet") !== 0) { b = sel[i]; break; }
  }
  return { head: h, body: b };
}

function vk_bop(strength, bpm, sway, side) {
  var c = vk_comp(); if (!c) return "ERR:Open a comp first.";
  var f = vk_findBopLayers(c);
  if (!f.head) return "ERR:Select your head layer (and your body layer too if you want it to squash), then press again.";
  app.beginUndoGroup("VK Bop");
  try { vk_applyBop(f.head, f.body, strength, bpm, sway, side); }
  catch (e) { return "ERR:" + e; }
  finally { app.endUndoGroup(); }
  return "Bopping " + f.head.name + (f.body ? " and " + f.body.name : "") + " to your beats";
}

// Imports every part into the project panel (folder "VK Puppet"). When place is true it also builds the rigged puppet in the open comp.
function vk_puppet(json, bop, strength, bpm, place, sway, side) {
  var d = eval("(" + json + ")"), map = {}, items = {}, i, p, c = vk_comp();
  if (place && !c) return "ERR:Open a comp first (or turn off 'Also build the rig in my comp').";
  app.beginUndoGroup("VK Puppet");
  try {
    var folder = app.project.items.addFolder("VK Puppet");
    for (i = 0; i < d.parts.length; i++) {
      p = d.parts[i];
      var item = app.project.importFile(new ImportOptions(new File(p.file))); item.parentFolder = folder; items[p.name] = item;
    }
    if (!place) return "Imported " + d.parts.length + " parts into the project panel (VK Puppet folder)";
    var root = c.layers.addNull(); root.name = "VK Puppet control";
    root.property("Position").setValue([d.w / 2, d.h]);
    for (i = 0; i < d.parts.length; i++) {
      p = d.parts[i];
      var L = c.layers.add(items[p.name]); L.name = p.name;
      L.property("Anchor Point").setValue(p.joint); L.property("Position").setValue(p.joint);
      map[p.name] = L;
    }
    for (i = 0; i < d.parts.length; i++) { p = d.parts[i]; map[p.name].parent = (p.parent && map[p.parent]) ? map[p.parent] : root; }
    if (map["Head"]) map["Head"].moveBefore(c.layer(1));
    var fit = Math.min(c.width / d.w, c.height / d.h) * 85;
    root.property("Scale").setValue([fit, fit]);
    root.property("Position").setValue([c.width / 2, c.height * 0.95]);
    if (bop && map["Head"]) vk_applyBop(map["Head"], map["Body"] || map["Torso"], strength, bpm, sway, side);
    return "Made a puppet with " + d.parts.length + " layer(s)" + (bop ? ", bopping to your beats" : ". Press Make it bop to add the bop");
  } catch (e) { return "ERR:" + e; }
  finally { app.endUndoGroup(); }
}


// Comp facts the headbop builder needs: frame rate, height, work area and the beat markers inside it.
function vk_bopInfo() {
  var c = vk_comp(); if (!c) return "ERR:Open a comp first.";
  var mk = c.markerProperty, a = [], i, t, s0 = c.workAreaStart;
  for (i = 1; i <= mk.numKeys; i++) { t = mk.keyTime(i); if (t >= s0 - 0.001 && t <= s0 + c.workAreaDuration) a.push((t - s0).toFixed(4)); }
  return '{"fps":' + c.frameRate + ',"h":' + c.height + ',"start":' + s0 + ',"dur":' + c.workAreaDuration + ',"markers":[' + a.join(",") + ']}';
}

// Drops the baked headbop picture sequence into the open comp, sized and placed like a normal figure.
function vk_seq(json) {
  var d = eval("(" + json + ")"), c = vk_comp(); if (!c) return "ERR:Open a comp first.";
  app.beginUndoGroup("VK Headbop");
  try {
    var io = new ImportOptions(new File(d.seq)); io.sequence = true; io.forceAlphabetical = true;
    var item = app.project.importFile(io);
    try { item.mainSource.conformFrameRate = d.fps; } catch (e1) {}
    var folder = app.project.items.addFolder("VK Puppet"); item.parentFolder = folder;
    var L = c.layers.add(item); L.name = "Headbop";
    L.startTime = d.start;
    if (d.W0) {
      // Exactly where the character stood in the original picture, at the same size, so it lines up with "Background only"
      var s0 = Math.max(c.width / d.W0, c.height / d.H0);
      L.property("Anchor Point").setValue([0, 0]);
      L.property("Scale").setValue([s0 * d.k * 100, s0 * d.k * 100]);
      L.property("Position").setValue([c.width / 2 + (d.ox - d.W0 / 2) * s0, c.height / 2 + (d.oy - d.H0 / 2) * s0]);
    } else {
      L.property("Anchor Point").setValue([d.w / 2, d.h]);
      var sc = Math.min(c.height * 0.85 / d.h, c.width * 0.9 / d.w) * 100;
      L.property("Scale").setValue([sc, sc]);
      L.property("Position").setValue([c.width / 2, c.height * 0.95]);
    }
    return "Headbop ready: " + d.frames + " frames on the beat";
  } catch (e) { return "ERR:" + e; }
  finally { app.endUndoGroup(); }
}

// Adds the filled-in background as the bottom layer, scaled to cover the comp.
function vk_bg(json) {
  var d = eval("(" + json + ")"), c = vk_comp(); if (!c) return "ERR:Open a comp first.";
  app.beginUndoGroup("VK Background");
  try {
    var item = app.project.importFile(new ImportOptions(new File(d.file)));
    var L = c.layers.add(item); L.name = "Background only"; L.moveToEnd();
    var sc = Math.max(c.width / item.width, c.height / item.height) * 100;
    L.property("Scale").setValue([sc, sc]);
    return "Background added without the character";
  } catch (e) { return "ERR:" + e; }
  finally { app.endUndoGroup(); }
}

function vk_setText(l, text) {
  var p = l.property("Source Text"); while (p.numKeys) p.removeKey(1);
  p.expression = ""; var d = p.value; d.text = text; p.setValue(d);
}
/* ---------- Project (.aep) text templates ---------- */
var VK_TPL_FOLDER = "VK Subtitle styles";
function vk_esc(v) {
  return '"' + String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r\n|\r|\n/g, " ").replace(/[\u0000-\u001f]/g, " ") + '"';
}
function vk_projKey(f) { return "VKTPL:" + f.fsName; }
function vk_findProj(f) {
  var key = vk_projKey(f);
  for (var i = 1; i <= app.project.numItems; i++) { var it = app.project.item(i); if (it instanceof FolderItem && it.comment === key) return it; }
  return null;
}
function vk_projFolder(path) {
  var f = new File(path); if (!f.exists) return null;
  var it = vk_findProj(f); if (it) return it;
  it = app.project.importFile(new ImportOptions(f));
  var home = null, i;
  for (i = 1; i <= app.project.numItems; i++) { var x = app.project.item(i); if (x instanceof FolderItem && x.name === VK_TPL_FOLDER && x.parentFolder === app.project.rootFolder) { home = x; break; } }
  if (!home) home = app.project.items.addFolder(VK_TPL_FOLDER);
  it.parentFolder = home; it.comment = vk_projKey(f);
  return it;
}
function vk_projTexts(item, out) {
  var i;
  if (item instanceof CompItem) { for (i = 1; i <= item.numLayers; i++) if (item.layer(i) instanceof TextLayer) out.push({ comp: item, layer: item.layer(i) }); }
  else if (item instanceof FolderItem) for (i = 1; i <= item.numItems; i++) vk_projTexts(item.item(i), out);
  return out;
}
function vk_bestText(all) {
  for (var i = 0; i < all.length; i++) if (/sub|caption|text|title|word|lyric/i.test(all[i].layer.name + " " + all[i].comp.name)) return all[i];
  return all[0];
}
function vk_tplResolve(path, pick) {
  var fold = vk_projFolder(path); if (!fold) return null;
  var all = vk_projTexts(fold, []), i; if (!all.length) return null;
  if (pick) {
    for (i = 0; i < all.length; i++) if (all[i].comp.name === pick.c && all[i].layer.index === pick.i && all[i].layer.name === pick.n) return all[i];
    for (i = 0; i < all.length; i++) if (all[i].comp.name === pick.c && all[i].layer.name === pick.n) return all[i];
  }
  return vk_bestText(all);
}
function vk_findText(item) { var a = vk_projTexts(item, []); return a.length ? a[0].layer : null; }
function vk_scanProject(path, reload) {
  app.beginSuppressDialogs();
  try {
    var f = new File(path); if (!f.exists) return "ERR:That project file was moved or deleted.";
    if (reload) { var old = vk_findProj(f); if (old) old.remove(); }
    var fold = vk_projFolder(path); if (!fold) return "ERR:Couldn't open that project.";
    var all = vk_projTexts(fold, []); if (!all.length) return "ERR:No text layers in that project. Add a text layer and save it.";
    var best = vk_bestText(all), out = [];
    for (var i = 0; i < all.length; i++) {
      var L = all[i].layer, d = L.property("Source Text").value, fx = L.property("ADBE Effect Parade").numProperties;
      out.push('{"c":' + vk_esc(all[i].comp.name) + ',"i":' + L.index + ',"n":' + vk_esc(L.name) + ',"t":' + vk_esc(String(d.text).substr(0, 40)) +
        ',"font":' + vk_esc(d.font) + ',"fx":' + fx + ',"anim":' + (vk_hasKeys(L) ? "true" : "false") + ',"best":' + (all[i] === best ? "true" : "false") + '}');
    }
    return "[" + out.join(",") + "]";
  } catch (e) { return "ERR:" + e.toString(); }
  finally { app.endSuppressDialogs(false); }
}
function vk_hasKeys(g) {
  for (var i = 1; i <= g.numProperties; i++) {
    var p = g.property(i);
    try { if (p.propertyType === PropertyType.PROPERTY) { if (p.numKeys > 0) return true; } else if (vk_hasKeys(p)) return true; } catch (e) {}
  }
  return false;
}
function vk_fixExpr(g) {
  for (var i = 1; i <= g.numProperties; i++) {
    var p = g.property(i);
    try {
      if (p.propertyType === PropertyType.PROPERTY) { if (p.canSetExpression && p.expression !== "" && p.expressionEnabled && p.expressionError !== "") p.expressionEnabled = false; }
      else vk_fixExpr(p);
    } catch (e) {}
  }
}
function vk_scalePos(p, sx, sy) {
  if (p.dimensionsSeparated) return;
  var sc = function (v) { var r = v.slice ? v.slice(0) : v; r[0] *= sx; r[1] *= sy; return r; };
  if (p.numKeys) for (var k = 1; k <= p.numKeys; k++) p.setValueAtKey(k, sc(p.keyValue(k)));
  else p.setValue(sc(p.value));
}
var VK_Y = { top: 0.1, upper: 0.28, center: 0.5, lower: 0.66, bottom: 0.78 };
function vk_placeSub(c, l, place, h, nudge) {
  var ap = l.property("Anchor Point"), pos = l.property("Position");
  if (ap.numKeys || pos.numKeys || pos.dimensionsSeparated) return;
  var r = l.sourceRectAtTime((l.inPoint + l.outPoint) / 2, false), old = ap.value;
  var ax = r.left + r.width / 2; if (h === "left") ax = r.left; else if (h === "right") ax = r.left + r.width;
  var na = [ax, r.top + r.height / 2];
  ap.setValue(old.length > 2 ? [na[0], na[1], old[2]] : na);
  var x = h === "left" ? c.width * 0.08 : (h === "right" ? c.width * 0.92 : c.width / 2);
  var fy = VK_Y[place]; if (fy === undefined) fy = 0.78;
  var y = c.height * fy + c.height * (nudge || 0) / 100, pv = pos.value;
  pos.setValue(pv.length > 2 ? [x, y, pv[2]] : [x, y]);
}
function vk_copyTpl(c, a, cap, off, o) {
  o = o || {};
  var place = o.place || "keep", src = a.layer, sc = a.comp, par = src.parent, lk = src.locked;
  try {
    src.locked = false;
    if (par) src.parent = null;
    src.copyToComp(c);
  } finally {
    try { if (par) src.parent = par; src.locked = lk; } catch (e0) {}
  }
  var l = c.layer(1);
  try { l.locked = false; l.enabled = true; l.solo = false; l.shy = false; } catch (e1) {}
  vk_setText(l, cap.t);
  if (o.track) { try { var sp = l.property("Source Text"), d1 = sp.value; d1.tracking = o.track; sp.setValue(d1); } catch (e3) {} }
  l.startTime += off + cap.s - l.inPoint;
  l.outPoint = off + cap.e;
  try {
    if (place === "keep") {
      if (sc.width !== c.width || sc.height !== c.height) vk_scalePos(l.property("Position"), c.width / sc.width, c.height / sc.height);
      var pp = l.property("Position");
      if (o.nudge && !pp.numKeys && !pp.dimensionsSeparated) { var pv0 = pp.value; pp.setValue(pv0.length > 2 ? [pv0[0], pv0[1] + c.height * o.nudge / 100, pv0[2]] : [pv0[0], pv0[1] + c.height * o.nudge / 100]); }
    } else vk_placeSub(c, l, place, o.h || "center", o.nudge || 0);
  } catch (e2) {}
  vk_fixExpr(l);
  return l;
}
/* Safe zone guide: a 1080x1920 app-screen overlay (top bar, follow / like / comment / share
   column, caption, nav bar, red unsafe areas). Press once to show, again to remove. */
function vk_guideItem(find) {
  for (var i = 1; i <= app.project.numItems; i++) {
    var it = app.project.item(i);
    if (it instanceof FootageItem && it.name === "VK Safe zone guide") return it;
  }
  return null;
}
function vk_compSize() { var c = vk_comp(); return c ? c.width + "x" + c.height : ""; }
function vk_clearGuide(c) {
  var i, L, had = 0, item;
  for (i = c.numLayers; i >= 1; i--) {
    L = c.layer(i);
    if (L.name === "VK Safe zone") { try { L.locked = false; } catch (e0) {} L.remove(); had++; }
  }
  item = vk_guideItem();
  try { if (item && item.usedIn.length === 0) item.remove(); } catch (e1) {}
  return had;
}
function vk_hideGuide() {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  app.beginUndoGroup("VK Safe zone");
  try { return vk_clearGuide(c) ? "Safe zone guide hidden" : "No guide in this comp"; } finally { app.endUndoGroup(); }
}
function vk_showGuide(path, label) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  var f = new File(path);
  if (!f.exists) return "Guide image is missing. Reinstall VK Tools.";
  app.beginUndoGroup("VK Safe zone");
  try {
    vk_clearGuide(c);
    var io = new ImportOptions(f); io.importAs = ImportAsType.FOOTAGE;
    var item = app.project.importFile(io); item.name = "VK Safe zone guide";
    var L = c.layers.add(item);
    L.name = "VK Safe zone";
    L.moveToBeginning();
    try { L.startTime = 0; L.outPoint = c.duration; } catch (e2) {}
    var s = Math.min(c.width / item.width, c.height / item.height) * 100;
    L.property("Scale").setValue([s, s]);
    L.property("Position").setValue([c.width / 2, c.height / 2]);
    L.guideLayer = true;
    try { L.locked = true; } catch (e3) {}
    return label + " safe zone on" + (Math.abs(c.width / c.height - item.width / item.height) > 0.02 ? " (fitted inside your comp)" : "");
  } finally { app.endUndoGroup(); }
}
function vk_tiktok(name, root) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  var sel = c.selectedLayers, i, n = 0;
  app.beginUndoGroup("VK TikTok");
  if (name === "punch") {
    sel.sort(function (a, b) { return a.inPoint - b.inPoint; });
    for (i = 1; i < sel.length; i += 2) {
      var sc = sel[i].property("Scale"); if (!sc || sc.numKeys) continue;
      var v = sc.value; v[0] *= 1.15; v[1] *= 1.15; sc.setValue(v); n++;
    }
  } else for (i = 1; i <= c.numLayers; i++) {
    var L = c.layer(i); if (!(L instanceof TextLayer) || L.name.indexOf("SUB ") !== 0) continue;
    var q = L.property("Scale"); if (q.numKeys) continue;
    var b = q.value, t = L.inPoint, f = c.frameDuration;
    q.setValueAtTime(t, [b[0] * 0.7, b[1] * 0.7, b[2]]); q.setValueAtTime(t + 3 * f, [b[0] * 1.1, b[1] * 1.1, b[2]]); q.setValueAtTime(t + 5 * f, b); n++;
  }
  app.endUndoGroup();
  return n ? "Done: " + n + " layer(s)" : "Nothing to change. Check your selection or captions.";
}

/* ================= v1.13 Motion, Keys, Align, Silence, Export ================= */
function vk_pick(g, names) { for (var i = 0; i < names.length; i++) { try { var p = g.property(names[i]); if (p) return p; } catch (e) {} } return null; }
function vk_layerOf(p) { return p.propertyGroup(p.propertyDepth); }
function vk_slider(L, name, val) {
  var fx = L.property("ADBE Effect Parade"), e = fx.property(name);
  if (!e) { e = fx.addProperty("ADBE Slider Control"); e.name = name; e.property(1).setValue(val); }
  return e;
}
function vk_targets(c, defName) {
  var out = [], sp = c.selectedProperties, i;
  for (i = 0; i < sp.length; i++) if (sp[i].propertyType === PropertyType.PROPERTY && sp[i].canSetExpression) out.push(sp[i]);
  if (!out.length && defName) {
    var ls = c.selectedLayers;
    for (i = 0; i < ls.length; i++) { try { var q = ls[i].property(defName); if (q && q.canSetExpression) out.push(q); } catch (e) {} }
  }
  return out;
}
var VK_EX = {
  wiggle: { def: "Position", sl: [["VK Wiggle Freq", 3], ["VK Wiggle Amount", 30]], ex: 'wiggle(effect("VK Wiggle Freq")("Slider"), effect("VK Wiggle Amount")("Slider"))' },
  "float": { def: "Position", sl: [["VK Float Amount", 14], ["VK Float Speed", 1]], ex: 'a = effect("VK Float Amount")("Slider"); s = effect("VK Float Speed")("Slider"); d = [Math.sin(time * s * 1.3) * a * 0.5, Math.sin(time * s * 2) * a, 0]; value + d.slice(0, value.length)' },
  swing: { def: "Rotation", sl: [["VK Swing Angle", 12], ["VK Swing Speed", 0.6]], ex: 'a = effect("VK Swing Angle")("Slider"); s = effect("VK Swing Speed")("Slider"); value + Math.sin(time * s * Math.PI * 2) * a' },
  pulse: { def: "Scale", sl: [["VK Pulse Amount", 6], ["VK Pulse Speed", 0.8]], ex: 'a = effect("VK Pulse Amount")("Slider"); s = effect("VK Pulse Speed")("Slider"); value * (1 + Math.sin(time * s * Math.PI * 2) * a / 100)' },
  bounce: { def: "", keys: 2, sl: [["VK Bounce Amount", 6], ["VK Bounce Freq", 3], ["VK Bounce Decay", 5]], ex: 'amp = effect("VK Bounce Amount")("Slider") / 100; freq = effect("VK Bounce Freq")("Slider"); decay = effect("VK Bounce Decay")("Slider"); n = 0; if (numKeys > 0) { n = nearestKey(time).index; if (key(n).time > time) n--; } if (n > 0) { t = time - key(n).time; v = velocityAtTime(key(n).time - 0.001); value + v * amp * Math.sin(freq * t * 2 * Math.PI) / Math.exp(decay * t); } else { value }' },
  delay: { def: "Position", tx: true, sl: [["VK Delay Frames", 4]], ex: 'd = effect("VK Delay Frames")("Slider") * thisComp.frameDuration; thisComp.layer(index - 1).transform(thisProperty.name).valueAtTime(time - d)' },
  loop: { def: "", keys: 2, sl: [], ex: 'loopOut("cycle")' },
  pingpong: { def: "", keys: 2, sl: [], ex: 'loopOut("pingpong")' }
};
function vk_expr(name) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  var t, i, j, n = 0, skipped = 0, bad = 0;
  if (name === "clear") {
    t = vk_targets(c, "");
    if (!t.length) return "Select the properties to clear first.";
    app.beginUndoGroup("VK Clear expressions");
    for (i = 0; i < t.length; i++) { try { if (t[i].expression !== "") { t[i].expression = ""; n++; } } catch (e) {} }
    app.endUndoGroup();
    return n ? "Removed " + n + " expression(s)" : "Nothing to remove on the selection.";
  }
  var def = VK_EX[name]; if (!def) return "Unknown preset.";
  t = vk_targets(c, def.def);
  if (!t.length) return def.keys ? "Select a property that has keyframes first." : "Select a layer or a property first.";
  app.beginUndoGroup("VK " + name);
  try {
    for (i = 0; i < t.length; i++) {
      var p = t[i];
      if (def.keys && p.numKeys < def.keys) { skipped++; continue; }
      if (def.tx && !(p.parentProperty && p.parentProperty.matchName === "ADBE Transform Group")) { skipped++; continue; }
      var L = vk_layerOf(p);
      for (j = 0; j < def.sl.length; j++) vk_slider(L, def.sl[j][0], def.sl[j][1]);
      p.expression = def.ex; n++;
      try { if (p.expressionError) bad++; } catch (e2) {}
    }
  } catch (e) { app.endUndoGroup(); return "Error: " + e.toString(); }
  app.endUndoGroup();
  if (!n) return def.keys ? "Those properties need 2 or more keyframes." : "That preset only works on Position, Scale, Rotation or Opacity.";
  return "Added to " + n + " propert" + (n > 1 ? "ies" : "y") + (def.sl.length ? ". Tweak the sliders in Effect Controls." : "") + (bad ? " Check the expression error." : "") + (skipped ? " Skipped " + skipped + "." : "");
}

function vk_easeKey(p, k) {
  var d = p.keyInTemporalEase(k).length, a = [], i;
  for (i = 0; i < d; i++) a.push(new KeyframeEase(0, 33.3333));
  p.setInterpolationTypeAtKey(k, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
  p.setTemporalEaseAtKey(k, a, a);
}
function vk_remap(p, mode) {
  var ks = p.selectedKeys, d = [], i, k, t0, t1;
  if (ks.length < 2) return 0;
  for (i = 0; i < ks.length; i++) {
    k = ks[i];
    d.push({ t: p.keyTime(k), v: p.keyValue(k), ii: p.keyInInterpolationType(k), oi: p.keyOutInterpolationType(k), ie: p.keyInTemporalEase(k), oe: p.keyOutTemporalEase(k) });
  }
  t0 = d[0].t; t1 = d[d.length - 1].t;
  for (i = ks.length - 1; i >= 0; i--) p.removeKey(ks[i]);
  for (i = 0; i < d.length; i++) {
    var o = d[i], rev = mode === "reverse";
    var nt = rev ? t0 + t1 - o.t : (mode === "slow" ? t0 + (o.t - t0) * 2 : t0 + (o.t - t0) / 2);
    var idx = p.addKey(nt); p.setValueAtKey(idx, o.v);
    try {
      p.setInterpolationTypeAtKey(idx, rev ? o.oi : o.ii, rev ? o.ii : o.oi);
      p.setTemporalEaseAtKey(idx, rev ? o.oe : o.ie, rev ? o.ie : o.oe);
    } catch (e) {}
  }
  return d.length;
}
function vk_keys(act) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  var sp = c.selectedProperties, i, j, n = 0, p, ks;
  app.beginUndoGroup("VK Keys " + act);
  try {
    for (i = 0; i < sp.length; i++) {
      p = sp[i]; if (p.propertyType !== PropertyType.PROPERTY || !p.selectedKeys.length) continue;
      ks = p.selectedKeys;
      if (act === "reverse" || act === "slow" || act === "fast") { n += vk_remap(p, act) ? 1 : 0; continue; }
      for (j = 0; j < ks.length; j++) {
        if (act === "ease") vk_easeKey(p, ks[j]);
        else if (act === "linear") p.setInterpolationTypeAtKey(ks[j], KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
        else if (act === "hold") p.setInterpolationTypeAtKey(ks[j], KeyframeInterpolationType.HOLD, KeyframeInterpolationType.HOLD);
      }
      n++;
    }
  } catch (e) { app.endUndoGroup(); return "Error: " + e.toString(); }
  app.endUndoGroup();
  if (!n) return (act === "reverse" || act === "slow" || act === "fast") ? "Select 2 or more keyframes on a property first." : "Select some keyframes first.";
  return "Done on " + n + " propert" + (n > 1 ? "ies" : "y");
}

/* When each letter / word / line should appear, in comp time. words = [[start,end],...] in seconds of the audio, one per spoken word. */
function vk_unitTimes(text, words, by, off, capS, capE, secs) {
  var toks = String(text).match(/\S+/g) || [], n = toks.length, T = [], i, j, w;
  var ws = [];
  if (words && words.length === n) { for (i = 0; i < n; i++) ws.push([words[i][0], Math.max(words[i][1], words[i][0] + 0.05)]); }
  else { var span = Math.max(0.2, capE - capS); for (i = 0; i < n; i++) ws.push([capS + span * i / Math.max(1, n), capS + span * (i + 1) / Math.max(1, n)]); }
  if (!n) return null;
  var d = Math.max(0.06, Math.min(0.25, (secs || 0.6) * 0.3));
  if (by === 4) T.push(off + ws[0][0]);
  else if (by === 3) { for (i = 0; i < n; i++) T.push(off + ws[i][0]); }
  else {
    /* letters: spread each word's letters across the time it takes to say it */
    var pos = 0, str = String(text), m, re = /\S+/g, wi = 0, last = off + ws[0][0];
    while ((m = re.exec(str)) !== null) {
      for (j = pos; j < m.index; j++) T.push(last);          /* spaces and line breaks */
      w = ws[Math.min(n - 1, wi)]; wi++;
      var len = m[0].length, dur = Math.max(0.05, (w[1] - w[0]) * 0.85);
      for (j = 0; j < len; j++) T.push(off + w[0] + dur * j / len);
      last = off + w[0] + dur;
      pos = m.index + len;
    }
    for (j = pos; j < str.length; j++) T.push(last);
  }
  return { t: T, d: d };
}

/* Reveal driven by an expression selector: every unit's own time decides when it shows up, so nothing drifts away from the voice. */
function vk_syncSelector(an, sync, by, kind) {
  var sels = an.property("ADBE Text Selectors"), k;
  for (k = sels.numProperties; k >= 1; k--) { try { sels.property(k).remove(); } catch (e0) {} }
  var ex = sels.addProperty("ADBE Text Expressible Selector");
  var amt = ex.property("ADBE Text Expressible Amount");
  for (k = 1; k <= ex.numProperties; k++) {
    var q = ex.property(k);
    if (q.name === "Based On" || q.matchName === "ADBE Text Range Type2" || q.matchName === "ADBE Text Expressible Type") { try { q.setValue(by); } catch (e1) {} }
  }
  var arr = [], i; for (i = 0; i < sync.t.length; i++) arr.push(Math.round(sync.t[i] * 1000) / 1000);
  var head = "var T=[" + arr.join(",") + "];var i=Math.min(Math.max(textIndex,1),T.length)-1;";
  amt.expression = kind === "type"
    ? head + "time>=T[i]?0:100;"
    : head + "100-ease(time,T[i],T[i]+" + sync.d + ",0,100);";
  return amt;
}

function vk_animText(L, kind, by, secs, order, out, fadeLen, sync) {
  var step = "start";
  try {
    step = "animators";
    var anims = L.property("ADBE Text Properties").property("ADBE Text Animators"), k;
    for (k = anims.numProperties; k >= 1; k--) { try { if (anims.property(k).name.indexOf("VK ") === 0) anims.property(k).remove(); } catch (e00) {} }
    step = "add animator";
    var an = anims.addProperty("ADBE Text Animator");
    an.name = "VK " + kind;
    step = "animator properties";
    var pr = an.property("ADBE Text Animator Properties");
    if (kind === "pop") pr.addProperty("ADBE Text Scale 3D").setValue([0, 0, 0]);
    if (kind === "rise") pr.addProperty("ADBE Text Position 3D").setValue([0, 70, 0]);
    if (kind === "drop") pr.addProperty("ADBE Text Position 3D").setValue([0, -70, 0]);
    pr.addProperty("ADBE Text Opacity").setValue(0);
    step = "range selector";
    var sels = an.property("ADBE Text Selectors"), synced = false;
    if (sync && sync.t && sync.t.length) {
      step = "speech sync";
      try { vk_syncSelector(an, sync, by, kind); synced = true; } catch (eS) { synced = false; try { for (var q = sels.numProperties; q >= 1; q--) sels.property(q).remove(); } catch (eS2) {} }
      step = "range selector";
    }
    if (!synced) {
    if (!sels.numProperties) sels.addProperty("ADBE Text Selector");
    var rs = sels.property(1);
    step = "selector settings";
    var adv = null; try { adv = rs.property("ADBE Text Range Advanced"); } catch (e0) {}
    var ty = vk_pick(rs, ["ADBE Text Range Type2"]) || (adv ? vk_pick(adv, ["ADBE Text Range Type2"]) : null); if (ty) try { ty.setValue(by); } catch (e1) {}
    if (kind === "type") { var sm = vk_pick(rs, ["ADBE Text Selector Smoothness"]) || (adv ? vk_pick(adv, ["ADBE Text Selector Smoothness"]) : null); if (sm) try { sm.setValue(0); } catch (e2) {} }
    if (order === "rand") { var rn = vk_pick(rs, ["ADBE Text Randomize Order"]) || (adv ? vk_pick(adv, ["ADBE Text Randomize Order"]) : null); if (rn) try { rn.setValue(1); } catch (e5) {} }
    step = "keyframes";
    var t0 = L.inPoint, st = vk_pick(rs, ["ADBE Text Percent Start", "ADBE Text Index Start", "Start"]);
    if (!st) throw "Could not find the text range selector.";
    var en = order === "back" ? vk_pick(rs, ["ADBE Text Percent End", "ADBE Text Index End", "End"]) : null;
    if (en) { en.setValueAtTime(t0, 100); en.setValueAtTime(t0 + secs, 0); }
    else { st.setValueAtTime(t0, 0); st.setValueAtTime(t0 + secs, 100); }
    if (kind !== "type") { var ek = en || st; try { vk_easeKey(ek, 1); vk_easeKey(ek, 2); } catch (eE) {} }
    }
    step = "fade out";
    if (out === "fade" || out === "fadeup") {
      var fd = Math.min(fadeLen > 0 ? fadeLen : 0.25, (L.outPoint - L.inPoint) / 2), tg = L.property("ADBE Transform Group");
      var op = tg.property("ADBE Opacity");
      if (!op.numKeys && !op.expression) { var ov = op.value; op.setValueAtTime(L.outPoint - fd, ov); op.setValueAtTime(L.outPoint, 0); try { vk_easeKey(op, 1); vk_easeKey(op, 2); } catch (eO) {} }
      if (out === "fadeup") {
        var ps = tg.property("ADBE Position");
        if (!ps.numKeys && !ps.expression && !ps.dimensionsSeparated) {
          var pv = ps.value, dy = L.containingComp.height * 0.012;
          ps.setValueAtTime(L.outPoint - fd, pv); ps.setValueAtTime(L.outPoint, pv.length > 2 ? [pv[0], pv[1] - dy, pv[2]] : [pv[0], pv[1] - dy]);
          try { vk_easeKey(ps, 1); vk_easeKey(ps, 2); } catch (eP) {}
        }
      }
    }
  } catch (eA) { throw "[" + step + "] " + eA.toString(); }
}
function vk_textAnim(kind, by, secs, order, out, fadeLen) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  var sel = c.selectedLayers, i, n = 0;
  app.beginUndoGroup("VK Text " + kind);
  try {
    for (i = 0; i < sel.length; i++) {
      var L = sel[i]; if (!(L instanceof TextLayer)) continue;
      vk_animText(L, kind, by, Math.min(secs, Math.max(0.1, (L.outPoint - L.inPoint) * 0.8)), order, out, fadeLen);
      n++;
    }
  } catch (e) { app.endUndoGroup(); return "Error: " + e.toString(); }
  app.endUndoGroup();
  return n ? "Added to " + n + " text layer(s)" : "Select a text layer first.";
}
function vk_animExisting(kind, by, secs, order, out, fadeLen) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  var subs = [], i, n = 0, bad = 0;
  for (i = 1; i <= c.numLayers; i++) { var L = c.layer(i); if (L instanceof TextLayer && L.name.indexOf("SUB ") === 0) subs.push(L); }
  if (!subs.length) return "No subtitles in this comp yet. Make some first.";
  app.beginUndoGroup("VK Subtitle reveal");
  for (i = 0; i < subs.length; i++) {
    var lk = subs[i].locked;
    try { subs[i].locked = false; vk_animText(subs[i], kind, by, Math.min(secs, Math.max(0.1, (subs[i].outPoint - subs[i].inPoint) * 0.8)), order, out, fadeLen); n++; } catch (e) { bad++; }
    try { subs[i].locked = lk; } catch (e1) {}
  }
  app.endUndoGroup();
  return "Reveal added to " + n + " subtitles" + (bad ? " (" + bad + " failed)" : "");
}
function vk_counter(to, secs) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  var sel = c.selectedLayers, i, n = 0;
  app.beginUndoGroup("VK Counter");
  try {
    for (i = 0; i < sel.length; i++) {
      var L = sel[i]; if (!(L instanceof TextLayer)) continue;
      var s = vk_slider(L, "VK Count", 0).property(1);
      s.setValueAtTime(L.inPoint, 0); s.setValueAtTime(L.inPoint + secs, to);
      vk_easeKey(s, 1); vk_easeKey(s, 2);
      L.property("Source Text").expression = 'n = Math.round(effect("VK Count")("Slider")); n.toString().replace(/\\B(?=(\\d{3})+(?!\\d))/g, ",")';
      n++;
    }
  } catch (e) { app.endUndoGroup(); return "Error: " + e.toString(); }
  app.endUndoGroup();
  return n ? "Counter added to " + n + " text layer(s)" : "Select a text layer first.";
}

function vk_align(mode) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  var sel = c.selectedLayers, i, n = 0, skip = 0;
  if (!sel.length) return "Select the layers to align.";
  app.beginUndoGroup("VK Align " + mode);
  for (i = 0; i < sel.length; i++) {
    var L = sel[i];
    try {
      if (L.locked || L instanceof CameraLayer || L instanceof LightLayer) { skip++; continue; }
      var ps = L.property("Position");
      if (ps.dimensionsSeparated || ps.numKeys) { skip++; continue; }
      var rr = L.sourceRectAtTime(c.time, false), ap = L.property("Anchor Point").value, sc = L.property("Scale").value, pos = ps.value;
      var left = pos[0] + (rr.left - ap[0]) * sc[0] / 100, right = left + rr.width * sc[0] / 100;
      var top = pos[1] + (rr.top - ap[1]) * sc[1] / 100, bottom = top + rr.height * sc[1] / 100;
      if (mode === "left") pos[0] -= left;
      else if (mode === "right") pos[0] += c.width - right;
      else if (mode === "hcenter") pos[0] += c.width / 2 - (left + right) / 2;
      else if (mode === "top") pos[1] -= top;
      else if (mode === "bottom") pos[1] += c.height - bottom;
      else if (mode === "vcenter") pos[1] += c.height / 2 - (top + bottom) / 2;
      ps.setValue(pos); n++;
    } catch (e) { skip++; }
  }
  app.endUndoGroup();
  return n ? "Aligned " + n + " layer(s)" + (skip ? ", skipped " + skip + " (keyed, locked or split position)" : "") : "No layers could be aligned. Keyed or locked layers are skipped.";
}

function vk_silence(json, mode) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  var L = c.selectedLayers[0]; if (!L) return "Select the layer first.";
  var d = eval("(" + json + ")"), sil = d.s, pad = d.pad || 0, a = L.inPoint, b = L.outPoint, keep = [], cur = a, i;
  if (mode === "mark") {
    var mp = L.property("Marker"), m = 0;
    app.beginUndoGroup("VK Mark silences");
    for (i = 0; i < sil.length; i++) { var mt = L.startTime + sil[i][0]; if (mt >= a && mt <= b) { mp.setValueAtTime(mt, new MarkerValue("Pause")); m++; } }
    app.endUndoGroup();
    return "Marked " + m + " pause(s) on the layer";
  }
  for (i = 0; i < sil.length; i++) {
    var s = L.startTime + sil[i][0] + pad, e = L.startTime + sil[i][1] - pad;
    if (e <= s || e < a || s > b) continue;
    if (s < a) s = a; if (e > b) e = b;
    if (s > cur + 0.02) keep.push([cur, s]);
    if (e > cur) cur = e;
  }
  if (b > cur + 0.02) keep.push([cur, b]);
  if (!keep.length) return "Everything counts as silence at that threshold. Lower it a bit.";
  if (keep.length === 1 && keep[0][0] <= a + 0.02 && keep[0][1] >= b - 0.02) return "No pauses long enough to cut.";
  app.beginUndoGroup("VK Remove silence");
  try {
    var t = a, saved = 0;
    for (i = 0; i < keep.length; i++) {
      var cp = L.duplicate(); cp.inPoint = keep[i][0]; cp.outPoint = keep[i][1];
      cp.startTime += t - keep[i][0]; t += keep[i][1] - keep[i][0];
    }
    saved = (b - a) - (t - a); L.remove();
  } catch (x) { app.endUndoGroup(); return "Silence cut failed: " + x.toString(); }
  app.endUndoGroup();
  return "Cut " + keep.length + " clip(s), removed " + (Math.round(saved * 10) / 10) + "s of silence";
}

function vk_reformat(w, h, fit, tag) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  app.beginUndoGroup("VK Reformat");
  try {
    var nc = app.project.items.addComp(c.name + " " + tag, w, h, 1, c.duration, c.frameRate);
    var l = nc.layers.add(c), k = fit === "fit" ? Math.min(w / c.width, h / c.height) : Math.max(w / c.width, h / c.height);
    l.property("Scale").setValue([k * 100, k * 100]);
    nc.openInViewer(); app.endUndoGroup();
    return "Made " + nc.name + " (" + w + "x" + h + ")";
  } catch (e) { app.endUndoGroup(); return "Reformat failed: " + e.toString(); }
}
function vk_render(kind) {
  var c = vk_comp(); if (!c) return "Open a comp first.";
  try {
    var rq = app.project.renderQueue;
    if (kind === "ame") {
      if (!app.project.file) return "Save your project first, Media Encoder needs it.";
      rq.items.add(c); rq.queueInAME(false); return "Sent " + c.name + " to Media Encoder";
    }
    rq.items.add(c); return "Added " + c.name + " to the Render Queue";
  } catch (e) { return "Render failed: " + e.toString(); }
}
