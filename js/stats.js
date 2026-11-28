/* حساب النتائج. منطق خالص بدون رسم، قابل للاختبار. */
(function () {
  var ET = (window.ET = window.ET || {});

  /**
   * متتبع الرموز: كل رمز يُحسب مرة واحدة فقط: correct أو wrong أو missed.
   * الضغط بدون رمز ينتظر إجابة يُسجل منفصلًا (falsePresses).
   * الأزمنة بالثواني على ساعة الجلسة (لا تشمل وقت الإيقاف).
   */
  function createTracker(answerTimeout) {
    var trials = [];
    var current = null;
    var falsePresses = 0;

    function resolve(outcome, t, key) {
      var tr = current;
      tr.outcome = outcome;
      tr.key = key || null;
      tr.rt = outcome === 'missed' ? null : t - tr.t0;
      trials.push(tr);
      current = null;
      return tr;
    }

    return {
      pending: function () { return current !== null; },
      current: function () { return current; },

      show: function (dir, t) {
        if (current) resolve('missed', t); // احتياط: لا يُترك رمز بدون نتيجة
        current = { dir: dir, t0: t };
      },

      // يُرجع الرمز المحسوم أو null إذا كان الضغط بدون رمز
      press: function (key, t) {
        if (current && t - current.t0 <= answerTimeout) {
          return resolve(key === current.dir ? 'correct' : 'wrong', t, key);
        }
        if (current) resolve('missed', current.t0 + answerTimeout);
        falsePresses++;
        return null;
      },

      // يحسم الرمز كفائت إذا انتهت المهلة؛ يُرجعه أو null
      update: function (t) {
        if (current && t - current.t0 > answerTimeout) {
          return resolve('missed', current.t0 + answerTimeout);
        }
        return null;
      },

      // ينهي الجلسة: أي رمز معلق يُحسب فائتًا
      finish: function (t) {
        if (current) resolve('missed', t);
      },

      last: function () { return trials.length ? trials[trials.length - 1] : null; },
      trials: function () { return trials.slice(); },
      falsePresses: function () { return falsePresses; }
    };
  }

  function median(arr) {
    if (!arr.length) return null;
    var s = arr.slice().sort(function (a, b) { return a - b; });
    var m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  function summarize(trials, falsePresses) {
    var correct = 0, wrong = 0, missed = 0, rts = [];
    trials.forEach(function (t) {
      if (t.outcome === 'correct') { correct++; rts.push(t.rt); }
      else if (t.outcome === 'wrong') wrong++;
      else missed++;
    });
    var total = trials.length;
    return {
      total: total,
      correct: correct,
      wrong: wrong,
      missed: missed,
      falsePresses: falsePresses,
      accuracy: total ? correct / total : null,
      medianRt: median(rts)
    };
  }

  // مقارنة قيمة بقيمة سابقة: 'better' | 'worse' | 'same' | null
  function compare(cur, prev, higherIsBetter) {
    if (cur == null || prev == null) return null;
    if (Math.abs(cur - prev) < 1e-9) return 'same';
    return (cur > prev) === higherIsBetter ? 'better' : 'worse';
  }

  /**
   * مؤقت الاستراحة: يقترح استراحة بعد limit ثانية تمرين متواصل.
   * أي راحة (إيقاف أو خارج التمرين) طولها restReset أو أكثر تصفّر العداد.
   */
  function createBreakTimer(limit, restReset) {
    var active = 0;
    return {
      // يُرجع true مرة واحدة عند الوصول للحد، ثم يبدأ العد من جديد
      addActive: function (dt) {
        if (dt <= 0) return false;
        active += dt;
        if (active >= limit) { active = 0; return true; }
        return false;
      },
      rest: function (seconds) {
        if (seconds >= restReset) active = 0;
      },
      active: function () { return active; }
    };
  }

  ET.stats = {
    createTracker: createTracker,
    summarize: summarize,
    median: median,
    compare: compare,
    createBreakTimer: createBreakTimer
  };
})();
