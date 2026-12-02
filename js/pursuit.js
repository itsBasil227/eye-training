/* نمط المتابعة: مسارات الحركة وحركة الهدف. */
(function () {
  var ET = (window.ET = window.ET || {});
  var TAU = Math.PI * 2;

  // كل مسار دالة من الطور u (راديان) إلى نقطة في المربع [-1, 1].
  // كلها مستمرة وناعمة (بدون قفزات).
  var PATHS = {
    horizontal: function (u) {
      return { x: Math.sin(u), y: 0 };
    },
    circle: function (u) {
      return { x: Math.cos(u), y: Math.sin(u) };
    },
    figure8: function (u) {
      return { x: Math.sin(u), y: Math.sin(2 * u) };
    },
    // مجموع موجات بترددات غير متناسبة: حركة تبدو عشوائية لكنها ناعمة.
    // مجموع السعات = 1 فتبقى دائمًا داخل [-1, 1].
    random: function (u) {
      return {
        x: 0.55 * Math.sin(u * 1.0 + 0.3) + 0.3 * Math.sin(u * 1.73 + 1.9) + 0.15 * Math.sin(u * 2.91 + 4.2),
        y: 0.55 * Math.sin(u * 1.21 + 2.1) + 0.3 * Math.sin(u * 1.57 + 0.7) + 0.15 * Math.sin(u * 2.39 + 5.3)
      };
    }
  };

  // الفترة المستخدمة لحساب طول المسار (المسار العشوائي غير دوري فنأخذ مدى طويلًا).
  var SPAN = { horizontal: TAU, circle: TAU, figure8: TAU, random: 120 };

  function amplitudes(path, hw, hh) {
    if (path === 'circle') {
      var r = Math.min(hw, hh);
      return { ax: r, ay: r };
    }
    if (path === 'figure8') {
      return { ax: hw, ay: Math.min(hh, hw * 0.6) };
    }
    if (path === 'horizontal') {
      return { ax: hw, ay: 0 };
    }
    return { ax: hw, ay: hh };
  }

  /**
   * Mover: يحرك نقطة على مسار بمتوسط سرعة ثابت (px/ثانية) يعتمد على الزمن فقط.
   * الموقع دالة في الطور وأبعاد المنطقة الحالية، لذلك يبقى داخل الشاشة بعد تغيير حجمها.
   */
  function Mover(path, speed) {
    this.u = 0;
    this.speed = speed;
    this.cx = 0; this.cy = 0; this.ax = 0; this.ay = 0;
    this.margin = 0; this.width = 0; this.height = 0;
    this.lengthPerRad = 1;
    this.setPath(path || 'horizontal');
  }

  Mover.prototype.setPath = function (path) {
    if (!PATHS[path]) path = 'horizontal';
    this.path = path;
    this.fn = PATHS[path];
    this._recompute();
  };

  Mover.prototype.setSpeed = function (speed) {
    this.speed = Math.max(0, speed);
  };

  Mover.prototype.setArea = function (width, height, margin) {
    this.width = width;
    this.height = height;
    this.margin = margin;
    this._recompute();
  };

  Mover.prototype._recompute = function () {
    var hw = Math.max(0, this.width / 2 - this.margin);
    var hh = Math.max(0, this.height / 2 - this.margin);
    var a = amplitudes(this.path, hw, hh);
    if (this.path === 'horizontal') {
      // هامش آمن: لا تقترب الكرة من الحواف في المسار الأفقي
      var span = (ET.config && ET.config.pursuit && ET.config.pursuit.horizontalSpan) || 1;
      a.ax = Math.min(a.ax, (this.width * span) / 2);
    }
    this.cx = this.width / 2;
    this.cy = this.height / 2;
    this.ax = a.ax;
    this.ay = a.ay;
    this.lengthPerRad = measureLengthPerRad(this.fn, SPAN[this.path], a.ax, a.ay);
  };

  // يتقدم الطور حسب الزمن الفعلي فقط: نفس النتيجة مهما كان عدد الإطارات.
  Mover.prototype.step = function (dt) {
    if (dt <= 0 || this.lengthPerRad <= 0) return;
    this.u += (this.speed * dt) / this.lengthPerRad;
    if (this.u > 1e6) this.u = this.u % (SPAN[this.path] * 1000);
  };

  Mover.prototype.position = function () {
    var p = this.fn(this.u);
    var x = this.cx + p.x * this.ax;
    var y = this.cy + p.y * this.ay;
    // تأمين إضافي ضد أخطاء التقريب
    var m = this.margin;
    x = clamp(x, Math.min(m, this.cx), Math.max(this.width - m, this.cx));
    y = clamp(y, Math.min(m, this.cy), Math.max(this.height - m, this.cy));
    return { x: x, y: y };
  };

  function measureLengthPerRad(fn, span, ax, ay) {
    var n = Math.max(400, Math.round(span * 60));
    var len = 0;
    var prev = fn(0);
    for (var i = 1; i <= n; i++) {
      var p = fn((span * i) / n);
      var dx = (p.x - prev.x) * ax;
      var dy = (p.y - prev.y) * ay;
      len += Math.sqrt(dx * dx + dy * dy);
      prev = p;
    }
    return len / span;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  var DIRS = ['up', 'down', 'left', 'right'];

  /**
   * جلسة المتابعة: الحركة + جدولة الرموز + التسجيل، على ساعة الجلسة فقط.
   * opts: path, speed, duration (ثانية), symbol {intervalMin, intervalMax, showTime, answerTimeout}, rng
   */
  function PursuitSession(opts) {
    this.opts = opts;
    this.rng = opts.rng || Math.random;
    this.difficulty = opts.difficulty || null;
    this.showTime = opts.symbol.showTime;
    this.mover = new Mover(opts.path, opts.speed);
    this.levelLog = [];
    this.startLevel = this.difficulty ? this.difficulty.level() : null;
    this._applyLevel();
    this.tracker = ET.stats.createTracker(opts.symbol.answerTimeout);
    this.clock = 0;
    this.done = false;
    this.gapDir = null;
    this.showUntil = 0;
    this.nextAt = this._interval();
  }

  PursuitSession.prototype._interval = function () {
    var s = this.opts.symbol;
    return s.intervalMin + this.rng() * (s.intervalMax - s.intervalMin);
  };

  // يطبق سرعة ومدة ظهور المستوى الحالي (السرعة لا تتجاوز الحد الأقصى في الإعدادات)
  PursuitSession.prototype._applyLevel = function () {
    if (!this.difficulty) return;
    var p = this.difficulty.params();
    var cap = this.opts.maxSpeed || Infinity;
    // سرعة يدوية (fixedSpeed) تتجاوز سرعة المستوى؛ مدة ظهور الرمز تبقى حسب المستوى
    var speed = this.opts.fixedSpeed || p.speed;
    this.mover.setSpeed(Math.min(speed, cap));
    this.showTime = p.showTime;
  };

  PursuitSession.prototype._onResolved = function (t) {
    if (this.difficulty) {
      var tr = this.tracker.last();
      tr.level = this.difficulty.level();
      this.difficulty.record(tr.outcome);
      this.levelLog.push(this.difficulty.level());
      this._applyLevel();
    }
    this.gapDir = null;
    this.nextAt = t + this._interval();
  };

  PursuitSession.prototype.update = function (dt) {
    if (this.done || dt <= 0) return;
    this.clock += dt;
    this.mover.step(dt);
    var t = this.clock;
    var s = this.opts.symbol;

    var r = this.tracker.update(t);
    if (r) this._onResolved(r.t0 + s.answerTimeout);

    if (t >= this.opts.duration) {
      this.tracker.finish(t);
      this.gapDir = null;
      this.done = true;
      return;
    }

    // لا يظهر رمز جديد إذا لم يبقَ وقت كافٍ للإجابة عليه
    if (!this.tracker.pending() && t >= this.nextAt && t + s.answerTimeout <= this.opts.duration) {
      var dir = DIRS[Math.floor(this.rng() * 4) % 4];
      this.tracker.show(dir, t);
      this.gapDir = dir;
      this.showUntil = t + this.showTime;
    }
  };

  // اتجاه الفتحة الظاهرة الآن أو null (الحلقة مغلقة)
  PursuitSession.prototype.visibleGap = function () {
    return this.gapDir && this.clock < this.showUntil ? this.gapDir : null;
  };

  // t اختياري: زمن الضغط على ساعة الجلسة (الافتراضي الآن)
  PursuitSession.prototype.press = function (dir, t) {
    if (this.done) return null;
    if (t === undefined) t = this.clock;
    var wasPending = this.tracker.pending();
    var r = this.tracker.press(dir, t);
    if (r || (wasPending && !this.tracker.pending())) this._onResolved(t);
    return r;
  };

  PursuitSession.prototype.summary = function () {
    var s = ET.stats.summarize(this.tracker.trials(), this.tracker.falsePresses());
    if (this.difficulty) {
      s.startLevel = this.startLevel;
      s.endLevel = this.difficulty.level();
      s.highestLevel = this.difficulty.highest();
    }
    return s;
  };

  ET.pursuit = {
    PATHS: PATHS,
    DIRS: DIRS,
    Mover: Mover,
    PursuitSession: PursuitSession,
    pathNames: {
      horizontal: 'أفقي',
      circle: 'دائري',
      figure8: 'شكل 8',
      random: 'عشوائي ناعم'
    }
  };
})();
