import { Canvas, useFrame, useLoader, useThree, type ThreeEvent } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { hasWebGL } from "./webgl";

/**
 * 可走进去的 3D 房间。
 *
 * 模型来自 `tools/blender/build_room.py` 导出的 `public/models/room.glb`，网页按名字找物体：
 * - `furniture_<id>`   可点击的家具（点击后由调用方决定跳转 / 弹窗）
 * - `slot_<slotId>`    展示位锚点（id 与数据库 `roomItems.slotId` 一致）
 * - `walk_bounds`      可行走范围（自定义属性 min/max）
 * - `collider_<name>`  不可穿过的家具占位（自定义属性 min/max）
 *
 * 现在模型是脚本用盒子拼的占位，只保证链路与交互可用，不代表最终观感。
 * 换模型时只要沿用上面的命名约定，这个组件不用改。
 *
 * 画布里的每个可点物体，调用方都要在画布外提供等价入口（键盘 / 读屏可达）。
 */

export interface Box2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WalkApi {
  walkTo: (x: number, z: number, then?: () => void) => void;
  teleport: (x: number, z: number, yaw: number) => void;
  joystick: { x: number; y: number };
  /** 当前位置（只读用途：算「走到物体跟前」的站位） */
  position: { x: number; z: number };
}

export interface Room3DFurniture {
  name: string;
  x: number;
  z: number;
  radius: number;
}

export interface Room3DSlot {
  id: string;
  x: number;
  z: number;
}

export interface Room3DInfo {
  bounds: Box2D;
  furniture: Room3DFurniture[];
  slots: Room3DSlot[];
}

export interface PlacedItem {
  imageUrl: string;
  name: string;
}

export interface Room3DStageProps {
  /** 已摆放的收藏品：slotId → 物品。会在对应锚点渲染成一张朝向镜头的贴图 */
  placed?: Record<string, PlacedItem>;
  /** 布置模式：显示全部展示位圆环（平时只显示已摆放的物品） */
  showSlots?: boolean;
  onSlot?: (slotId: string) => void;
  onFurniture?: (name: string) => void;
  /** 模型加载完成后回调一次，带上房间信息与行走接口（画布外的等价按钮要用） */
  onReady?: (info: Room3DInfo, api: WalkApi) => void;
  /** 左上角的操作提示；传 null 不显示 */
  hint?: string | null;
  showJoystick?: boolean;
  /** 右上角「回到门口」按钮文案；传 null 不显示 */
  resetLabel?: string | null;
  className?: string;
}

export const ROOM3D_MODEL_URL = "/models/room.glb";
export const ROOM3D_START = { x: 0, z: 1.8, yaw: 0 };

export const ROOM3D_FURNITURE_LABEL: Record<string, string> = {
  desk: "书桌",
  bookshelf: "书架",
  fireplace: "壁炉",
  door: "门",
};

const BODY_RADIUS = 0.3;
const EYE_HEIGHT = 1.55;
const WALK_SPEED = 2.2;
const TURN_SPEED = 3.2;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function blocked(x: number, z: number, colliders: Box2D[]): boolean {
  return colliders.some(
    (b) =>
      x > b.minX - BODY_RADIUS &&
      x < b.maxX + BODY_RADIUS &&
      z > b.minZ - BODY_RADIUS &&
      z < b.maxZ + BODY_RADIUS,
  );
}

/** 位置修正：限制在房间内，且不穿过家具（按轴回退，贴墙滑行） */
function resolve(nx: number, nz: number, ox: number, oz: number, bounds: Box2D, colliders: Box2D[]) {
  let x = clamp(nx, bounds.minX, bounds.maxX);
  let z = clamp(nz, bounds.minZ, bounds.maxZ);
  if (blocked(x, z, colliders)) {
    if (!blocked(x, oz, colliders)) z = oz;
    else if (!blocked(ox, z, colliders)) x = ox;
    else {
      x = ox;
      z = oz;
    }
  }
  return { x, z };
}

