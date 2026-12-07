import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BallData } from './types';
import { ALL_QUESTIONS, COLORS, TOTAL_BALLS, STORAGE_NAME } from './data';

const MSG_WRONG = "Неверно, попробуй ещё раз!";
const MSG_EMPTY = "Сначала напиши ответ!";
const WIN_DELAY_MS = 400;
const AUTO_ROTATE_SPEED = 0.005;
const SPIRAL_TURNS = 3.5;

let doneBalls: number[] = [];
let activeBall: BallData | null = null;

const savedData = localStorage.getItem(STORAGE_NAME);
if (savedData) {
    doneBalls = JSON.parse(savedData);
}

const canvasBox = document.getElementById("canvas-box") as HTMLDivElement;
const popup = document.getElementById("popup") as HTMLDivElement;
const titleNum = document.getElementById("title-num") as HTMLHeadingElement;
const qText = document.getElementById("q-text") as HTMLParagraphElement;
const inp = document.getElementById("user-ans") as HTMLInputElement;
const errText = document.getElementById("err-msg") as HTMLParagraphElement;
const okBtn = document.getElementById("btn-ok") as HTMLButtonElement;
const noBtn = document.getElementById("btn-no") as HTMLButtonElement;
const scoreText = document.getElementById("score-text") as HTMLSpanElement;
const topResetBtn = document.getElementById("top-reset-btn") as HTMLButtonElement;
const winPopup = document.getElementById("win-popup") as HTMLDivElement;
const restartBtn = document.getElementById("btn-restart") as HTMLButtonElement;
const winCloseBtn = document.getElementById("btn-win-close") as HTMLButtonElement;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 3.8, 10.5);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
canvasBox.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 2.7, 0);
controls.minDistance = 5;
controls.maxDistance = 16;
controls.maxPolarAngle = Math.PI / 2 + 0.05;

const ambientLight = new THREE.AmbientLight(0xffffff, 0.75);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
dirLight.position.set(5, 10, 7);
scene.add(dirLight);

const treeGroup = new THREE.Group();
scene.add(treeGroup);

const trunkGeo = new THREE.CylinderGeometry(0.35, 0.45, 1.2, 16);
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6e473b });
const trunk = new THREE.Mesh(trunkGeo, trunkMat);
trunk.position.y = 0.6;
treeGroup.add(trunk);

const tierColors = [0x2d6a4f, 0x367c5d, 0x40916c, 0x52b788];
const tiersData = [
    { r: 2.3, h: 2.2, y: 1.9 },
    { r: 1.9, h: 2.0, y: 2.9 },
    { r: 1.45, h: 1.8, y: 3.8 },
    { r: 0.95, h: 1.5, y: 4.6 }
];

tiersData.forEach((t, idx) => {
    const geo = new THREE.ConeGeometry(t.r, t.h, 24);
    const mat = new THREE.MeshStandardMaterial({ color: tierColors[idx], roughness: 0.8 });
    const cone = new THREE.Mesh(geo, mat);
    cone.position.y = t.y;
    treeGroup.add(cone);
});

const starGeo = new THREE.OctahedronGeometry(0.42, 0);
const starMat = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    emissive: 0xffaa00,
    emissiveIntensity: 0.7
});
const star = new THREE.Mesh(starGeo, starMat);
star.position.y = 5.55;
treeGroup.add(star);

const groundGeo = new THREE.CylinderGeometry(6, 7, 0.5, 32);
const groundMat = new THREE.MeshStandardMaterial({ color: 0x4b69a6 });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.position.y = -0.25;
scene.add(ground);

function createBallTexture(colorHex: string, num: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = colorHex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(num), 64, 64);
    ctx.fillText(String(num), 192, 64);

    return new THREE.CanvasTexture(canvas);
}

const ballMeshes: THREE.Mesh[] = [];

ALL_QUESTIONS.forEach((item, index) => {
    const t = index / (TOTAL_BALLS - 1);
    const y = 1.15 + t * 3.7;
    const radius = 2.25 * (1 - t * 0.76);
    const angle = t * Math.PI * 2 * SPIRAL_TURNS;

    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    const colorHex = COLORS[index % COLORS.length];
    const texture = createBallTexture(colorHex, item.id);

    const geo = new THREE.SphereGeometry(0.22, 24, 24);
    const mat = new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.35,
        emissive: new THREE.Color(colorHex),
        emissiveIntensity: 0
    });

    const ball = new THREE.Mesh(geo, mat);
    ball.position.set(x, y, z);
    ball.lookAt(x * 2, y, z * 2);
    ball.rotateY(-Math.PI / 2);
    ball.userData = { quest: item, colorHex: colorHex };

    treeGroup.add(ball);
    ballMeshes.push(ball);
});

