// ينسخ ملفات WebGazer الجاهزة ونموذج الوجه (MediaPipe face_mesh) إلى public/webgazer
// حتى تُخدم من نفس الموقع. كل التحليل داخل المتصفح، وما فيه تحميل من سيرفر خارجي.
//
// نستخدم ملف WebGazer المبني مسبقًا (dist/webgazer.js) بدل إعادة تجميعه بـ Vite،
// لأن ملف MediaPipe face_mesh مكتوب بصيغة ما يفهمها المجمّع (FaceMesh يطلع undefined).
import { cpSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';

const root = 'node_modules/webgazer/dist';
const out = 'public/webgazer';
if (!existsSync(root + '/webgazer.js')) {
  console.error('webgazer not found. Run npm install first.');
  process.exit(1);
}
mkdirSync(out, { recursive: true });
copyFileSync(root + '/webgazer.js', out + '/webgazer.js');
if (!existsSync(out + '/mediapipe/face_mesh/face_mesh.js')) {
  cpSync(root + '/mediapipe/face_mesh', out + '/mediapipe/face_mesh', { recursive: true });
}
console.log('webgazer files ready in ' + out);