/** 站位离物体中心的距离：按物体大小留出一步，别贴脸 */
export function standOff(radius: number): number {
  return clamp(radius + 1.0, 1.2, 2.4);
}

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function Walker({
  walk,
  bounds,
  colliders,
}: {
  walk: React.MutableRefObject<WalkApi>;
  bounds: Box2D;
  colliders: Box2D[];
}) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const state = useRef({
    x: ROOM3D_START.x,
    z: ROOM3D_START.z,
    yaw: ROOM3D_START.yaw,
    keys: new Set<string>(),
    target: null as null | { x: number; z: number; then?: () => void; autoYaw: boolean },
    drag: null as null | { x: number; moved: number },
  });

  useEffect(() => {
    camera.rotation.order = "YXZ";

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      state.current.keys.add(event.code);
    };
    const onKeyUp = (event: KeyboardEvent) => state.current.keys.delete(event.code);

    const element = gl.domElement;
    const onPointerDown = (event: PointerEvent) => {
      state.current.drag = { x: event.clientX, moved: 0 };
    };
    const onPointerMove = (event: PointerEvent) => {
      const drag = state.current.drag;
      if (!drag) return;
      const dx = event.clientX - drag.x;
      drag.x = event.clientX;
      drag.moved += Math.abs(dx);
      state.current.yaw -= dx * 0.005;
      // 手动转过视角后，自动行走不再抢镜头
      if (drag.moved > 8 && state.current.target) state.current.target.autoYaw = false;
    };
    const onPointerUp = () => {
      state.current.drag = null;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    element.addEventListener("pointerdown", onPointerDown);
    element.addEventListener("pointermove", onPointerMove);
    element.addEventListener("pointerup", onPointerUp);
    element.addEventListener("pointercancel", onPointerUp);

    walk.current.walkTo = (x, z, then) => {
      state.current.target = { x, z, then, autoYaw: true };
    };
    walk.current.teleport = (x, z, yaw) => {
      state.current.x = x;
      state.current.z = z;
      state.current.yaw = yaw;
      state.current.target = null;
    };

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      element.removeEventListener("pointerdown", onPointerDown);
      element.removeEventListener("pointermove", onPointerMove);
      element.removeEventListener("pointerup", onPointerUp);
      element.removeEventListener("pointercancel", onPointerUp);
    };
  }, [camera, gl, walk]);

  useFrame((_, delta) => {
    const s = state.current;
    const dt = Math.min(delta, 0.05);
    const sin = Math.sin(s.yaw);
    const cos = Math.cos(s.yaw);

    let forward = 0;
    let right = 0;
    if (s.keys.has("KeyW") || s.keys.has("ArrowUp")) forward += 1;
    if (s.keys.has("KeyS") || s.keys.has("ArrowDown")) forward -= 1;
    if (s.keys.has("KeyD") || s.keys.has("ArrowRight")) right += 1;
    if (s.keys.has("KeyA") || s.keys.has("ArrowLeft")) right -= 1;
    forward += walk.current.joystick.y;
    right += walk.current.joystick.x;

    if (Math.abs(forward) > 0.01 || Math.abs(right) > 0.01) {
      // 手动移动优先：取消自动行走
      s.target = null;
      const nx = s.x + (-sin * forward + cos * right) * WALK_SPEED * dt;
      const nz = s.z + (-cos * forward - sin * right) * WALK_SPEED * dt;
      const next = resolve(nx, nz, s.x, s.z, bounds, colliders);
      s.x = next.x;
      s.z = next.z;
    } else if (s.target) {
      const dx = s.target.x - s.x;
      const dz = s.target.z - s.z;
      const distance = Math.hypot(dx, dz);
      const done = s.target.then;
      if (distance < 0.15) {
        s.target = null;
        done?.();
      } else {
        // 自动行走时把镜头转向前进方向，走完正好面对目标（拖拽会取消）
        if (s.target.autoYaw && !s.drag && distance > 0.3) {
          const want = Math.atan2(-dx, -dz);
          const diff = Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw));
          s.yaw += clamp(diff, -TURN_SPEED * dt, TURN_SPEED * dt);
        }
        const step = Math.min(distance, WALK_SPEED * dt);
        const next = resolve(s.x + (dx / distance) * step, s.z + (dz / distance) * step, s.x, s.z, bounds, colliders);
        const moved = Math.hypot(next.x - s.x, next.z - s.z);
        s.x = next.x;
        s.z = next.z;
        // 目标点在家具里走不到：到跟前就触发，不再原地踏步
        if (moved < 0.001) {
          s.target = null;
          done?.();
        }
      }
    }

    camera.position.set(s.x, EYE_HEIGHT, s.z);
    camera.rotation.y = s.yaw;
    camera.rotation.x = -0.08;
    walk.current.position.x = s.x;
    walk.current.position.z = s.z;
  });

  return null;
}

/** 已摆放的收藏品：一张始终朝向镜头的贴图，立在锚点上 */
function PlacedSprite({ url, upright }: { url: string; upright: boolean }) {
  const texture = useMemo(() => {
    const loaded = new THREE.TextureLoader().load(url);
    loaded.colorSpace = THREE.SRGBColorSpace;
    return loaded;
  }, [url]);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <sprite
      position={upright ? [0, 0, 0.05] : [0, 0.02, 0]}
      scale={[0.5, 0.5, 1]}
      center={upright ? [0.5, 0.5] : [0.5, 0]}
    >
      <spriteMaterial map={texture} transparent depthWrite={false} />
    </sprite>
  );
}

