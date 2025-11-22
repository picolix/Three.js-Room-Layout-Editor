// main.js
// [main-005-move]
// index.html の importmap の設定に基づき、ローカルファイルをインポート
import * as THREE from "three";
import { OrbitControls } from './jsm/controls/OrbitControls.js';
import { GLTFLoader } from './jsm/loaders/GLTFLoader.js';

// 必要な変数をグローバルスコープで定義
let scene, camera, renderer, controls;
let roomGroup; // 床、壁、家具をまとめるグループ
let gltfLoader; // GLTFローダー

const roomSize = 10; // 部屋のサイズ (10m x 10m)
const furniture = []; // 複数の家具オブジェクトを順序付けして保管

// --- ドラッグ&ドロップに必要な変数 ---
let raycaster;
let mouse;
let isDragging = false; // 移動中フラグ
let selectedObject = null;
let plane;
let offset = new THREE.Vector3();

// 1. 初期化関数：3D世界の土台を作る
function init() {
    //=== 1-1. シーン (Scene) の作成 ===
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf0f0f0);  // 背景色を薄いグレーに設定
    roomGroup = new THREE.Group();
    scene.add(roomGroup);
    // 座標軸ヘルパーを追加（X軸：赤、Y軸：緑、Z軸：青）
    const axesHelper = new THREE.AxesHelper(10); // サイズ10
    scene.add(axesHelper);

    // === 1-2. カメラ (Camera) の設定 ===
    const fov = 75; // 視野角 (Field of View)
    const aspect = window.innerWidth / window.innerHeight;  // アスペクト比
    const near = 0.1; // 描画開始距離
    const far = 1000; // 描画終了距離
    camera = new THREE.PerspectiveCamera(fov, aspect, near, far);
    // カメラの初期位置を決定 (X, Y, Z)
    camera.position.set(10, 15, 15);
    camera.lookAt(0, 0, 0); // 原点(0, 0, 0)を見るように設定

    // === 1-3. レンダラー (Renderer) の作成 ===
    renderer = new THREE.WebGLRenderer({ antialias: true }); // アンチエイリアスで描画を滑らかに
    renderer.setSize(window.innerWidth, window.innerHeight); // 描画サイズをウィンドウサイズに合わせる
    renderer.outputEncoding = THREE.sRGBEncoding; // レンダリング品質改善
    renderer.shadowMap.enabled = true; // 影の描画を有効化

    // GLTFローダーの初期化
    gltfLoader = new GLTFLoader(); 

    // 生成された<canvas>要素をHTMLに追加
    document.body.appendChild(renderer.domElement);

    // === 1-4. カメラ操作 (OrbitControls) の設定 ===
    // インポートした OrbitControls を使って、マウスでカメラを動かせるようにする
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;  // 動きを滑らかにする
    controls.dampingFactor = 0.05;

    // === 1-5. ライト (Light) の追加 ===
    // 部屋全体を均等に照らす環境光
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6); // 弱めの光
    scene.add(ambientLight);

    // 特定の方向から照らす指向性光（影を落とすために必要）
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.0);
    directionalLight.position.set(20, 30, 10);
    scene.add(directionalLight);

    // === 1-6 & 1-7. 部屋の構造（床と壁）とグリッド定規の作成 ===
    createRoomStructure();

    // === 1-8. 家具（プレースホルダー）の作成と配置 ===
    // 家具の配置例
    const deskHeight = 0.75;
    const chairHeight = 0.5;

    addFurniture(2, 2, 1, 3, 2.0, 0xa0522d); // 棚
    addFurniture(-3, -3, 3, 1.5, deskHeight, 0xdeb887); // デスク
    //addFurniture(-3, -1, 0.5, 0.5, chairHeight, 0x800000); // チェア
    addChair(-3, -1, 0x800000); // チェア

    // スカルプトモデル(龍)のロードと配置
    addLoadSculptedModel('./dragon-3d-model-2.glb',-3, 1.3,-2.8,Math.PI / 2,2.0);

    // === 1-9. ドラッグ＆ドロップ機能の初期化 ===
    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();
    plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); 

    // イベントリスナー
    renderer.domElement.addEventListener('pointerdown', onPointerDown, false);
    renderer.domElement.addEventListener('pointermove', onPointerMove, false);
    renderer.domElement.addEventListener('pointerup', onPointerUp, false);
    
    window.addEventListener('resize', onWindowResize, false);
}

// 2. 描画ループ関数：アニメーションの心臓部
function animate() {
    requestAnimationFrame(animate); // ブラウザの再描画タイミングに合わせてループを継続
    controls.update();// カメラ操作のダンピング効果を適用するために更新が必要
    renderer.render(scene, camera); // シーンをカメラの視点から描画 
}

