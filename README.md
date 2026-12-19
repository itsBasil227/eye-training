# Eye Training (تدريب العين بتتبّع النظر)

الموقع: https://itsbasil227.github.io/eye-training/

تطبيق ويب لتمرين التتبّع البصري والتركيز بالعين فقط. الكاميرا تقدّر وين تطالع باستخدام [WebGazer.js](https://github.com/brownhci/WebGazer).

- كل المعالجة داخل المتصفح. الفيديو ما يُحفظ وما يُرسل لأي سيرفر، ونموذج الوجه يُخدم من نفس الموقع.
- الكاميرا اختيارية: "تخطي الكاميرا" يشغّل التمارين بدون معايرة ولا قياس.
- النتائج تقيس الأداء داخل التطبيق فقط، وليست تشخيصًا أو علاجًا.

## التشغيل

```bash
npm install
npm run dev      # http://localhost:5190
npm test         # اختبارات Vitest
npm run build    # نسخة للنشر في dist/
```

الكاميرا تحتاج `localhost` أو `https`.

للتجربة بدون كاميرا أضف `?gaze=mouse` للرابط: مكان الماوس (مع تذبذب صناعي) يمثل النظر.

## البنية

- `src/gaze/GazeProvider.ts`: واجهة التتبّع. لتبديل WebGazer بـ WebEyeTrack اكتب تنفيذًا جديدًا لها فقط.
- `src/gaze/WebGazerProvider.ts`: التنفيذ الحالي. يحمّل `public/webgazer/webgazer.js` الجاهز، ويُنسخ تلقائيًا من `node_modules` عبر `scripts/copy-mediapipe.mjs`.
- `src/gaze/smoothing.ts`: تنعيم One Euro مع إهمال القفزات الشاذة.
- `src/gaze/calibration.ts` و `faceChecks.ts`: منطق المعايرة واختبار الدقة وفحوصات الإعداد.
- `src/exercises/`: التمارين الأربعة (تتبّع سلس، قفزات، تثبيت، تركيز) كمنطق خالص، و`catalog.ts` يجمعها.
- `src/scoring/`: التقييم لكل إطار (الوقت داخل الدائرة، متوسط الخطأ) وزمن الوصول في القفزات.
- `src/storage/`: الحفظ في localStorage (مع try/catch)، تجميع التقدم حسب الأيام، وتذكير 20-20-20.
- `src/screens/`: الإعداد، المعايرة، الرئيسية، التمرين، النتيجة، السجل، الإعدادات.

## الرخصة

GPL-3.0-or-later، متوافقة مع رخصة WebGazer.js (GPLv3). انظر [LICENSE](LICENSE).
