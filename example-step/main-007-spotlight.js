// main.js
// [main-007-spotlight] 完成版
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
// --- 回転に必要な変数 ---
let dragPlane;
let isRotating = false; 
let rotationGuide = null;
// --- ライト制御用の変数 ---
let spotLight;
let spotLightControlMesh; // オレンジ色の球体 (位置)
let spotLightTargetControlMesh; // 青色の球体 (ターゲット)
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
    // 生成された<canvas>要素をHTML<body>に追加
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
    //const directionalLight = new THREE.DirectionalLight(0xffffff, 1.0);
    //directionalLight.position.set(20, 30, 10);
    //scene.add(directionalLight);
    // スポットライトの設定を更新(床にも影が落ちる)
    spotLight = new THREE.SpotLight(0xffffff, 5.0); 
    spotLight.position.set(0, 7, 0);
    spotLight.angle = Math.PI / 4;
    spotLight.penumbra = 0.2; 
    spotLight.decay = 0.5; 
    spotLight.distance = 20; 
    spotLight.castShadow = true;
    spotLight.shadow.mapSize.width = 1024;
    spotLight.shadow.mapSize.height = 1024;
    spotLight.shadow.camera.near = 0.1;
    spotLight.shadow.camera.far = 10; 
    scene.add(spotLight)
    const meshSize = 0.4; 
    const meshGeometry = new THREE.SphereGeometry(meshSize / 2, 16, 16);
    
    // 1. スポットライト位置制御メッシュ (オレンジ色の球体)
    const meshMaterial = new THREE.MeshBasicMaterial({ 
        color: 0xffa500,
        transparent: true,
        opacity: 0.8
    });
    spotLightControlMesh = new THREE.Mesh(meshGeometry, meshMaterial);
    spotLightControlMesh.position.copy(spotLight.position); 
    spotLightControlMesh.userData.draggable = true;
    spotLightControlMesh.userData.isLightControl = true; // ライト位置制御用フラグ
    spotLightControlMesh.userData.name = `light_control`;
    roomGroup.add(spotLightControlMesh); 
    
    // 2. スポットライトターゲット制御メッシュ (青色の球体)
    const targetMeshMaterial = new THREE.MeshBasicMaterial({ 
        color: 0x0000ff,
        transparent: true,
        opacity: 0.8
    });
    spotLightTargetControlMesh = new THREE.Mesh(meshGeometry, targetMeshMaterial); // ★サイズは統一
    spotLightTargetControlMesh.position.set(0, 0.05, 0); 
    spotLightTargetControlMesh.userData.draggable = true;
    spotLightTargetControlMesh.userData.isLightTargetControl = true; // ライトターゲット制御用フラグ
    spotLightTargetControlMesh.userData.name = `light_target_control`;
    roomGroup.add(spotLightTargetControlMesh); 
    
    // SpotLightのターゲットを制御メッシュのワールド位置に同期させる
    spotLight.target.position.set(0, 0.05, 0);
    scene.add(spotLight.target);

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
    dragPlane = plane; 
    // === 1-10. 回転ガイドリングの初期化 ===
    rotationGuide = createRotationGuide(); 
    // イベントリスナー
    renderer.domElement.addEventListener('pointerdown', onPointerDown, false);
    renderer.domElement.addEventListener('pointermove', onPointerMove, false);
    renderer.domElement.addEventListener('pointerup', onPointerUp, false);
    
    window.addEventListener('resize', onWindowResize, false);
    // 保存/戻すボタンのイベントリスナー
    document.getElementById('saveButton').addEventListener('click', saveState);
    document.getElementById('loadButton').addEventListener('click', loadState);
}
// 2. 描画ループ関数：アニメーションの心臓部
function animate() {
    requestAnimationFrame(animate); // ブラウザの再描画タイミングに合わせてループを継続
    controls.update();// カメラ操作のダンピング効果を適用するために更新が必要
    // スポットライトのターゲット位置を制御メッシュのワールド位置に同期
    if (spotLightTargetControlMesh) {
        // roomGroupの子要素として動かしているので、そのワールド位置を取得
        spotLightTargetControlMesh.updateWorldMatrix(true, false);
        spotLight.target.position.setFromMatrixPosition(spotLightTargetControlMesh.matrixWorld);
    }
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
            //showCustomDialog(`3Dモデル「${url}」のロードに失敗しました。`, true);
        }
    );
}
// 8. --- マウスイベントハンドラー ---
function updateMouse(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}
// 9. マウスボタンが押されたとき (ドラッグ/回転開始)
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
        
        // 複合オブジェクト（THREE.Group）の一部である場合、親のGroupを選択する
        if (hitObject.parent.userData.isComposite) {
            selectedObject = hitObject.parent;
        } else if (hitObject.userData.draggable) { 
            // 単純なBoxGeometry（デスクや棚）が直接当たった場合
            selectedObject = hitObject;
        } else {
            // 当たったが、ドラッグ不可（例：床）の場合
            selectedObject = null;
            return;
        }
        // selectedObject の Y位置 (ピボットの位置) を取得
        const objectY = selectedObject.position.y; 
        // ドラッグ平面と操作モードを決定
        if (selectedObject.userData.isLightControl || selectedObject.userData.isLightTargetControl) {
            // ライト制御メッシュ (位置/ターゲット) の場合、カメラ視線に垂直な平面で移動（3Dドラッグ）
            dragPlane = new THREE.Plane();
            const worldPosition = new THREE.Vector3();
            selectedObject.getWorldPosition(worldPosition);
            
            // カメラの視線方向に垂直な平面の法線を設定
            camera.getWorldDirection(dragPlane.normal); 
            dragPlane.normal.negate(); 
            
            // 平面の定数 (ワールド座標での距離) を計算
            dragPlane.constant = -dragPlane.normal.dot(worldPosition);
            // ライト制御メッシュは常に移動モード
            isDragging = true;
            isRotating = false; 
            rotationGuide.visible = false;
            offset.set(0, 0, 0); 
            
        } else {
            dragPlane = plane; // Y=0平面
            // Shiftキーが押されていたら回転モード、そうでなければ移動モード
            if (event.shiftKey) { 
                isRotating = true;
                isDragging = false; 
                
                // リングの高さをオブジェクトのピボット (Y位置) に設定
                rotationGuide.position.set(selectedObject.position.x, objectY, selectedObject.position.z);
                rotationGuide.rotation.y = 0; 
                rotationGuide.visible = true;
                updateExtensionLines(selectedObject, rotationGuide);
            } else {
                isDragging = true;
                isRotating = false;

                rotationGuide.visible = false;
                // 移動モードの場合のみオフセットを計算
                if(raycaster.ray.intersectPlane(dragPlane, offset)){
        		isDragging = true;
                }else{
                        isDragging = false; 
                        selectedObject = null;
                }
            }
        }        
        controls.enabled = false;
    } else {
        // 何も選択されなかった場合は、選択を解除、ガイドを非表示
        selectedObject = null;
        isDragging = false;
        isRotating = false;
        rotationGuide.visible = false; 
        rotationGuide.children.find(c => c.userData.isExtension)?.clear();
        controls.enabled = true;
    }
}
// 10.マウスが移動したとき (ドラッグ中)
function onPointerMove(event) {
    
    if (!selectedObject) return;

    updateMouse(event);
    raycaster.setFromCamera(mouse, camera);
    
    const objectY = selectedObject.position.y; 
    
    if (isDragging) { // === 移動ロジック ===
        let intersection = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(dragPlane, intersection)) {
            
            if (selectedObject.userData.isLightControl) {
                // ライト制御メッシュ (位置): 3D空間で自由に移動
                selectedObject.position.copy(intersection);
                spotLight.position.copy(selectedObject.position); // ライトの位置も更新
                
            } else if (selectedObject.userData.isLightTargetControl) {
                // ライトターゲットメッシュ (向き): 3D空間で自由に移動
                selectedObject.position.copy(intersection);
                // SpotLightのターゲット位置はanimate()で更新される
            } else {
                // 家具: Y=0平面上での移動
                // 1. 現在の交点 (intersection) と前回の交点 (offset) の差分を計算
                const delta = intersection.clone().sub(offset); // delta = World_Move_Vector
                // 2. 選択オブジェクトの現在の位置 (ローカル) に差分を加える
                selectedObject.position.add(delta);
                // 3. Y位置を元の高さに固定
                selectedObject.position.y = objectY; 
                // 4. 次のフレームのために offset を現在の交点に更新
                offset.copy(intersection);

                if (rotationGuide.visible) {
                     rotationGuide.position.set(selectedObject.position.x, objectY, selectedObject.position.z);
                }
            }
        }
    } else if (isRotating) { // === 回転ロジック (回転ガイドへの Raycastによる角度指定) ===
        const guideRing = rotationGuide.children.find(c => c.type === 'Mesh');

        if (guideRing) {
            const intersects = raycaster.intersectObject(guideRing, true);
            if (intersects.length > 0) {
                const intersectionPoint = intersects[0].point;
                const centerPoint = selectedObject.position.clone();
                const vector = intersectionPoint.clone().sub(centerPoint);
                
                let newAngleRad = Math.atan2(vector.x, vector.z); 
                
                const snappedAngleDeg = Math.round(THREE.MathUtils.radToDeg(newAngleRad));
                const finalAngleRad = THREE.MathUtils.degToRad(snappedAngleDeg);
                selectedObject.rotation.y = finalAngleRad;
                rotationGuide.position.copy(selectedObject.position);
                
                updateExtensionLines(selectedObject, rotationGuide);
            }
        }
    }
}
// 11.マウスボタンが離されたとき (終了)
function onPointerUp(event) {
    if (isDragging || isRotating) { 
        isDragging = false;
        isRotating = false;
        selectedObject = null;
        // ガイドを非表示にする
        rotationGuide.visible = false;
        rotationGuide.children.find(c => c.userData.isExtension)?.clear();
        // カメラ操作を再有効化
        controls.enabled = true;
    }
}
// 12.オブジェクトの現在の回転に合わせて引き出しガイド線を作成・更新する
function updateExtensionLines(object, guide) {
    const ringInnerRadius = 2.8; 
    const extensionLinesGroup = guide.children.find(c => c.userData.isExtension);
    if (!extensionLinesGroup) return;
    extensionLinesGroup.clear(); 
    const lineMaterial = new THREE.LineBasicMaterial({ color: 0xff0000, linewidth: 2 });
    
    const rotationMatrix = new THREE.Matrix4().makeRotationY(object.rotation.y);
    
    // 1. Z軸方向の線
    const startZ = new THREE.Vector3(0, 0, -ringInnerRadius);
    const endZ = new THREE.Vector3(0, 0, ringInnerRadius);
    startZ.applyMatrix4(rotationMatrix); 
    endZ.applyMatrix4(rotationMatrix); 
    const pointsZ = [];
    pointsZ.push(startZ);
    pointsZ.push(endZ);
    const geoZ = new THREE.BufferGeometry().setFromPoints(pointsZ);
    const lineZ = new THREE.Line(geoZ, lineMaterial);
    
    // 2. X軸方向の線 
    const startX = new THREE.Vector3(-ringInnerRadius, 0, 0);
    const endX = new THREE.Vector3(ringInnerRadius, 0, 0);
    startX.applyMatrix4(rotationMatrix); 
    endX.applyMatrix4(rotationMatrix); 
    const pointsX = [];
    pointsX.push(startX);
    pointsX.push(endX);
    const geoX = new THREE.BufferGeometry().setFromPoints(pointsX);
    const lineX = new THREE.Line(geoX, lineMaterial);
    extensionLinesGroup.add(lineZ);
    extensionLinesGroup.add(lineX);
}
// 13.回転ガイド（リングと目盛）を作成する 
function createRotationGuide() {
    const guideGroup = new THREE.Group();
    
    const innerRadius = 2.8; 
    const outerRadius = 3.3; 
    const segments = 360;    
    
    // 1. リング本体 (Raycastターゲット)
    const ringGeometry = new THREE.RingGeometry(innerRadius, outerRadius, segments, 1, 0, Math.PI * 2);
    const ringMaterial = new THREE.MeshBasicMaterial({ 
        color: 0xffff00, 
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8
    });
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.05; 
    guideGroup.add(ring);
    // 2. 5度ごとの目盛線を作成
    const majorLineMaterial = new THREE.LineBasicMaterial({ color: 0x000000, linewidth: 3 }); 
    const minorLineMaterial = new THREE.LineBasicMaterial({ color: 0x000000, linewidth: 1 }); 
    
    const majorLineVertices = []; 
    const minorLineVertices = []; 
    
    for (let i = 0; i < 360; i += 5) { 
        const angle = THREE.MathUtils.degToRad(i);
        
        let lineLength;
        let isMajor = false;
        if (i % 90 === 0) { 
            lineLength = 0.4; 
            isMajor = true;
        } else if (i % 45 === 0) { 
            lineLength = 0.3;
        } else if (i % 15 === 0) { 
            lineLength = 0.2;
        } else { 
            lineLength = 0.1;
        }
        
        const currentOuterRadius = outerRadius + lineLength; 
        
        const targetVertices = isMajor ? majorLineVertices : minorLineVertices;
        targetVertices.push(Math.cos(angle) * innerRadius, 0.06, Math.sin(angle) * innerRadius); 
        targetVertices.push(Math.cos(angle) * currentOuterRadius, 0.06, Math.sin(angle) * currentOuterRadius);
    }
    
    // 細い線を追加
    const minorLineGeometry = new THREE.BufferGeometry();
    minorLineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(minorLineVertices, 3));
    const minorLines = new THREE.LineSegments(minorLineGeometry, minorLineMaterial);
    guideGroup.add(minorLines);
    
    // 太い線を追加
    const majorLineGeometry = new THREE.BufferGeometry();
    majorLineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(majorLineVertices, 3));
    const majorLines = new THREE.LineSegments(majorLineGeometry, majorLineMaterial);
    guideGroup.add(majorLines);
    // 3. 引き出し線用のグループを作成し追加
    const extensionLinesGroup = new THREE.Group();
    extensionLinesGroup.position.y = 0.07; 
    extensionLinesGroup.userData.isExtension = true;
    guideGroup.add(extensionLinesGroup); 
    guideGroup.userData.isGuide = true; 
    guideGroup.visible = false; 
    roomGroup.add(guideGroup); // roomGroupに追加
    
    return guideGroup;
}
// ===--- ユーティリティ関数 ---===
// 14.カスタムダイアログボックスにメッセージを表示する
function showCustomDialog(message, isError = false) {
    const dialog = document.getElementById('customDialog');
    const msgElement = document.getElementById('dialogMessage');
    
    msgElement.textContent = message;
    dialog.classList.remove('hidden');
    dialog.classList.remove('error');
    if (isError) {
        dialog.classList.add('error');
    }
    // 2秒後に自動的に非表示にする
    setTimeout(() => {
        dialog.classList.add('hidden');
    }, 2000);
}
// --- 状態保存・読み込み関数 ---
// 15.現在の家具とカメラの状態を収集する
function getFurnitureState() {
    // スポットライトの位置をstateに追加
    const lightState = {
        id: spotLightControlMesh.userData.name,
        position: {
            x: spotLightControlMesh.position.x, // 制御メッシュのローカル位置を保存
            y: spotLightControlMesh.position.y,
            z: spotLightControlMesh.position.z
        }
    };
    
    // スポットライトのターゲット位置をstateに追加
    const targetState = {
        id: spotLightTargetControlMesh.userData.name,
        position: {
            x: spotLightTargetControlMesh.position.x, // 制御メッシュのローカル位置を保存
            y: spotLightTargetControlMesh.position.y,
            z: spotLightTargetControlMesh.position.z
        }
    };
    
    // furniture配列にはlightControlMesh/targetControlMeshは含まれていないため、別途収集
    const furnitureState = furniture.map(mesh => ({
        id: mesh.userData.id,
        position: {
            // 家具はroomGroupの子要素なので、ローカル座標を保存
            x: mesh.position.x,
            y: mesh.position.y,
            z: mesh.position.z
        },
        rotation: {
            y: mesh.rotation.y
        }
    }));
    
    return [lightState, targetState, ...furnitureState]; // ターゲットの状態を追加
}
// 16.保存された状態を家具とカメラに適用する
function setFurnitureState(state) {
    if (!state || !state.furniture || state.furniture.length === 0) {
        console.warn("No furniture state found to load.");
        return;
    }
    state.furniture.forEach(savedItem => {
        // IDでライトの位置を検索
        if (savedItem.id === spotLightControlMesh.userData.name) {
            spotLightControlMesh.position.set(savedItem.position.x, savedItem.position.y, savedItem.position.z);
            spotLight.position.copy(spotLightControlMesh.position); // ライト自体も更新
            return;
        }
        
        // IDでライトのターゲットを検索
        if (savedItem.id === spotLightTargetControlMesh.userData.name) {
            spotLightTargetControlMesh.position.set(savedItem.position.x, savedItem.position.y, savedItem.position.z);
            // SpotLightのtargetはanimate()で更新される
            return;
        }
        
        // IDで家具を検索
        const mesh = furniture.find(f => f.userData.id === savedItem.id);
        
        if (mesh) {
            // 位置と回転を適用
            mesh.position.set(savedItem.position.x, savedItem.position.y, savedItem.position.z);
            mesh.rotation.y = savedItem.rotation.y;
        }
    });
    // カメラ位置と注視点を適用
    if (state.camera && state.controlsTarget) {
        camera.position.set(state.camera.x, state.camera.y, state.camera.z);
        controls.target.set(state.controlsTarget.x, state.controlsTarget.y, state.controlsTarget.z);
        controls.update();
    }
}
// 17.現在の状態を localStorage に保存する
function saveState() {
    const state = {
        furniture: getFurnitureState(),
        camera: {
            x: camera.position.x,
            y: camera.position.y,
            z: camera.position.z
        },
        controlsTarget: {
            x: controls.target.x,
            y: controls.target.y,
            z: controls.target.z
        }
    };
    
    try {
        localStorage.setItem('threejsLayoutState', JSON.stringify(state));
        console.log('Layout state saved successfully!');
        // 成功メッセージをカスタムダイアログで表示
        showCustomDialog('現在の位置を保存しました。'); 
    } catch (e) {
        console.error('Failed to save state to localStorage:', e);
        showCustomDialog('レイアウトの保存に失敗しました。', true);
    }
}
// 18.localStorage から状態を読み込む
function loadState() {
    try {
        const savedState = localStorage.getItem('threejsLayoutState');
        if (savedState) {
            const state = JSON.parse(savedState);
            setFurnitureState(state);
            console.log('Layout state loaded successfully!');
        } else {
            console.log('No saved state found.');
            showCustomDialog('保存されたレイアウトは見つかりませんでした。', true); 
        }
    } catch (e) {
        console.error('Failed to load state from localStorage:', e);
        showCustomDialog('レイアウトの読み込みに失敗しました。', true);
    }
}

// 実行
init();
animate();
