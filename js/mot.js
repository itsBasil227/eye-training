/* نمط تتبع عدة أهداف: فيزياء الدوائر والجولات. منطق بدون رسم. */
(function () {
  var ET = (window.ET = window.ET || {});
  var MAX_SUBSTEP = 1 / 240;

  /**
   * MotField: دوائر بنفس السرعة تتحرك وترتد عن الحواف وعن بعضها.
   * لا تتداخل (مسافة دنيا minGap بين الحواف) ولا تخرج من المنطقة.
   */
  function MotField(o) {
    this.n = o.balls;
    this.r = o.ballRadius;
    this.gap = o.minGap;
    this.pad = o.edgePadding;
    this.topInset = o.topInset || 0;       // منطقة محجوزة للنص أعلى الشاشة
    this.bottomInset = o.bottomInset || 0; // منطقة محجوزة للتلميحات أسفل الشاشة
    this.rng = o.rng || Math.random;
    this.speed = 0;
    this.w = 0; this.h = 0;
    this.balls = [];
  }

  MotField.prototype.setArea = function (w, h) {
    this.w = w; this.h = h;
    if (this.balls.length) {
      this._clampAll();
      this._separate(20);
    }
  };

  MotField.prototype._bounds = function () {
    var m = this.r + this.pad;
    var y0 = m + this.topInset;
    return { x0: m, y0: y0, x1: Math.max(m, this.w - m), y1: Math.max(y0, this.h - m - this.bottomInset) };
  };

  // توزيع عشوائي بدون تداخل
  MotField.prototype.place = function (speed) {
    this.speed = speed;
    var b = this._bounds(), minD = 2 * this.r + this.gap;
    this.balls = [];
    for (var i = 0; i < this.n; i++) {
      var p = null;
      for (var tries = 0; tries < 2000 && !p; tries++) {
        var c = { x: b.x0 + this.rng() * (b.x1 - b.x0), y: b.y0 + this.rng() * (b.y1 - b.y0) };
        var ok = true;
        for (var j = 0; j < this.balls.length; j++) {
          if (Math.hypot(c.x - this.balls[j].x, c.y - this.balls[j].y) < minD) { ok = false; break; }
        }
        if (ok) p = c;
      }
      if (!p) p = { x: b.x0 + this.rng() * (b.x1 - b.x0), y: b.y0 + this.rng() * (b.y1 - b.y0) };
      var a = this.rng() * Math.PI * 2;
      this.balls.push({ x: p.x, y: p.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed });
    }
    this._separate(50);
  };

  MotField.prototype.setSpeed = function (speed) {
    this.speed = speed;
    this._normalize();
  };

  MotField.prototype.step = function (dt) {
    if (dt <= 0) return;
    var n = Math.ceil(dt / MAX_SUBSTEP);
    var h = dt / n;
    for (var s = 0; s < n; s++) this._substep(h);
  };

  MotField.prototype._substep = function (h) {
    var B = this.balls, b = this._bounds(), i;
    for (i = 0; i < B.length; i++) {
      B[i].x += B[i].vx * h;
      B[i].y += B[i].vy * h;
    }
    this._wallBounce(b);
    this._collide();
    this._separate(4);
    this._normalize();
  };

  MotField.prototype._wallBounce = function (b) {
    for (var i = 0; i < this.balls.length; i++) {
      var p = this.balls[i];
      if (p.x < b.x0) { p.x = b.x0; p.vx = Math.abs(p.vx); }
      if (p.x > b.x1) { p.x = b.x1; p.vx = -Math.abs(p.vx); }
      if (p.y < b.y0) { p.y = b.y0; p.vy = Math.abs(p.vy); }
      if (p.y > b.y1) { p.y = b.y1; p.vy = -Math.abs(p.vy); }
    }
  };

  // تصادم مرن بين كتل متساوية: تبادل المركبة على خط المركزين
  MotField.prototype._collide = function () {
    var B = this.balls, minD = 2 * this.r + this.gap;
    for (var i = 0; i < B.length; i++) {
      for (var j = i + 1; j < B.length; j++) {
        var a = B[i], c = B[j];
        var dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
        if (d >= minD || d === 0) continue;
        var nx = dx / d, ny = dy / d;
        var rel = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
        if (rel > 0) { // يقتربان
          a.vx -= rel * nx; a.vy -= rel * ny;
          c.vx += rel * nx; c.vy += rel * ny;
        }
      }
    }
  };

  // دفع الدوائر المتداخلة بعيدًا عن بعض مع البقاء داخل الحدود
  MotField.prototype._separate = function (iters) {
    var B = this.balls, minD = 2 * this.r + this.gap, b = this._bounds();
    for (var k = 0; k < iters; k++) {
      var moved = false;
      for (var i = 0; i < B.length; i++) {
        for (var j = i + 1; j < B.length; j++) {
          var a = B[i], c = B[j];
          var dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
          if (d >= minD) continue;
          if (d === 0) { dx = 1; dy = 0; d = 1; }
          var push = (minD - d) / 2 + 1e-6;
          var nx = dx / d, ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          c.x += nx * push; c.y += ny * push;
          moved = true;
        }
      }
      this._clampAll(b);
      if (!moved) break;
    }
  };

  MotField.prototype._clampAll = function (b) {
    b = b || this._bounds();
    for (var i = 0; i < this.balls.length; i++) {
      var p = this.balls[i];
      p.x = Math.min(Math.max(p.x, b.x0), b.x1);
      p.y = Math.min(Math.max(p.y, b.y0), b.y1);
    }
  };

  // كل الدوائر بنفس السرعة المطلوبة (تبقى الصعوبة ثابتة بعد التصادمات)
  MotField.prototype._normalize = function () {
    for (var i = 0; i < this.balls.length; i++) {
      var p = this.balls[i], v = Math.hypot(p.vx, p.vy);
      if (v < 1e-9) {
        var a = this.rng() * Math.PI * 2;
        p.vx = Math.cos(a); p.vy = Math.sin(a); v = 1;
      }
      p.vx *= this.speed / v; p.vy *= this.speed / v;
    }
  };

  // أصغر مسافة بين حافتين، وهل كل الدوائر داخل الحدود (للاختبار)
  MotField.prototype.check = function () {
    var B = this.balls, b = this._bounds(), minEdge = Infinity, inside = true;
    for (var i = 0; i < B.length; i++) {
      var p = B[i];
      if (p.x < b.x0 - 1e-6 || p.x > b.x1 + 1e-6 || p.y < b.y0 - 1e-6 || p.y > b.y1 + 1e-6) inside = false;
      for (var j = i + 1; j < B.length; j++) {
        minEdge = Math.min(minEdge, Math.hypot(p.x - B[j].x, p.y - B[j].y) - 2 * this.r);
      }
    }
    return { minEdge: minEdge, inside: inside };
  };

  // رقم الدائرة عند نقطة أو -1
  MotField.prototype.hit = function (x, y) {
    for (var i = 0; i < this.balls.length; i++) {
      if (Math.hypot(x - this.balls[i].x, y - this.balls[i].y) <= this.r + this.gap / 2) return i;
    }
    return -1;
  };

  /**
   * MotSession: 10 جولات. كل جولة: تمييز ← حركة ← اختيار ← عرض الإجابة.
   * phase: 'highlight' | 'move' | 'select' | 'feedback' | 'done'
   */
  function MotSession(o) {
    this.o = o;
    this.rng = o.rng || Math.random;
    this.difficulty = o.difficulty;
    this.field = new MotField({
      balls: o.balls, ballRadius: o.ballRadius, minGap: o.minGap,
      edgePadding: o.edgePadding, topInset: o.topInset, bottomInset: o.bottomInset, rng: this.rng
    });
    this.rounds = [];
    this.phase = 'idle';
    this.t = 0;
    this.done = false;
    this.startLevel = this.difficulty.level();
  }

  MotSession.prototype.setArea = function (w, h) {
    this.field.setArea(w, h);
    if (this.phase === 'idle') this._startRound();
  };

  MotSession.prototype._params = function () {
    var p = this.difficulty.params();
    // سرعة يدوية (fixedSpeed) تتجاوز سرعة المستوى؛ عدد الأهداف يبقى حسب المستوى
    var speed = this.o.fixedSpeed || p.speed;
    return { speed: Math.min(speed, this.o.maxSpeed || Infinity), targets: p.targets };
  };

  MotSession.prototype._startRound = function () {
    var p = this._params();
    this.field.place(p.speed);
    var idx = [];
    for (var i = 0; i < this.field.n; i++) idx.push(i);
    for (i = idx.length - 1; i > 0; i--) { // خلط
      var j = Math.floor(this.rng() * (i + 1)), tmp = idx[i]; idx[i] = idx[j]; idx[j] = tmp;
    }
    this.current = {
      level: this.difficulty.level(),
      speed: p.speed,
      targets: idx.slice(0, p.targets),
      selected: [],
      correct: 0,
      perfect: false
    };
    this.phase = 'highlight';
    this.t = 0;
  };

  MotSession.prototype.isTarget = function (i) {
    return this.current && this.current.targets.indexOf(i) !== -1;
  };
  MotSession.prototype.isSelected = function (i) {
    return this.current && this.current.selected.indexOf(i) !== -1;
  };

  MotSession.prototype.update = function (dt) {
    if (this.done || dt <= 0) return;
    this.t += dt;
    if (this.phase === 'highlight') {
      if (this.t >= this.o.highlightTime) { this.phase = 'move'; this.t = 0; }
    } else if (this.phase === 'move') {
      var over = this.t - this.o.moveTime;
      this.field.step(over > 0 ? dt - over : dt); // لا تتحرك أكثر من 8 ثوانٍ بالضبط
      if (over >= 0) { this.phase = 'select'; this.t = 0; }
    } else if (this.phase === 'feedback') {
      if (this.t >= this.o.feedbackTime) {
        if (this.rounds.length >= this.o.rounds) { this.phase = 'done'; this.done = true; }
        else this._startRound();
      }
    }
  };

  // أرقام الاختيار بالكيبورد: الرقم 1 لأقصى دائرة يسارًا ثم بالترتيب يمينًا (مثل صف الأرقام)
  MotSession.prototype.selectLabels = function () {
    if (this.phase !== 'select' && this.phase !== 'feedback') return null;
    if (!this.current.labels) {
      var B = this.field.balls, idx = [];
      for (var i = 0; i < B.length; i++) idx.push(i);
      idx.sort(function (a, b) { return (B[a].x - B[b].x) || (B[a].y - B[b].y); });
      this.current.labels = idx; // labels[n-1] = رقم الدائرة
    }
    return this.current.labels;
  };

  // اختيار بالرقم (1..عدد الدوائر)
  MotSession.prototype.selectNumber = function (n) {
    var L = this.selectLabels();
    if (!L || this.phase !== 'select' || n < 1 || n > L.length) return false;
    return this.select(L[n - 1]);
  };

  // اختيار/إلغاء اختيار دائرة. ينتهي الاختيار عند اختيار عدد الأهداف.
  MotSession.prototype.select = function (i) {
    if (this.phase !== 'select' || i < 0 || i >= this.field.n) return false;
    var c = this.current, k = c.selected.indexOf(i);
    if (k !== -1) { c.selected.splice(k, 1); return true; }
    c.selected.push(i);
    if (c.selected.length === c.targets.length) this._finishRound();
    return true;
  };

  MotSession.prototype._finishRound = function () {
    var c = this.current, self = this;
    c.correct = c.selected.filter(function (i) { return self.isTarget(i); }).length;
    c.perfect = c.correct === c.targets.length;
    this.rounds.push(c);
    this.difficulty.record(c.perfect);
    this.phase = 'feedback';
    this.t = 0;
  };

  MotSession.prototype.summary = function () {
    var correct = 0, possible = 0, perfect = 0;
    this.rounds.forEach(function (r) {
      correct += r.correct; possible += r.targets.length; if (r.perfect) perfect++;
    });
    return {
      rounds: this.rounds.length,
      correct: correct,
      possible: possible,
      perfectRounds: perfect,
      perfectRate: this.rounds.length ? perfect / this.rounds.length : null,
      startLevel: this.startLevel,
      endLevel: this.difficulty.level(),
      highestLevel: this.difficulty.highest()
    };
  };

  ET.mot = { MotField: MotField, MotSession: MotSession };
})();
