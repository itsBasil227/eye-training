/* إعدادات البرنامج: كل قيم البداية القابلة للتعديل هنا. */
(function () {
  var ET = (window.ET = window.ET || {});

  ET.config = {
    // نمط المتابعة
    pursuit: {
      targetRadius: 28,     // نصف قطر الدائرة المتحركة (px)
      edgePadding: 16,      // مسافة إضافية عن حافة الشاشة (px)
      maxSpeed: 700,        // أقصى سرعة مسموحة (px/ثانية)
      paths: ['horizontal', 'circle', 'figure8', 'random'],
      defaultPath: 'horizontal',
      durations: [1, 3, 5],  // مدة الجلسة بالدقائق
      countdown: 3,          // العد التنازلي قبل البدء (ثانية)
      symbol: {
        intervalMin: 1.5,    // أقل فترة قبل ظهور الرمز التالي (ثانية)
        intervalMax: 4,      // أطول فترة (ثانية)
        showTime: 0.5,       // مدة ظهور الفتحة (ثانية) — تتغير مع المستوى في المرحلة 3
        answerTimeout: 1.5   // مهلة الإجابة من ظهور الرمز (ثانية)
      }
    },

    // نمط تتبع عدة أهداف
    mot: {
      balls: 8,              // عدد الدوائر
      ballRadius: 22,        // px
      minGap: 6,             // أقل مسافة بين حافتي دائرتين (px)
      edgePadding: 12,       // px
      highlightTime: 2,      // مدة تمييز الأهداف (ثانية)
      moveTime: 8,           // مدة الحركة (ثانية)
      feedbackTime: 1.5,     // عرض الإجابة الصحيحة بعد الاختيار (ثانية)
      rounds: 10             // جولات الجلسة
    },

    // الصعوبة المتكيفة
    difficulty: {
      pursuit: {
        minLevel: 1,
        maxLevel: 10,
        startLevel: 1,
        upAfter: 2,            // إجابات صحيحة متتالية لرفع المستوى
        speedAtMin: 220,       // السرعة في المستوى 1 (px/ثانية)
        speedAtMax: 520,       // السرعة في المستوى 10 (px/ثانية)
        showTimeAtMin: 0.5,    // مدة ظهور الفتحة في المستوى 1 (ثانية)
        showTimeAtMax: 0.15    // الحد الأدنى في المستوى 10 (ثانية)
      },
      mot: {
        upAfter: 2,            // جولات كاملة متتالية لرفع المستوى
        startLevel: 1,
        // التدرج: السرعة أولًا بهدفين، ثم عدد الأهداف من 3 إلى 5 بأعلى سرعة
        speeds: [120, 160, 200, 240, 280],   // px/ثانية
        targets: [2, 3, 4, 5]
      }
    },

    // الراحة والسلامة
    safety: {
      breakAfter: 600,        // اقتراح استراحة بعد 10 دقائق تمرين متواصل (ثانية)
      restReset: 120          // راحة بهذا الطول أو أكثر تصفّر العداد (ثانية)
    },

    // إعدادات المستخدم
    settings: {
      sizes: { small: 0.75, medium: 1, large: 1.3 },   // مضاعف حجم الهدف والدوائر
      maxSpeedMin: 150,
      maxSpeedMax: 700,
      maxSpeedStep: 25,
      manualSpeedMin: 60,    // أقل سرعة يدوية (px/ثانية)
      manualSpeedStep: 10
    },

    // نمط الشرح التجريبي (لا يُحسب)
    practice: {
      pursuitSeconds: 20,
      motRounds: 1
    },

    // الحلقة الزمنية
    loop: {
      maxFrameDt: 0.1       // أقصى زمن يُحسب لإطار واحد (ثانية) لمنع القفزات
    },

    // ألوان الرسم (هادئة، بدون تغيّر سريع)
    colors: {
      background: '#14171c',
      target: '#c9d3df',
      ring: '#2a3038',
      ball: '#aab4c0',
      highlight: '#d9b97a',   // تمييز الأهداف (ثابت، بدون وميض)
      selected: '#7fa7c9',
      correct: '#8fbf9a',
      wrong: '#c98f86'
    }
  };
})();
