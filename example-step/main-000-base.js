// main.js
// [main-000-base]
// index.html の importmap の設定に基づき、ローカルファイルをインポート
import * as THREE from "three";
import { OrbitControls } from './jsm/controls/OrbitControls.js';

// 必要な変数をグローバルスコープで定義
let scene, camera, renderer, controls;

// 1. 初期化関数：3D世界の土台を作る
function init() {
    // === 1-1. シーン (Scene) の作成 ===
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf0f0f0); // 背景色を薄いグレーに設定
    
    // 座標軸ヘルパーを追加（X軸：赤、Y軸：緑、Z軸：青）
    const axesHelper = new THREE.AxesHelper(10); // サイズ10
    scene.add(axesHelper);

    // === 1-2. カメラ (Camera) の設定 ===
    const fov = 75; // 視野角 (Field of View)
    const aspect = window.innerWidth / window.innerHeight; // アスペクト比
    const near = 0.1; // 描画開始距離
    const far = 1000; // 描画終了距離
    camera = new THREE.PerspectiveCamera(fov, aspect, near, far);
    
    // カメラの初期位置を決定 (X, Y, Z)
    camera.position.set(10, 15, 15);
    camera.lookAt(0, 0, 0); // 原点(0, 0, 0)を見るように設定

    // === 1-3. レンダラー (Renderer) の作成 ===
    renderer = new THREE.WebGLRenderer({ antialias: true }); // アンチエイリアスで描画を滑らかに
    renderer.setSize(window.innerWidth, window.innerHeight); // 描画サイズをウィンドウサイズに合わせる
    
    // 生成された<canvas>要素をHTML<body>に追加
    document.body.appendChild(renderer.domElement);

    // === 1-4. カメラ操作 (OrbitControls) の設定 ===
    // インポートした OrbitControls を使って、マウスでカメラを動かせるようにする
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; // 動きを滑らかにする
    controls.dampingFactor = 0.05;

    // ウィンドウサイズが変更されたときのリサイズ処理を登録
    window.addEventListener('resize', onWindowResize, false);
}

// 2. 描画ループ関数：アニメーションの心臓部
function animate() {
    requestAnimationFrame(animate); // ブラウザの再描画タイミングに合わせてループを継続
    controls.update(); // カメラ操作のダンピング効果を適用するために更新が必要
    renderer.render(scene, camera); // シーンをカメラの視点から描画
}

// 3. ウィンドウリサイズ処理：画面サイズが変わっても表示を最適化
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;    // カメラのアスペクト比更新
    camera.updateProjectionMatrix(); // カメラの投影行列を更新
    renderer.setSize(window.innerWidth, window.innerHeight); // レンダラーのサイズ更新
}

// 実行
init();
animate();