// 3. ウィンドウリサイズ処理
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;    // カメラのアスペクト比更新
    camera.updateProjectionMatrix(); // カメラの投影行列を更新
    renderer.setSize(window.innerWidth, window.innerHeight); // レンダラーのサイズ更新
}

// 4.部屋全体構造の作成

function createRoomStructure() {
    const wallHeight = 2; 

    // 床の作成
    const floorGeometry = new THREE.PlaneGeometry(roomSize, roomSize); 
    const floorMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xf8feff,
        side: THREE.DoubleSide
    });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = Math.PI / 2;
    floor.position.y = 0; 
    floor.receiveShadow = true; 
    roomGroup.add(floor); 
    
    // 視覚的定規（GridHelper）の追加 (1m間隔)
    const gridHelper = new THREE.GridHelper(
        roomSize, roomSize, 0x444444, 0x888888        
    );
    gridHelper.position.y = 0.01; 
    roomGroup.add(gridHelper); 

    // 壁の半透明マテリアルを作成 
    const wallMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xf0e68c, 
        transparent: true, 
        opacity: 0.3,      
        side: THREE.DoubleSide 
    });
    
    // 壁の作成ヘルパー
    function createWall(x, z, length, height, rotationY) {
        const wallGeometry = new THREE.BoxGeometry(length, height, 0.1); 
        const wall = new THREE.Mesh(wallGeometry, wallMaterial); 
        
        wall.position.y = height / 2;
        wall.position.x = x;
        wall.position.z = z;
        wall.rotation.y = rotationY;
        wall.receiveShadow = true;
        roomGroup.add(wall); 
    }
    
    // 4つの壁を作成
    createWall(0, -roomSize / 2, roomSize, wallHeight, 0); 
    createWall(0, roomSize / 2, roomSize, wallHeight, 0); 
    createWall(-roomSize / 2, 0, roomSize, wallHeight, Math.PI / 2); 
    createWall(roomSize / 2, 0, roomSize, wallHeight, Math.PI / 2);  
}

// 5.単純な家具（BoxGeometry）を追加する
function addFurniture(x, z, width, depth, height, color) {
    // BoxGeometry: 立方体/直方体の形状
    const geometry = new THREE.BoxGeometry(width, height, depth); 
    const material = new THREE.MeshStandardMaterial({ color: color });
    const mesh = new THREE.Mesh(geometry, material);
    
    mesh.position.set(x, height / 2, z); 
    mesh.castShadow = true; 
    mesh.receiveShadow = true;
    // 後で保存・元の位置に戻す時に一貫性を保つIDを設定しておく
    mesh.userData.draggable = true;
    mesh.userData.id = furniture.length; 
    mesh.userData.name = `furniture_${mesh.userData.id}`;

    roomGroup.add(mesh); // roomGroupに追加
    furniture.push(mesh); // 家具の位置状態を保管

    return mesh;
}

// 6.複合オブジェクト（椅子）を追加する。複数のMeshをTHREE.Groupにまとめます。

function addChair(x, z, color) {
    const CHAIR_W = 0.5;
    const CHAIR_D = 0.5;
    const SEAT_H = 0.05;
    const SEAT_Y = 0.5; // 座面高さ（床からの距離）
    const LEG_D = 0.05;
    const BACK_H = 0.4;
    
    const chairGroup = new THREE.Group();
    chairGroup.userData.draggable = true;
    chairGroup.userData.isComposite = true; // 複合オブジェクトのフラグ
    
    // 全ての子オブジェクトに共通の材質を適用
    const material = new THREE.MeshStandardMaterial({ color: color });

    // 1. 座面
    const seatGeometry = new THREE.BoxGeometry(CHAIR_W, SEAT_H, CHAIR_D);
    const seat = new THREE.Mesh(seatGeometry, material);
    // 座面の中心がY=SEAT_Yになるように配置
    seat.position.y = SEAT_Y - SEAT_H / 2;
    seat.castShadow = true; 
    seat.receiveShadow = true;
    chairGroup.add(seat);

    // 2. 背もたれ
    const backGeometry = new THREE.BoxGeometry(CHAIR_W, BACK_H, 0.05); // 奥行き 5cm
    const back = new THREE.Mesh(backGeometry, material);
    // Y位置: 座面の上面 (SEAT_Y) + 背もたれ高さの半分 (BACK_H/2)
    // Z位置: 椅子の奥行き半分 (CHAIR_D/2) - 背もたれの奥行き半分 (0.05/2)
    back.position.set(0, SEAT_Y + BACK_H / 2, CHAIR_D / 2 - 0.05 / 2);
    back.castShadow = true;
    back.receiveShadow = true;
    chairGroup.add(back);

    // 3. 4本の脚
    const legH = SEAT_Y - SEAT_H; // 脚の高さは床から座面の下まで
    const legGeometry = new THREE.BoxGeometry(LEG_D, legH, LEG_D);
    
    function addLeg(lx, lz) {
        const leg = new THREE.Mesh(legGeometry, material);
        // X/Z位置: 椅子の幅/奥行きから、脚の奥行き/幅の半分を引いた位置
        // Y位置: 脚の高さの半分 (legH/2)
        leg.position.set(
            lx * (CHAIR_W / 2 - LEG_D / 2), 
            legH / 2, 
            lz * (CHAIR_D / 2 - LEG_D / 2)
        );
        leg.castShadow = true; 
        leg.receiveShadow = true;
        chairGroup.add(leg);
    }
    
    addLeg(1, 1);   // 右奥
    addLeg(1, -1);  // 右前
    addLeg(-1, 1);  // 左奥
    addLeg(-1, -1); // 左前
    
    // Group自体の位置は、ピボット（原点）を床(Y=0)に設定
    chairGroup.position.set(x, 0, z); 
    
    chairGroup.userData.id = furniture.length; 
    chairGroup.userData.name = `chair_${chairGroup.userData.id}`;
    
    roomGroup.add(chairGroup);
    furniture.push(chairGroup); 
    
    return chairGroup;
}