interface RoomProps {
  walk: React.MutableRefObject<WalkApi>;
  placed?: Record<string, PlacedItem>;
  showSlots: boolean;
  onFurniture?: (name: string) => void;
  onSlot?: (slotId: string) => void;
  onReady: (info: Room3DInfo) => void;
}

function Room({ walk, placed, showSlots, onFurniture, onSlot, onReady }: RoomProps) {
  const gltf = useLoader(GLTFLoader, ROOM3D_MODEL_URL);
  const [hoverSlot, setHoverSlot] = useState<string | null>(null);

  const info = useMemo(() => {
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const bounds: Box2D = { minX: -4, maxX: 4, minZ: -3, maxZ: 3 };
    const colliders: Box2D[] = [];
    const slots: { id: string; position: THREE.Vector3 }[] = [];
    const furniture: { name: string; position: THREE.Vector3; radius: number }[] = [];

    root.traverse((obj) => {
      const name = obj.name;
      const extras = obj.userData as { min?: number[]; max?: number[] };
      // Blender 的 XY 平面 = three 的 XZ 平面（z = -y）
      if (extras.min && extras.max) {
        const box: Box2D = {
          minX: extras.min[0],
          maxX: extras.max[0],
          minZ: -extras.max[1],
          maxZ: -extras.min[1],
        };
        if (name === "walk_bounds") Object.assign(bounds, box);
        else if (name.startsWith("collider_")) colliders.push(box);
      }
      if (name.startsWith("slot_")) slots.push({ id: name.slice(5), position: obj.getWorldPosition(new THREE.Vector3()) });
      if (name.startsWith("furniture_")) {
        const size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
        furniture.push({
          name: name.slice(10),
          position: obj.getWorldPosition(new THREE.Vector3()),
          radius: Math.max(size.x, size.z) / 2,
        });
        // 给整棵子树打标记，点击时向上找最近的家具
        obj.traverse((child) => {
          child.userData.furniture = name.slice(10);
        });
      }
    });
    return { root, bounds, colliders, slots, furniture };
  }, [gltf]);

  useEffect(() => {
    onReady({
      bounds: info.bounds,
      furniture: info.furniture.map((f) => ({ name: f.name, x: f.position.x, z: f.position.z, radius: f.radius })),
      slots: info.slots.map((s) => ({ id: s.id, x: s.position.x, z: s.position.z })),
    });
  }, [info, onReady]);

  /** 走到某个物体跟前再触发行为：站位取「物体朝玩家方向 standOff 米」 */
  const approach = (x: number, z: number, radius: number, then: () => void) => {
    const player = walk.current.position;
    let dx = player.x - x;
    let dz = player.z - z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.01) {
      dx = 0;
      dz = 1;
    } else {
      dx /= distance;
      dz /= distance;
    }
    const gap = standOff(radius);
    walk.current.walkTo(x + dx * gap, z + dz * gap, then);
  };

  return (
    <>
      <color attach="background" args={["#2a1e16"]} />
      <ambientLight intensity={0.85} />
      <directionalLight position={[3, 5, 4]} intensity={1.4} color="#fff1d6" />
      <pointLight position={[3.2, 0.8, -2.4]} intensity={10} distance={6} color="#ff9a4a" />
      <pointLight position={[-1.8, 1.6, -1.4]} intensity={6} distance={6} color="#ffc27a" />

      <primitive
        object={info.root}
        onClick={(event: ThreeEvent<MouseEvent>) => {
          if (event.delta > 6) return; // 拖拽转视角，不算点击
          event.stopPropagation();
          let node: THREE.Object3D | null = event.object;
          while (node && !node.userData.furniture) node = node.parent;
          const target = node ? info.furniture.find((f) => f.name === node?.userData.furniture) : undefined;
          if (target) {
            approach(target.position.x, target.position.z, target.radius, () => onFurniture?.(target.name));
          } else {
            // 点到地板 / 墙：直接走过去
            walk.current.walkTo(event.point.x, event.point.z);
          }
        }}
        onPointerOver={() => document.body.style.setProperty("cursor", "pointer")}
        onPointerOut={() => document.body.style.removeProperty("cursor")}
      />

      {info.slots.map((slot) => {
        const item = placed?.[slot.id];
        if (!showSlots && !item) return null;
        // 墙面 / 窗上的展示位竖着放，其余平放
        const upright = slot.id.startsWith("wall") || slot.id.startsWith("window");
        return (
          <group
            key={slot.id}
            position={slot.position}
            rotation-x={upright ? 0 : Math.PI / 2}
            onClick={(event: ThreeEvent<MouseEvent>) => {
              if (event.delta > 6) return;
              event.stopPropagation();
              approach(slot.position.x, slot.position.z, 0.2, () => onSlot?.(slot.id));
            }}
            onPointerOver={(event: ThreeEvent<PointerEvent>) => {
              event.stopPropagation();
              setHoverSlot(slot.id);
              document.body.style.setProperty("cursor", "pointer");
            }}
            onPointerOut={() => {
              setHoverSlot(null);
              document.body.style.removeProperty("cursor");
            }}
          >
            {showSlots && (
              <mesh>
                <torusGeometry args={[0.2, 0.03, 10, 28]} />
                <meshStandardMaterial
                  color={hoverSlot === slot.id ? "#fff1c4" : "#f0c987"}
                  emissive="#f0c987"
                  emissiveIntensity={hoverSlot === slot.id ? 1.5 : 0.8}
                />
              </mesh>
            )}
            {/* 圆环中间是空的，补一块看不见的圆片，让整个圆都能点 */}
            <mesh>
              <circleGeometry args={[0.24, 24]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
            {item && <PlacedSprite url={item.imageUrl} upright={upright} />}
          </group>
        );
      })}

      <Walker walk={walk} bounds={info.bounds} colliders={info.colliders} />
    </>
  );
}

