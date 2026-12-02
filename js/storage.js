/* الحفظ في localStorage مع التعامل مع فشله (يرجع للذاكرة فقط). */
(function () {
  var ET = (window.ET = window.ET || {});
  var KEY = 'eyeTraining.v1';
  var MAX_SESSIONS = 1000;

  function defaults() {
    return {
      sessions: [],                 // [{mode, date, ...summary}]
      levels: {},                   // آخر مستوى لكل نمط
      settings: { size: 'medium', maxSpeed: null, speedMode: 'auto', manualSpeed: 200, sound: true, reminder: false },
      seenHelp: {}                  // هل عُرض الشرح لكل نمط
    };
  }

  /**
   * backend: كائن مثل localStorage (getItem/setItem) أو null.
   * إذا فشلت القراءة أو الكتابة يستمر البرنامج والبيانات تبقى في الذاكرة لهذه الجلسة فقط.
   */
  function createStore(backend) {
    var data = defaults();
    var ok = !!backend;

    if (backend) {
      try {
        var raw = backend.getItem(KEY);
        if (raw) {
          var d = JSON.parse(raw);
          if (d && typeof d === 'object') {
            if (Array.isArray(d.sessions)) data.sessions = d.sessions;
            if (d.levels && typeof d.levels === 'object') data.levels = d.levels;
            if (d.settings && typeof d.settings === 'object') {
              for (var k in d.settings) data.settings[k] = d.settings[k];
            }
            if (d.seenHelp && typeof d.seenHelp === 'object') data.seenHelp = d.seenHelp;
          }
        }
      } catch (e) {
        ok = false; // بيانات تالفة أو تخزين ممنوع: نبدأ من جديد في الذاكرة
      }
    }

    function persist() {
      if (!backend) return false;
      try {
        backend.setItem(KEY, JSON.stringify(data));
        ok = true;
      } catch (e) {
        ok = false;
      }
      return ok;
    }

    return {
      available: function () { return ok; },

      addSession: function (rec) {
        data.sessions.push(rec);
        if (data.sessions.length > MAX_SESSIONS) data.sessions.splice(0, data.sessions.length - MAX_SESSIONS);
        return persist();
      },

      sessions: function (mode) {
        return data.sessions.filter(function (s) { return !mode || s.mode === mode; });
      },

      // آخر جلسة بنفس النمط والمدة (المدة للمتابعة فقط)
      lastComparable: function (mode, duration) {
        for (var i = data.sessions.length - 1; i >= 0; i--) {
          var s = data.sessions[i];
          if (s.mode === mode && (mode !== 'pursuit' || s.duration === duration)) return s;
        }
        return null;
      },

      highestLevel: function (mode) {
        var h = null;
        data.sessions.forEach(function (s) {
          if (s.mode === mode && s.highestLevel != null && (h === null || s.highestLevel > h)) h = s.highestLevel;
        });
        return h;
      },

      getLevel: function (mode) { return data.levels[mode] || null; },
      setLevel: function (mode, level) { data.levels[mode] = level; return persist(); },

      getSettings: function () {
        var c = {};
        for (var k in data.settings) c[k] = data.settings[k];
        return c;
      },
      setSettings: function (patch) {
        for (var k in patch) data.settings[k] = patch[k];
        return persist();
      },

      seenHelp: function (mode) { return !!data.seenHelp[mode]; },
      markHelpSeen: function (mode) { data.seenHelp[mode] = true; return persist(); },
      setHelpSeen: function (mode, seen) { data.seenHelp[mode] = !!seen; return persist(); },

      // مسح النتائج والمستويات (الإعدادات تبقى)
      clearResults: function () {
        data.sessions = [];
        data.levels = {};
        return persist();
      }
    };
  }

  function browserBackend() {
    try {
      var ls = window.localStorage;
      var probe = KEY + '.probe';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      return ls;
    } catch (e) {
      return null;
    }
  }

  ET.storage = { createStore: createStore, browserBackend: browserBackend, KEY: KEY };
})();
