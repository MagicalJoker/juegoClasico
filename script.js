// --- CONFIGURACIÓN Y ESTADO ---
const STATE = { MENU: 0, PLAYING: 1, GAME_OVER: 2 };
let currentState = STATE.MENU;
let score = 0;
let frameCount = 0;

const SETTINGS = {
    easy: { speed: 0.15, spawnRate: 90, color: 0x2ecc71 },
    medium: { speed: 0.25, spawnRate: 50, color: 0xf1c40f },
    hard: { speed: 0.45, spawnRate: 25, color: 0xe74c3c }
};
let currentDifficulty = SETTINGS.medium;

// Referencias UI y Audio
const mainMenuScreen = document.getElementById('main-menu');
const gameOverScreen = document.getElementById('game-over');
const hudScreen = document.getElementById('hud');
const scoreText = document.getElementById('final-score');
const menuMusic = document.getElementById('menu-music');
menuMusic.volume = 0.3;

// Intentar reproducir música al cargar
window.addEventListener('click', () => {
    if (currentState !== STATE.PLAYING && menuMusic.paused) {
        menuMusic.play().catch(() => { });
    }
    if (SoundManager.ctx.state === 'suspended') {
        SoundManager.ctx.resume();
    }
}, { once: true });

// --- AUDIO SYSTEM ---
const SoundManager = {
    ctx: new (window.AudioContext || window.webkitAudioContext)(),
    isPlaying: false,
    nextNoteTime: 0,
    timerID: null,
    tempo: 120,
    lookahead: 25.0,
    scheduleAheadTime: 0.1,
    currentNote: 0,
    // Melodía simple: C4, Eb4, G4, Bb4 (Arpegio Cm7)
    notes: [261.63, 311.13, 392.00, 466.16, 392.00, 311.13],

    playNote: function (freq, time) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'square'; // Sonido retro
        osc.frequency.value = freq;

        gain.gain.setValueAtTime(0.1, time);
        gain.gain.exponentialRampToValueAtTime(0.01, time + 0.1);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(time);
        osc.stop(time + 0.1);
    },

    scheduler: function () {
        while (this.nextNoteTime < this.ctx.currentTime + this.scheduleAheadTime) {
            this.playNote(this.notes[this.currentNote], this.nextNoteTime);
            // Avanzar nota: semicorchea (1/4 de beat)
            const secondsPerBeat = 60.0 / this.tempo;
            this.nextNoteTime += 0.25 * secondsPerBeat;

            this.currentNote++;
            if (this.currentNote === this.notes.length) {
                this.currentNote = 0;
            }
        }
        this.timerID = window.setTimeout(this.scheduler.bind(this), this.lookahead);
    },

    start: function () {
        if (this.isPlaying) return;
        if (this.ctx.state === 'suspended') this.ctx.resume();
        this.isPlaying = true;
        this.currentNote = 0;
        this.nextNoteTime = this.ctx.currentTime + 0.05;
        this.scheduler();
    },

    stop: function () {
        this.isPlaying = false;
        window.clearTimeout(this.timerID);
    }
};

// --- THREE.JS SETUP ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a2e);
scene.fog = new THREE.Fog(0x1a1a2e, 15, 60);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 3, 7);
camera.rotation.x = -0.3;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// Luces
scene.add(new THREE.AmbientLight(0xffffff, 0.5));
const dirLight = new THREE.DirectionalLight(0xffffff, 1);
dirLight.position.set(5, 10, 5);
scene.add(dirLight);

// Suelo
const gridHelper = new THREE.GridHelper(200, 40, 0x00aaff, 0x333355);
scene.add(gridHelper);

// Jugador
const playerGeo = new THREE.SphereGeometry(0.5, 32, 32);
const playerMat = new THREE.MeshPhongMaterial({ color: 0xff0055, shininess: 100 });
const player = new THREE.Mesh(playerGeo, playerMat);
player.position.y = 0.5;
scene.add(player);

let obstacles = [];

// --- FUNCIONES DE CONTROL ---

// Estas funciones deben ser globales (window) para que el HTML las reconozca
window.startGame = function (difficulty) {
    currentDifficulty = SETTINGS[difficulty];
    mainMenuScreen.style.display = 'none';
    gameOverScreen.style.display = 'none';
    hudScreen.style.display = 'block';
    menuMusic.pause();
    menuMusic.currentTime = 0;
    SoundManager.start();
    resetGameState();
    currentState = STATE.PLAYING;
}

window.restartGame = function () {
    gameOverScreen.style.display = 'none';
    hudScreen.style.display = 'block';
    menuMusic.pause();
    menuMusic.currentTime = 0;
    SoundManager.start();
    resetGameState();
    currentState = STATE.PLAYING;
}

window.returnToMenu = function () {
    gameOverScreen.style.display = 'none';
    mainMenuScreen.style.display = 'block';
    SoundManager.stop();
    resetGameState();
    currentState = STATE.MENU;
    if (menuMusic.paused) menuMusic.play().catch(() => { });
}

function triggerGameOver() {
    currentState = STATE.GAME_OVER;
    hudScreen.style.display = 'none';
    gameOverScreen.style.display = 'block';
    scoreText.innerText = "Puntuación Final: " + score;
    SoundManager.stop();
    menuMusic.play();
}

function resetGameState() {
    score = 0;
    frameCount = 0;
    hudScreen.innerText = "Puntuación: 0";
    player.position.x = 0;
    obstacles.forEach(obs => scene.remove(obs));
    obstacles = [];
}

function createObstacle() {
    const boxGeo = new THREE.BoxGeometry(1.2, 1.2, 1.2);
    const boxMat = new THREE.MeshPhongMaterial({ color: currentDifficulty.color });
    const obstacle = new THREE.Mesh(boxGeo, boxMat);

    obstacle.position.x = (Math.random() * 10) - 5;
    obstacle.position.y = 0.6;
    obstacle.position.z = -60;

    scene.add(obstacle);
    obstacles.push(obstacle);
}

// --- CONTROLES ---
let moveLeft = false; let moveRight = false;
document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a') moveLeft = true;
    if (e.key === 'ArrowRight' || e.key === 'd') moveRight = true;
});
document.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a') moveLeft = false;
    if (e.key === 'ArrowRight' || e.key === 'd') moveRight = false;
});

// --- BUCLE PRINCIPAL ---
function animate() {
    requestAnimationFrame(animate);
    renderer.render(scene, camera);

    if (currentState !== STATE.PLAYING) {
        gridHelper.position.z += 0.05;
        if (gridHelper.position.z >= 5) gridHelper.position.z = 0;
        return;
    }

    // Lógica Juego
    if (moveLeft && player.position.x > -5) player.position.x -= 0.18;
    if (moveRight && player.position.x < 5) player.position.x += 0.18;

    frameCount++;
    if (frameCount % currentDifficulty.spawnRate === 0) {
        createObstacle();
        score += 10;
        hudScreen.innerText = "Puntuación: " + score;
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
        let obs = obstacles[i];
        obs.position.z += currentDifficulty.speed;
        obs.rotation.x += 0.02;
        obs.rotation.y += 0.02;

        if (obs.position.z > -1 && obs.position.z < 1.5 &&
            Math.abs(obs.position.x - player.position.x) < 1.0) {
            triggerGameOver();
        }

        if (obs.position.z > 10) {
            scene.remove(obs);
            obstacles.splice(i, 1);
        }
    }

    gridHelper.position.z += currentDifficulty.speed;
    if (gridHelper.position.z >= 5) gridHelper.position.z = 0;
}

// Ajuste ventana
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();