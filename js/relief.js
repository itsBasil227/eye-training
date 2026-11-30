/* تمارين إراحة العين: روتين خطوات بوقت محدد. منطق بدون رسم. */
(function () {
  var ET = (window.ET = window.ET || {});
  var TAU = Math.PI * 2;

  /**
   * ReliefSession: يمر على الخطوات بالترتيب.
   * كل خطوة: 'intro' (قراءة التعليمات) ثم 'run' (التمرين بوقته).
   * الوقت على ساعة الجلسة فقط (التوقف لا يُحسب).
   */
  function ReliefSession(steps, introTime) {
    this.steps = steps;
    this.introTime = introTime;
    this.index = 0;
    this.phase = steps.length ? 'intro' : 'done';
    this.t = 0;           // الوقت داخل المرحلة الحالية
    this.done = !steps.length;
    this.ended = [];      // أرقام الخطوات اللي انتهت (للصوت)
  }

  ReliefSession.prototype.step = function () {
    return this.done ? null : this.steps[this.index];
  };

  ReliefSession.prototype.remaining = function () {
    var s = this.step();
    if (!s) return 0;
    return this.phase === 'intro' ? s.duration : Math.max(0, s.duration - this.t);
  };

  // يُرجع الخطوة إذا انتهت في هذا الإطار (لتشغيل الصوت)، وإلا null
  ReliefSession.prototype.update = function (dt) {
    if (this.done || dt <= 0) return null;
    this.t += dt;
    var s = this.step();
    if (this.phase === 'intro') {
      if (this.t >= this.introTime) {
        var extra = this.t - this.introTime;
        this.phase = 'run';
        this.t = extra;
      }
      return null;
    }
    if (this.t >= s.duration) {
      this._next();
      return s;
    }
    return null;
  };

  // تخطي: من التعليمات يبدأ التمرين، ومن التمرين ينتقل للخطوة التالية
  ReliefSession.prototype.skip = function () {
    if (this.done) return;
    if (this.phase === 'intro') { this.phase = 'run'; this.t = 0; }
    else this._next();
  };

  ReliefSession.prototype._next = function () {
    this.ended.push(this.index);
    this.index++;
    this.t = 0;
    if (this.index >= this.steps.length) { this.done = true; this.phase = 'done'; }
    else this.phase = 'intro';
  };

  ReliefSession.prototype.totalTime = function () {
    var intro = this.introTime;
    return this.steps.reduce(function (a, s) { return a + s.duration + intro; }, 0);
  };

  // ---- قيم الرسم (دوال خالصة في الزمن) ----

  // فتحة "الجفن" للرمش: 1 مفتوح، 0 مغلق؛ دورة ناعمة بدون قفزات
  function blinkOpen(t, period) {
    return 0.5 + 0.5 * Math.cos((TAU * t) / period);
  }

  // موقع النقطة في [-1, 1]؛ يبدأ من المنتصف وينطلق بنعومة
  function trackPoint(path, t, period) {
    var u = (TAU * t) / period;
    if (path === 'vertical') return { x: 0, y: Math.sin(u) };
    if (path === 'circle') {
      // يبدأ من المنتصف وينتقل للدائرة خلال أول ثانيتين
      var k = Math.min(1, t / 2);
      var e = k * k * (3 - 2 * k);
      return { x: e * Math.cos(u - Math.PI / 2), y: e * Math.sin(u - Math.PI / 2) };
    }
    return { x: Math.sin(u), y: 0 };
  }

  // قريب أو بعيد حسب الوقت
  function nearFar(t, period) {
    return Math.floor(t / period) % 2 === 0 ? 'near' : 'far';
  }

  ET.relief = {
    ReliefSession: ReliefSession,
    blinkOpen: blinkOpen,
    trackPoint: trackPoint,
    nearFar: nearFar
  };
})();
