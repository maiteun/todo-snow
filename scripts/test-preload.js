// 테스트 전용 preload: 앱 preload 를 그대로 쓰고, 페이지 스크립트보다 먼저 가짜 Supabase 를 끼워요
require('../preload.js');
require('electron').contextBridge.executeInMainWorld({ func: src => (0, eval)(src), args: [require('./fake-supa.js')] });