function updateBallsVisual() {
    scoreText.innerText = `Горит: ${doneBalls.length} / ${TOTAL_BALLS}`;

    ballMeshes.forEach((mesh) => {
        const quest: BallData = mesh.userData.quest;
        const mat = mesh.material as THREE.MeshStandardMaterial;

        if (!doneBalls.includes(quest.id)) {
            mat.emissiveIntensity = 0; // неразгаданные не светятся
            mat.color.setHex(0x666666); // приглушаем цвет, чтобы разница сразу бросалась в глаза
        } else {
            mat.color.setHex(0xffffff); // возвращаем полную яркость отгаданным
        }
    });
}

const snowCount = 250;
const snowGeo = new THREE.BufferGeometry();
const snowPositions = new Float32Array(snowCount * 3);

for (let i = 0; i < snowCount * 3; i += 3) {
    snowPositions[i] = (Math.random() - 0.5) * 18;
    snowPositions[i + 1] = Math.random() * 12;
    snowPositions[i + 2] = (Math.random() - 0.5) * 18;
}
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
const snowMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.1 });
const snowPoints = new THREE.Points(snowGeo, snowMat);
scene.add(snowPoints);

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };

window.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
});

window.addEventListener('pointerup', (e) => {
    if (!popup.classList.contains('hide') || !winPopup.classList.contains('hide')) return;

    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (dist > 5) return;

    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(ballMeshes);

    if (hits.length > 0) {
        const clickedBall = hits[0].object as THREE.Mesh;
        showQuestion(clickedBall.userData.quest);
    }
});

window.addEventListener('pointermove', (e) => {
    if (!popup.classList.contains('hide') || !winPopup.classList.contains('hide')) {
        document.body.style.cursor = 'default';
        return;
    }
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(ballMeshes);
    document.body.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
});

function showQuestion(ball: BallData) {
    activeBall = ball;
    titleNum.innerText = `Шарик №${ball.id} из ${TOTAL_BALLS}`;
    qText.innerText = ball.question;
    inp.value = "";
    errText.innerText = "";

    popup.classList.remove("hide");
    inp.focus();
}

function hideQuestion() {
    popup.classList.add("hide");
    activeBall = null;
}

function checkUserAnswer() {
    if (!activeBall) return;

    const text = inp.value.trim().toLowerCase();
    if (text === "") {
        errText.innerText = MSG_EMPTY;
        return;
    }

    if (activeBall.answers.includes(text)) {
        if (!doneBalls.includes(activeBall.id)) {
            doneBalls.push(activeBall.id);
            localStorage.setItem(STORAGE_NAME, JSON.stringify(doneBalls));
        }
        updateBallsVisual();
        hideQuestion();

        if (doneBalls.length === TOTAL_BALLS) {
            setTimeout(() => {
                winPopup.classList.remove("hide");
            }, WIN_DELAY_MS);
        }
    } else {
        errText.innerText = MSG_WRONG;
    }
}

function resetGame() {
    doneBalls = [];
    localStorage.removeItem(STORAGE_NAME);
    winPopup.classList.add("hide");
    updateBallsVisual();
}

okBtn.addEventListener("click", checkUserAnswer);
noBtn.addEventListener("click", hideQuestion);
restartBtn.addEventListener("click", resetGame);
topResetBtn.addEventListener("click", resetGame);
winCloseBtn.addEventListener("click", () => winPopup.classList.add("hide"));

inp.addEventListener("keypress", (event: KeyboardEvent) => {
    if (event.key === "Enter") checkUserAnswer();
});

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
    requestAnimationFrame(animate);

    if (popup.classList.contains('hide')) {
        treeGroup.rotation.y += AUTO_ROTATE_SPEED;
    }

    star.rotation.y += 0.015;

    // Мигание отгаданных шариков (эффект гирлянды)
    const time = Date.now() * 0.006;
    ballMeshes.forEach((mesh, index) => {
        const quest: BallData = mesh.userData.quest;
        if (doneBalls.includes(quest.id)) {
            const mat = mesh.material as THREE.MeshStandardMaterial;mat.emissiveIntensity = 0.8 + Math.sin(time + index * 0.7) * 0.5;
        }
    });

    const pos = snowGeo.attributes.position.array as Float32Array;
    for (let i = 1; i < pos.length; i += 3) {
        pos[i] -= 0.025;
        if (pos[i] < 0) pos[i] = 12;
    }
    snowGeo.attributes.position.needsUpdate = true;

    controls.update();
    renderer.render(scene, camera);
}

updateBallsVisual();
animate();