//  7. 3Dモデルファイル(GLTF/GLB)をロードしシーンに追加する
function addLoadSculptedModel(url, x, y , z,rotationY = 0,scale = 1.0) {
    if (!gltfLoader) {
        console.error("GLTFLoader is not initialized.");
        return;
    }
    
    console.log(`Loading model from: ${url}`);
    
    gltfLoader.load(
        url,
        function (gltf) {
            const model = gltf.scene;
            
            // モデル全体を roomGroupの子として配置し、ドラッグ可能にする
            model.position.set(x, y, z); 
            model.rotation.y = rotationY; //初期回転角度を適用
            model.scale.set(scale, scale, scale); // スケールを適用
            // 既存の家具と同じプロパティを設定
            model.userData.draggable = true;
            model.userData.id = furniture.length; 
            model.userData.name = `sculpture_${model.userData.id}`;
            
            // 影の設定とマテリアルの更新
            model.traverse(function (child) {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                    // モデルのマテリアルがスポットライトに反応するように設定
                    if (Array.isArray(child.material)) {
                        child.material.forEach(m => m.needsUpdate = true);
                    } else if (child.material) {
                        child.material.needsUpdate = true;
                    }
                }
            });
            
            roomGroup.add(model); 
            furniture.push(model);
        },
        undefined, 
        // エラーハンドリング
        function (error) {
            console.error(`An error occurred while loading model: ${url}`, error);
        }
    );
}
// 8. --- マウスイベントハンドラー ---

function updateMouse(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

// 9. マウスボタンが押されたとき (ドラッグ)
function onPointerDown(event) {
    updateMouse(event);

    raycaster.setFromCamera(mouse, camera);
    // Raycastingの対象をroomGroupの子要素に限定
    const intersects = raycaster.intersectObjects(roomGroup.children, true);

    if (intersects.length > 0) {
        let hitObject = intersects[0].object;

        // 複合オブジェクト、GLTFモデルの子オブジェクトがヒットした場合、親（Group/Scene）を選択
        while (hitObject.parent && !hitObject.userData.draggable && hitObject.parent !== roomGroup) {
            hitObject = hitObject.parent;
        }

        // 単純なBoxGeometry（デスクや棚）が直接当たった場合
        if (hitObject.userData.draggable) { 
            selectedObject = hitObject;
        } else {
             // 当たったが、ドラッグ不可（例：床）の場合
            selectedObject = null;
            return;
        }

        // selectedObject の Y位置 (ピボットの位置) を取得
        const objectY = selectedObject.position.y; 

        isDragging = true;
           
        // 移動モードの場合のみオフセットを計算
        if (raycaster.ray.intersectPlane(plane, offset)) {
            offset.sub(selectedObject.position); 
        }

        controls.enabled = false;
    } else {
        // 何も選択されなかった場合は、選択を解除する
        selectedObject = null;
        isDragging = false;
        controls.enabled = true;
    }
}

// 10.マウスが移動したとき (ドラッグ中)
function onPointerMove(event) {
    if (!selectedObject) return;

    updateMouse(event);
    raycaster.setFromCamera(mouse, camera);
    
    if (isDragging) { // === 移動ロジック ===
        let intersection = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(plane, intersection)) {
            selectedObject.position.copy(intersection.sub(offset));
            selectedObject.position.y = selectedObject.geometry.parameters.height / 2;
        }
    } 
}

// 11.マウスボタンが離されたとき (終了)
function onPointerUp(event) {
    if (isDragging) { 
        isDragging = false;
        selectedObject = null;
        
        // カメラ操作を再有効化
        controls.enabled = true;
    }
}

// 実行
init();
animate();
