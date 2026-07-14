import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const objectConfigs = {
  room: {
    path: new URL('./model/Hello Kitty room.glb', import.meta.url).href,
    position: [0, 2.5, 0],
    rotation: [0, -Math.PI/2, 0],
    scale: [5, 5, 5],
  },
  bed: {
    path: new URL('./model/Hello Kitty bed.glb', import.meta.url).href,
    position: [-2.3, 1.4, 1.5],
    rotation: [0,Math.PI/2, 0],
    scale: [2.2, 2.2, 2.2],
  },
  bookshelf: {
    path: new URL('./model/Hello Kitty Bookshelf.glb', import.meta.url).href,
    position: [-2, 1.9, -2.8],
    rotation: [0,0, 0],
    scale: [2.5,2.5, 2.5],
  },
  character: {
    path: new URL('./model/hello_kitty_character/scene.gltf', import.meta.url).href,
    position: [0, 0, 2.2],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  },
};

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111827);
scene.fog = new THREE.Fog(0x111827, 10, 45);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 4.5, 8);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.target.set(0, 1.4, 0);
controls.maxDistance = 20;
controls.minDistance = 4;
controls.maxPolarAngle = Math.PI / 2 - 0.05;
controls.update();

const ambientLight = new THREE.AmbientLight(0xffffff, 1.15);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 1.2);
directionalLight.position.set(6, 10, 4);
directionalLight.castShadow = true;
scene.add(directionalLight);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.95, metalness: 0.05 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const clock = new THREE.Clock();
const keys = {};
const moveSpeed = 4.8;
const acceleration = 18.0;
const deceleration = 16.0;
const rotationSpeed = 10.0;
const cameraFollowSpeed = 8.0;
const characterGroup = new THREE.Group();
scene.add(characterGroup);

const worldUp = new THREE.Vector3(0, 1, 0);
const cameraForward = new THREE.Vector3();
const cameraRight = new THREE.Vector3();
const desiredVelocity = new THREE.Vector3();
const velocity = new THREE.Vector3();
const cameraTarget = new THREE.Vector3();
const moveDirection = new THREE.Vector3();
const targetQuaternion = new THREE.Quaternion();
const forwardAxis = new THREE.Vector3(0, 0, 1);

let roomBounds = null;
let characterLoaded = false;

const gltfLoader = new GLTFLoader();

function loadModel(name, config) {
  gltfLoader.load(
    config.path,
    (gltf) => {
      const model = gltf.scene;

      model.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      model.position.set(...config.position);
      model.rotation.set(...config.rotation);
      model.scale.set(...config.scale);

      if (name === 'character') {
        model.position.set(0, 0, 0);
        characterGroup.add(model);
        characterGroup.position.set(...config.position);
        characterGroup.rotation.set(...config.rotation);
        characterGroup.scale.set(...config.scale);
        characterLoaded = true;
      } else {
        scene.add(model);
      }

      if (name === 'room') {
        const box = new THREE.Box3().setFromObject(model);
        roomBounds = box;
      }
    },
    undefined,
    (error) => {
      console.error(`Failed to load ${name}:`, error);
    }
  );
}

Object.entries(objectConfigs).forEach(([name, config]) => loadModel(name, config));

function updateCharacter(delta) {
  if (!characterLoaded) return;

  let moveForward = 0;
  let moveRight = 0;

  if (keys['KeyW']) moveForward += 1;
  if (keys['KeyS']) moveForward -= 1;
  if (keys['KeyA']) moveRight -= 1;
  if (keys['KeyD']) moveRight += 1;

  const inputLength = Math.hypot(moveForward, moveRight);
  if (inputLength > 0) {
    moveForward /= inputLength;
    moveRight /= inputLength;
  }

  desiredVelocity.set(0, 0, 0);
  if (inputLength > 0) {
    camera.getWorldDirection(cameraForward);
    cameraForward.y = 0;
    cameraForward.normalize();

    cameraRight.crossVectors(cameraForward, worldUp).normalize();

    moveDirection.copy(cameraForward).multiplyScalar(moveForward);
    moveDirection.addScaledVector(cameraRight, moveRight);
    moveDirection.normalize();

    desiredVelocity.copy(moveDirection).multiplyScalar(moveSpeed);
  }

  const accelAlpha = 1 - Math.exp(-acceleration * delta);
  const dampingAlpha = 1 - Math.exp(-deceleration * delta);

  if (desiredVelocity.lengthSq() > 0.0001) {
    velocity.lerp(desiredVelocity, accelAlpha);
  } else {
    velocity.lerp(desiredVelocity, dampingAlpha);
  }

  if (velocity.lengthSq() < 0.0001) {
    velocity.set(0, 0, 0);
  }

  characterGroup.position.addScaledVector(velocity, delta);

  if (roomBounds) {
    const margin = 0.7;
    characterGroup.position.x = THREE.MathUtils.clamp(
      characterGroup.position.x,
      roomBounds.min.x + margin,
      roomBounds.max.x - margin
    );
    characterGroup.position.z = THREE.MathUtils.clamp(
      characterGroup.position.z,
      roomBounds.min.z + margin,
      roomBounds.max.z - margin
    );
  }

  if (velocity.lengthSq() > 0.0001) {
    moveDirection.copy(velocity).normalize();
    targetQuaternion.setFromUnitVectors(forwardAxis, moveDirection);
    characterGroup.quaternion.slerp(targetQuaternion, 1 - Math.exp(-rotationSpeed * delta));
  }

  cameraTarget.set(characterGroup.position.x, 1.4, characterGroup.position.z);
  controls.target.lerp(cameraTarget, 1 - Math.exp(-cameraFollowSpeed * delta));
}

function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  updateCharacter(delta);
  controls.update();
  renderer.render(scene, camera);
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

window.addEventListener('resize', onResize);
window.addEventListener('keydown', (event) => {
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) {
    event.preventDefault();
  }
  keys[event.code] = true;
});
window.addEventListener('keyup', (event) => {
  keys[event.code] = false;
});

animate();
