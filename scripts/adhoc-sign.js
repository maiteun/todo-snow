// 맥 앱을 "임시 서명(ad-hoc)"해요.
// 서명이 전혀 없으면 애플 칩(M1~) 맥이 내려받은 앱을 "파일이 손상되었습니다"라고 막아요. 임시 서명만 해 둬도 그 오류는 사라져요.
// (개발자 인증서가 없는 앱이라 "확인되지 않은 개발자" 경고는 그대로 나올 수 있어요 → 우클릭 → 열기)
const { execFileSync } = require('child_process');
const path = require('path');

exports.default = async function (context) {
  if (context.electronPlatformName !== 'darwin') return;
  const appPath = path.join(context.appOutDir, context.packager.appInfo.productFilename + '.app');
  console.log('  • ad-hoc signing', appPath);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' });
};