function Joystick({ joystick }: { joystick: { x: number; y: number } }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef<number | null>(null);

  const update = (clientX: number, clientY: number) => {
    const rect = base.current?.getBoundingClientRect();
    if (!rect) return;
    let dx = (clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    let dy = (clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    const length = Math.hypot(dx, dy);
    if (length > 1) {
      dx /= length;
      dy /= length;
    }
    joystick.x = dx;
    joystick.y = -dy;
    setKnob({ x: dx * 28, y: dy * 28 });
  };

  const reset = () => {
    active.current = null;
    joystick.x = 0;
    joystick.y = 0;
    setKnob({ x: 0, y: 0 });
  };

  return (
    <div
      ref={base}
      className="room3d-joystick"
      role="application"
      aria-label="移动摇杆：拖动它可以在房间里走动"
      onPointerDown={(event) => {
        active.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        update(event.clientX, event.clientY);
      }}
      onPointerMove={(event) => {
        if (active.current === event.pointerId) update(event.clientX, event.clientY);
      }}
      onPointerUp={reset}
      onPointerCancel={reset}
    >
      <span style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}

export default function Room3DStage({
  placed,
  showSlots = false,
  onSlot,
  onFurniture,
  onReady,
  hint = "WASD / 方向键走动 · 左右拖拽转视角 · 点地面或家具会自动走过去并转向它",
  showJoystick = false,
  resetLabel = "回到门口",
  className,
}: Room3DStageProps) {
  const [webgl] = useState(hasWebGL);
  const walk = useRef<WalkApi>({
    walkTo: () => undefined,
    teleport: () => undefined,
    joystick: { x: 0, y: 0 },
    position: { x: ROOM3D_START.x, z: ROOM3D_START.z },
  });
  const reported = useRef(false);

  const handleReady = useMemo(
    () => (info: Room3DInfo) => {
      if (reported.current) return;
      reported.current = true;
      onReady?.(info, walk.current);
    },
    [onReady],
  );

  if (!webgl) {
    return (
      <div className={`room3d-stage room3d-fallback${className ? ` ${className}` : ""}`}>
        当前环境不支持 WebGL，3D 房间无法显示。请切回 2D 房间。
      </div>
    );
  }

  return (
    <div className={`room3d-stage${className ? ` ${className}` : ""}`}>
      <Canvas
        camera={{ position: [ROOM3D_START.x, EYE_HEIGHT, ROOM3D_START.z], fov: 62 }}
        dpr={[1, 1.5]}
        // 首页的舞台是用 transform: scale() 等比缩放的；默认按「缩放后的屏幕尺寸」测量，
        // 画布会比舞台小一圈。offsetSize 让它按布局尺寸测量，画布正好铺满舞台。
        resize={{ offsetSize: true }}
      >
        <Suspense fallback={null}>
          <Room
            walk={walk}
            placed={placed}
            showSlots={showSlots}
            onFurniture={onFurniture}
            onSlot={onSlot}
            onReady={handleReady}
          />
        </Suspense>
      </Canvas>
      {hint && <p className="room3d-hint">{hint}</p>}
      {showJoystick && <Joystick joystick={walk.current.joystick} />}
      {resetLabel && (
        <button
          type="button"
          className="room3d-reset"
          onClick={() => walk.current.teleport(ROOM3D_START.x, ROOM3D_START.z, ROOM3D_START.yaw)}
        >
          {resetLabel}
        </button>
      )}
    </div>
  );
}
