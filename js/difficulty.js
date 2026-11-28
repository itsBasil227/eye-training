/* الصعوبة المتكيفة. منطق خالص قابل للاختبار. */
(function () {
  var ET = (window.ET = window.ET || {});

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /**
   * سلم عام: upAfter نجاحات متتالية ترفع المستوى، وأي فشل ينزله ويصفّر العداد.
   * المستوى لا يخرج عن [min, max].
   */
  function Staircase(min, max, start, upAfter) {
    this.min = min;
    this.max = max;
    this.upAfter = upAfter;
    this.level = clamp(start, min, max);
    this.streak = 0;
    this.highest = this.level;
  }

  Staircase.prototype.record = function (success) {
    if (success) {
      this.streak++;
      if (this.streak >= this.upAfter) {
        this.level = clamp(this.level + 1, this.min, this.max);
        this.streak = 0;
      }
    } else {
      this.level = clamp(this.level - 1, this.min, this.max);
      this.streak = 0;
    }
    if (this.level > this.highest) this.highest = this.level;
    return this.level;
  };

  // ---- المتابعة ----
  function pursuitParams(level, c) {
    var t = (clamp(level, c.minLevel, c.maxLevel) - c.minLevel) / (c.maxLevel - c.minLevel);
    return {
      speed: c.speedAtMin + t * (c.speedAtMax - c.speedAtMin),
      showTime: c.showTimeAtMin + t * (c.showTimeAtMax - c.showTimeAtMin)
    };
  }

  function PursuitDifficulty(c, startLevel) {
    this.c = c;
    this.stairs = new Staircase(c.minLevel, c.maxLevel, startLevel || c.startLevel, c.upAfter);
  }
  PursuitDifficulty.prototype.level = function () { return this.stairs.level; };
  PursuitDifficulty.prototype.highest = function () { return this.stairs.highest; };
  PursuitDifficulty.prototype.params = function () { return pursuitParams(this.stairs.level, this.c); };
  // outcome: 'correct' | 'wrong' | 'missed'
  PursuitDifficulty.prototype.record = function (outcome) {
    return this.stairs.record(outcome === 'correct');
  };

  // ---- عدة أهداف ----
  // المستويات: أولًا كل السرعات بهدفين، ثم 3..5 أهداف بأعلى سرعة.
  function motLevels(c) {
    var levels = [];
    c.speeds.forEach(function (s) { levels.push({ speed: s, targets: c.targets[0] }); });
    var top = c.speeds[c.speeds.length - 1];
    for (var i = 1; i < c.targets.length; i++) levels.push({ speed: top, targets: c.targets[i] });
    return levels;
  }

  function MotDifficulty(c, startLevel) {
    this.c = c;
    this.levels = motLevels(c);
    this.stairs = new Staircase(1, this.levels.length, startLevel || c.startLevel, c.upAfter);
  }
  MotDifficulty.prototype.level = function () { return this.stairs.level; };
  MotDifficulty.prototype.highest = function () { return this.stairs.highest; };
  MotDifficulty.prototype.params = function () { return this.levels[this.stairs.level - 1]; };
  // roundPerfect: كل الاختيارات صحيحة
  MotDifficulty.prototype.record = function (roundPerfect) {
    return this.stairs.record(!!roundPerfect);
  };

  ET.difficulty = {
    Staircase: Staircase,
    PursuitDifficulty: PursuitDifficulty,
    MotDifficulty: MotDifficulty,
    pursuitParams: pursuitParams,
    motLevels: motLevels
  };
})();
